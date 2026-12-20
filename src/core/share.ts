/** Share a deck by link: the deck's notes, note types and pictures (never your progress) are packed into one
 *  compressed file in Supabase storage under your user id, and the link imports it on a friend's device. */
import { db } from './db'
import type { AnkiPackage, Card, Model, Note } from './anki'
import { SUPABASE_URL } from '../config'

type Payload = {
  v: 1; name: string
  models: Record<string, Model>
  notes: { id: number; mid: string; fields: string[]; tags: string[] }[]
  cards: { nid: number; ord: number; deck: string; suspended?: boolean; newPos?: number }[]
  media: [string, string, string][] // name, mime type, base64
}

const BUCKET = 'shared-decks'
const MAX_BYTES = 45 * 1024 * 1024
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
export const isSharePath = (p: string) => new RegExp(`^${UUID}/${UUID}\\.json\\.gz$`).test(p)
export const shareUrl = (path: string) => `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${path}`

const b64 = (bytes: Uint8Array) => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s) }
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
const gzip = (text: string) => new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).blob()
const gunzip = (buf: ArrayBuffer) => new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).text()
const mediaRefs = (html: string) => [...html.matchAll(/src=["']?([^"'>\s]+)|\[sound:([^\]]+)\]/gi)].map((m) => m[1] ?? m[2])

/** Packs one deck (and its subdecks). Pictures are left out if the whole thing would pass the size limit. */
export async function packDeck(root: string, withMedia = true): Promise<{ blob: Blob; info: { cards: number; notes: number; media: number; mediaLeftOut: boolean } }> {
  const cards = await db.cards.filter((c) => c.deck === root || c.deck.startsWith(root + '::')).toArray()
  const notes = (await db.notes.bulkGet([...new Set(cards.map((c) => c.nid))])).filter(Boolean) as (Note & { scope?: string })[]
  const models: Record<string, Model> = {}
  for (const m of (await db.models.bulkGet([...new Set(notes.map((n) => n.mid))])).filter(Boolean) as (Model & { id: string })[]) { const { id, ...rest } = m; models[id] = rest }
  const media: Payload['media'] = []
  if (withMedia) {
    const seen = new Set<string>()
    for (const n of notes) for (const ref of n.fields.flatMap(mediaRefs)) {
      for (const name of new Set([ref, (() => { try { return decodeURIComponent(ref) } catch { return ref } })()])) {
        const key = `${n.scope ?? ''}/${name}`
        if (seen.has(key)) continue
        seen.add(key)
        const row = await db.media.get(key)
        if (row) media.push([name, row.blob.type, b64(new Uint8Array(await row.blob.arrayBuffer()))])
      }
    }
  }
  const payload: Payload = {
    v: 1, name: root, models,
    notes: notes.map(({ id, mid, fields, tags }) => ({ id, mid, fields, tags })),
    cards: cards.map((c) => ({ nid: c.nid, ord: c.ord, deck: c.deck, ...(c.suspended ? { suspended: true } : {}), ...(c.newPos !== undefined ? { newPos: c.newPos } : {}) })),
    media,
  }
  const blob = await gzip(JSON.stringify(payload))
  if (blob.size > MAX_BYTES && withMedia && media.length) return packDeck(root, false).then((r) => ({ ...r, info: { ...r.info, mediaLeftOut: true } }))
  if (blob.size > MAX_BYTES) throw new Error('This deck is too big to share by link, even without pictures.')
  return { blob, info: { cards: cards.length, notes: notes.length, media: media.length, mediaLeftOut: false } }
}

/** Reads a shared file back into the same shape an Anki import produces, checking it as it goes. */
export async function unpackDeck(buf: ArrayBuffer): Promise<AnkiPackage & { name: string }> {
  const p = JSON.parse(await gunzip(buf)) as Payload
  if (p?.v !== 1 || !Array.isArray(p.notes) || !Array.isArray(p.cards) || typeof p.models !== 'object' || p.notes.length > 200_000 || p.cards.length > 400_000) throw new Error('This link isn’t a Memora deck.')
  const str = (x: unknown, max = 200_000) => typeof x === 'string' ? x.slice(0, max) : ''
  const notes: Note[] = p.notes.filter((n) => Number.isSafeInteger(n.id)).map((n) => ({ id: n.id, mid: str(n.mid, 64), fields: (Array.isArray(n.fields) ? n.fields : []).map((f) => str(f)), tags: (Array.isArray(n.tags) ? n.tags : []).map((t) => str(t, 200)) }))
  const decks: Record<string, string> = {}
  const cards: Card[] = p.cards.filter((c) => Number.isSafeInteger(c.nid) && Number.isSafeInteger(c.ord)).map((c, i) => {
    const deck = str(c.deck, 300) || 'Shared'
    decks[deck] = deck
    return { id: i + 1, nid: c.nid, ord: c.ord, did: deck, ...(c.suspended ? { suspended: true } : {}), ...(Number.isFinite(c.newPos) ? { newPos: c.newPos } : {}) }
  })
  const media = (Array.isArray(p.media) ? p.media : []).filter((m) => Array.isArray(m) && typeof m[0] === 'string' && typeof m[2] === 'string')
  return {
    name: str(p.name, 200) || 'Shared deck',
    notes, cards, revlog: [], models: p.models, decks,
    scope: `shared-${notes.reduce((m, n) => Math.min(m, n.id), Infinity)}`,
    mediaCount: media.length,
    media: async function* () { for (const [name, type, data] of media) yield [name.replace(/[\\/]/g, '_').slice(0, 200), new Blob([unb64(data) as BlobPart], { type: /^(image|audio|video)\//.test(type) ? type : 'application/octet-stream' })] as [string, Blob] },
  }
}

/** Uploads a packed deck and returns the link to send. You must be signed in (Settings → Sync). */
export async function shareDeck(root: string): Promise<{ link: string; info: Awaited<ReturnType<typeof packDeck>>['info'] }> {
  const { getClient } = await import('./sync')
  const sb = await getClient()
  const uid = sb && (await sb.auth.getSession()).data.session?.user.id
  if (!sb || !uid) throw new Error('signin')
  const { blob, info } = await packDeck(root)
  const path = `${uid}/${crypto.randomUUID()}.json.gz`
  const { error } = await sb.storage.from(BUCKET).upload(path, blob, { contentType: 'application/gzip', upsert: false })
  if (error) throw new Error(error.message)
  const base = location.href.split('#')[0]
  return { link: `${base}#/import?share=${encodeURIComponent(path)}`, info }
}
