import JSZip from 'jszip'
import { decompress } from 'fzstd'
import type { Database } from 'sql.js'
import { getSql } from './sqlite'

export type Note = { id: number; mid: string; fields: string[]; tags: string[] }
export type Card = { id: number; nid: number; ord: number; did: string }
export type Rev = { id: number; cid: number; ease: 1 | 2 | 3 | 4; ivl: number; time: number; type: number }
export type Model = { name: string; type: 0 | 1; flds: string[]; tmpls: { name: string; qfmt: string; afmt: string }[]; css: string }
export type AnkiPackage = {
  notes: Note[]; cards: Card[]; revlog: Rev[]
  models: Record<string, Model>; decks: Record<string, string>; media: Map<string, Blob>
}

const ZSTD = [0x28, 0xb5, 0x2f, 0xfd]
const isZstd = (b: Uint8Array) => ZSTD.every((x, i) => b[i] === x)
const unz = (b: Uint8Array) => (isZstd(b) ? decompress(b) : b)

/** Minimal protobuf reader: returns field number → list of raw values (varint as number, length-delimited as bytes). */
export function pb(buf: Uint8Array): Map<number, (number | Uint8Array)[]> {
  const out = new Map<number, (number | Uint8Array)[]>()
  let i = 0
  const varint = () => { let r = 0, s = 1, b; do { b = buf[i++]; r += (b & 0x7f) * s; s *= 128 } while (b & 0x80); return r }
  while (i < buf.length) {
    const key = varint(), f = Math.floor(key / 8), t = key & 7
    let v: number | Uint8Array
    if (t === 0) v = varint()
    else if (t === 2) { const n = varint(); v = buf.subarray(i, i + n); i += n }
    else if (t === 1) { i += 8; continue } else if (t === 5) { i += 4; continue } else break
    out.set(f, [...(out.get(f) ?? []), v])
  }
  return out
}
const td = new TextDecoder()
const str = (v?: number | Uint8Array) => (v instanceof Uint8Array ? td.decode(v) : '')

const rows = (db: Database, sql: string) => {
  const r = db.exec(sql)[0]
  return r ? r.values : []
}
const hasTable = (db: Database, t: string) => rows(db, `select 1 from sqlite_master where type='table' and name='${t}'`).length > 0

function readModels(db: Database): { models: Record<string, Model>; decks: Record<string, string> } {
  if (hasTable(db, 'notetypes')) {
    const models: Record<string, Model> = {}
    for (const [id, name, cfg] of rows(db, 'select id,name,config from notetypes')) {
      const c = pb(cfg as Uint8Array)
      models[String(id)] = { name: String(name), type: (c.get(1)?.[0] as number) === 1 ? 1 : 0, css: str(c.get(3)?.[0]), flds: [], tmpls: [] }
    }
    for (const [nt, , name] of rows(db, 'select ntid,ord,name from fields order by ntid,ord')) models[String(nt)]?.flds.push(String(name))
    for (const [nt, , name, cfg] of rows(db, 'select ntid,ord,name,config from templates order by ntid,ord')) {
      const c = pb(cfg as Uint8Array)
      models[String(nt)]?.tmpls.push({ name: String(name), qfmt: str(c.get(1)?.[0]), afmt: str(c.get(2)?.[0]) })
    }
    const decks: Record<string, string> = {}
    for (const [id, name] of rows(db, 'select id,name from decks')) decks[String(id)] = String(name).replaceAll('\x1f', '::')
    return { models, decks }
  }
  const [m, d] = rows(db, 'select models,decks from col')[0] as string[]
  const models: Record<string, Model> = {}
  for (const [id, x] of Object.entries(JSON.parse(m) as Record<string, any>)) {
    models[id] = { name: x.name, type: x.type === 1 ? 1 : 0, css: x.css ?? '', flds: x.flds.map((f: any) => f.name), tmpls: x.tmpls.map((t: any) => ({ name: t.name, qfmt: t.qfmt, afmt: t.afmt })) }
  }
  const decks: Record<string, string> = {}
  for (const [id, x] of Object.entries(JSON.parse(d) as Record<string, any>)) decks[id] = x.name
  return { models, decks }
}

const MIME: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', mp3: 'audio/mpeg', ogg: 'audio/ogg', wav: 'audio/wav', m4a: 'audio/mp4' }

async function readMedia(zip: JSZip): Promise<Map<string, Blob>> {
  const out = new Map<string, Blob>()
  const mf = zip.file('media')
  if (!mf) return out
  const raw = unz(await mf.async('uint8array'))
  let names: [string, string][]
  if (raw[0] === 0x7b) names = Object.entries(JSON.parse(td.decode(raw)) as Record<string, string>)
  else names = (pb(raw).get(1) ?? []).map((e, i) => [String(i), str(pb(e as Uint8Array).get(1)?.[0])])
  for (const [key, name] of names) {
    const f = zip.file(key)
    if (!f || !name) continue
    const ext = name.split('.').pop()!.toLowerCase()
    const bytes = unz(await f.async('uint8array'))
    out.set(name, new Blob([bytes as BlobPart], { type: MIME[ext] ?? 'application/octet-stream' }))
  }
  return out
}

/** Reads an .apkg/.colpkg (legacy anki2/anki21 or modern zstd anki21b). */
export async function readAnkiPackage(file: Blob, onProgress?: (p: number) => void): Promise<AnkiPackage> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer())
  onProgress?.(0.1)
  const entry = zip.file('collection.anki21b') ?? zip.file('collection.anki21') ?? zip.file('collection.anki2')
  if (!entry) throw new Error('Not an Anki package: no collection inside')
  const SQL = await getSql()
  const db = new SQL.Database(unz(await entry.async('uint8array')))
  onProgress?.(0.3)
  try {
    const { models, decks } = readModels(db)
    const notes: Note[] = rows(db, 'select id,mid,flds,tags from notes').map(([id, mid, flds, tags]) => ({
      id: Number(id), mid: String(mid), fields: String(flds).split('\x1f'), tags: String(tags).trim().split(/\s+/).filter(Boolean),
    }))
    const cards: Card[] = rows(db, 'select id,nid,ord,did from cards').map(([id, nid, ord, did]) => ({ id: Number(id), nid: Number(nid), ord: Number(ord), did: String(did) }))
    const revlog: Rev[] = rows(db, 'select id,cid,ease,ivl,time,type from revlog where ease between 1 and 4 order by id').map(([id, cid, ease, ivl, time, type]) => ({
      id: Number(id), cid: Number(cid), ease: Number(ease) as Rev['ease'], ivl: Number(ivl), time: Number(time), type: Number(type),
    }))
    onProgress?.(0.5)
    const media = await readMedia(zip)
    onProgress?.(0.6)
    return { notes, cards, revlog, models, decks, media }
  } finally {
    db.close()
  }
}
