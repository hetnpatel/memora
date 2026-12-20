import { BlobReader, ZipReader, Uint8ArrayWriter, configure, type Entry } from '@zip.js/zip.js'
import { decompress } from 'fzstd'
import type { Database } from 'sql.js'
import { getSql } from './sqlite'

export type Note = { id: number; mid: string; fields: string[]; tags: string[]; scope?: string }
export type Card = { id: number; nid: number; ord: number; did: string; suspended?: boolean; newPos?: number }
export type Rev = { id: number; cid: number; ease: 1 | 2 | 3 | 4; ivl: number; time: number; type: number }
export type Model = { name: string; type: 0 | 1; flds: string[]; tmpls: { name: string; qfmt: string; afmt: string }[]; css: string }
export type AnkiPackage = {
  notes: Note[]; cards: Card[]; revlog: Rev[]
  models: Record<string, Model>; decks: Record<string, string>
  /** The deck's FSRS settings from Anki, when it uses FSRS. */
  fsrs?: { w: number[]; retention?: number }
  /** Stable id for this deck's media (its oldest note id), so two decks' images never collide. */
  scope: string
  /** Streams media one file at a time so multi-GB decks never sit in memory together. */
  media: () => AsyncGenerator<[string, Blob]>
  /** How many media files the package lists (for progress). */
  mediaCount?: number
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
    const l = out.get(f); if (l) l.push(v); else out.set(f, [v])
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

/** FSRS parameters: modern deck_config protobuf (a packed float list of 17, 19 or 21) or legacy dconf JSON. */
function readFsrs(db: Database): AnkiPackage['fsrs'] {
  if (hasTable(db, 'deck_config')) {
    for (const [cfg] of rows(db, 'select config from deck_config')) {
      for (const vals of pb(cfg as Uint8Array).values()) {
        for (const v of vals) {
          if (!(v instanceof Uint8Array) || ![68, 76, 84].includes(v.length)) continue
          const w = Array.from(new Float32Array(v.slice().buffer), (x) => +x.toFixed(4))
          if (w.every((x) => Number.isFinite(x) && x >= 0 && x < 200)) return { w }
        }
      }
    }
    return undefined
  }
  try {
    const [d] = rows(db, 'select dconf from col')[0] as string[]
    for (const c of Object.values(JSON.parse(d) as Record<string, any>)) {
      const w = c.fsrsParams6?.length ? c.fsrsParams6 : c.fsrsParams5?.length ? c.fsrsParams5 : c.fsrsWeights
      if (Array.isArray(w) && [17, 19, 21].includes(w.length)) return { w, retention: c.desiredRetention }
    }
  } catch { /* older collections have no FSRS settings */ }
  return undefined
}

configure({ useWebWorkers: false })
const bytes = (e: Entry) => (e as any).getData(new Uint8ArrayWriter()) as Promise<Uint8Array>

async function mediaNames(files: Map<string, Entry>): Promise<[string, string][]> {
  const mf = files.get('media')
  if (!mf) return []
  const raw = unz(await bytes(mf))
  if (raw[0] === 0x7b) return Object.entries(JSON.parse(td.decode(raw)) as Record<string, string>)
  return (pb(raw).get(1) ?? []).map((e, i) => [String(i), str(pb(e as Uint8Array).get(1)?.[0])])
}

/** Keeps only reviews after a card's last reset ("Forget": manual entry with ease 0 and interval 0). */
function afterResets(all: (Omit<Rev, "ease"> & { ease: number })[]): Rev[] {
  const lastReset = new Map<number, number>()
  for (const r of all) if (r.ease === 0 && r.type === 4 && r.ivl === 0) lastReset.set(r.cid, r.id)
  return all.filter((r) => r.ease >= 1 && r.ease <= 4 && r.id > (lastReset.get(r.cid) ?? -Infinity)) as Rev[]
}

/** Reads an .apkg/.colpkg (legacy anki2/anki21 or modern zstd anki21b) without loading the whole file. */
export async function readAnkiPackage(file: Blob, onProgress?: (p: number) => void): Promise<AnkiPackage> {
  const zip = new ZipReader(new BlobReader(file))
  if (file.size > 6e9) throw new Error('That file is larger than 6 GB, which is more than this browser can safely store.')
  const entries = await zip.getEntries()
  if (entries.length > 300_000) throw new Error('That package has too many files to be an Anki deck.')
  const files = new Map(entries.map((e) => [e.filename, e]))
  onProgress?.(0.1)
  const entry = files.get('collection.anki21b') ?? files.get('collection.anki21') ?? files.get('collection.anki2')
  if (!entry) throw new Error('Not an Anki package: no collection inside')
  const SQL = await getSql()
  if ((entry as { uncompressedSize?: number }).uncompressedSize! > 2e9) throw new Error('That collection is too large to open in a browser.')
  const db = new SQL.Database(unz(await bytes(entry)))
  onProgress?.(0.3)
  try {
    const { models, decks } = readModels(db)
    const notes: Note[] = rows(db, 'select id,mid,flds,tags from notes').map(([id, mid, flds, tags]) => ({
      id: Number(id), mid: String(mid), fields: String(flds).split('\x1f'), tags: String(tags).trim().split(/\s+/).filter(Boolean),
    }))
    const cards: Card[] = rows(db, 'select id,nid,ord,did,type,queue,due from cards').map(([id, nid, ord, did, type, queue, due]) => ({
      id: Number(id), nid: Number(nid), ord: Number(ord), did: String(did),
      ...(Number(queue) === -1 ? { suspended: true } : {}), ...(Number(type) === 0 ? { newPos: Number(due) } : {}),
    }))
    const revlog = afterResets(rows(db, 'select id,cid,ease,ivl,time,type from revlog order by id').map(([id, cid, ease, ivl, time, type]) => ({
      id: Number(id), cid: Number(cid), ease: Number(ease) as Rev['ease'], ivl: Number(ivl), time: Number(time), type: Number(type),
    })))
    const names = await mediaNames(files)
    onProgress?.(0.5)
    async function* media(): AsyncGenerator<[string, Blob]> {
      try {
        for (let [key, name] of names) {
          const f = files.get(key)
          if (!f || !name) continue
          if (((f as { uncompressedSize?: number }).uncompressedSize ?? 0) > 80e6) continue // skip single files over 80 MB
          name = name.replace(/[\\/]/g, '_').slice(0, 200)
          const ext = name.split('.').pop()!.toLowerCase()
          yield [name, new Blob([unz(await bytes(f)) as BlobPart], { type: MIME[ext] ?? 'application/octet-stream' })]
        }
      } finally { await zip.close() }
    }
    const scope = String(notes.reduce((m, n) => Math.min(m, n.id), Infinity))
    return { notes, cards, revlog, models, decks, media, mediaCount: names.length, fsrs: readFsrs(db), scope }
  } finally {
    db.close()
  }
}
