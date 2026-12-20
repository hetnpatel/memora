import Dexie, { type Table } from 'dexie'
import type { AnkiPackage, Model, Note } from './anki'

export type Rating = 1 | 2 | 3 | 4
/** due: -1 suspended, 0 new, otherwise next review time (ms). */
export type CardRow = { key: string; nid: number; ord: number; mid: string; deck: string; tags: string[]; due: number; fsrs?: string; reps: number; lapses: number; suspended?: boolean; newPos: number; flagged?: boolean; myNote?: string; dueShift?: number; shiftFor?: number }
export type RevRow = { id: number; cardKey: string; rating: Rating; ts: number; ms: number; source: 'anki' | 'app'; synced: 0 | 1; wasReview?: 1; why?: Why }
/** Why a card was missed, tagged right after pressing Again. Kept on this device only. */
export type Why = 'careless' | 'unknown' | 'mixed'

class StudyDB extends Dexie {
  notes!: Table<Note, number>
  cards!: Table<CardRow, string>
  models!: Table<Model & { id: string }, string>
  media!: Table<{ name: string; blob: Blob }, string>
  revlog!: Table<RevRow, number>
  kv!: Table<{ k: string; v: unknown }, string>
  constructor() {
    super('recall')
    this.version(1).stores({
      notes: 'id', cards: 'key, nid, due, deck, *tags', models: 'id', media: 'name',
      revlog: 'id, cardKey, ts, synced', kv: 'k',
    })
    this.version(2).stores({ cards: 'key, nid, due, deck, *tags, [due+newPos]' }).upgrade((tx) =>
      tx.table('cards').toCollection().modify((c: CardRow) => { c.newPos ??= c.nid }))
    this.version(3).stores({ revlog: 'id, cardKey, ts, synced, [cardKey+ts]' })
  }
}
export const db = new StudyDB()

export const cardKey = (nid: number, ord: number) => `${nid}:${ord}`
const pad = (n: number) => String(n).padStart(2, '0')
/** Local calendar day as YYYY-MM-DD. */
export const dayKey = (t: number | Date) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }

export type ImportHooks = {
  /** Cards per batch (default 1500). */
  batchCards?: number
  /** Called after each batch is written: its notes, cards and history are all in, so it can be scheduled and studied. */
  onBatch?: (keys: string[]) => Promise<void> | void
  /** Called once, after the first batch: studying can start while the rest imports. */
  onReady?: () => void
}

/** Writes a package to IndexedDB. Re-importing updates content, never duplicates or erases progress.
 *  Notes go in batches together with their cards and review history, so the first cards are ready to study
 *  within seconds; pictures follow at the end. */
export async function importPackage(pkg: AnkiPackage, onProgress?: (p: number) => void, hooks: ImportHooks = {}): Promise<{ cards: number; revs: number }> {
  const noteById = new Map(pkg.notes.map((n) => [n.id, n]))
  const keyByCid = new Map(pkg.cards.map((c) => [c.id, cardKey(c.nid, c.ord)]))
  const existing = new Map((await db.cards.bulkGet([...keyByCid.values()])).filter(Boolean).map((c) => [c!.key, c!]))
  const cards: CardRow[] = pkg.cards.map((c) => {
    const key = cardKey(c.nid, c.ord), n = noteById.get(c.nid)
    const old = existing.get(key)
    return { key, nid: c.nid, ord: c.ord, mid: n?.mid ?? '', deck: pkg.decks[c.did] ?? 'Default', tags: n?.tags ?? [], due: c.suspended ? -1 : old?.due && old.due > 0 ? old.due : 0, fsrs: old?.fsrs, reps: old?.reps ?? 0, lapses: old?.lapses ?? 0, suspended: c.suspended, newPos: c.newPos ?? c.nid }
  })
  const revs: RevRow[] = pkg.revlog.filter((r) => keyByCid.has(r.cid)).map((r) => ({
    id: r.id, cardKey: keyByCid.get(r.cid)!, rating: r.ease, ts: r.id, ms: r.time, source: 'anki', synced: 1, // each device imports the same deck, so this history is never uploaded
  }))
  // Settings first, so each batch is scheduled with the deck's own FSRS parameters
  const cur = await kvGet<{ source?: string } | null>('fsrsParams', null)
  if (pkg.fsrs && cur?.source !== 'user') await kvSet('fsrsParams', { w: pkg.fsrs.w, retention: pkg.fsrs.retention ?? 0.9, source: 'anki' })
  await db.models.bulkPut(Object.entries(pkg.models).map(([id, m]) => ({ ...m, id })))
  // Batches follow the deck's own new-card order, so the first batch holds the cards you'd study first
  const byNote = new Map<number, CardRow[]>()
  for (const c of cards) { const l = byNote.get(c.nid); if (l) l.push(c); else byNote.set(c.nid, [c]) }
  const revsByKey = new Map<string, RevRow[]>()
  for (const r of revs) { const l = revsByKey.get(r.cardKey); if (l) l.push(r); else revsByKey.set(r.cardKey, [r]) }
  const order = [...byNote.keys()].sort((x, y) => Math.min(...byNote.get(x)!.map((c) => c.newPos ?? x)) - Math.min(...byNote.get(y)!.map((c) => c.newPos ?? y)))
  const size = hooks.batchCards ?? 1500
  const batches: number[][] = []
  let curB: number[] = [], n = 0
  for (const nid of order) { curB.push(nid); n += byNote.get(nid)!.length; if (n >= size) { batches.push(curB); curB = []; n = 0 } }
  if (curB.length) batches.push(curB)
  const media = pkg.mediaCount ?? 0
  const steps = batches.length + Math.max(1, Math.ceil(media / 50)) + 1
  let done = 0
  const tick = () => onProgress?.(0.6 + 0.4 * Math.min(1, ++done / steps))
  for (const [i, nids] of batches.entries()) {
    const bc = nids.flatMap((id) => byNote.get(id)!)
    await db.transaction('rw', db.notes, db.cards, db.revlog, async () => {
      await db.notes.bulkPut(nids.flatMap((id) => { const note = noteById.get(id); return note ? [{ ...note, scope: pkg.scope }] : [] }))
      await db.cards.bulkPut(bc)
      const br = bc.flatMap((c) => revsByKey.get(c.key) ?? [])
      if (br.length) await db.revlog.bulkPut(br)
    })
    await hooks.onBatch?.(bc.map((c) => c.key))
    if (i === 0) hooks.onReady?.()
    tick()
  }
  let batch: { name: string; blob: Blob }[] = []
  for await (const [name, blob] of pkg.media()) {
    batch.push({ name: `${pkg.scope}/${name}`, blob })
    if (batch.length >= 50) { await db.media.bulkPut(batch); batch = []; tick() }
  }
  if (batch.length) await db.media.bulkPut(batch)
  // Days with imported reviews count toward the streak (set, not added, so re-importing is safe).
  const days = new Map<string, number>()
  for (const r of revs) days.set(dayKey(r.ts), (days.get(dayKey(r.ts)) ?? 0) + 1)
  await db.kv.bulkPut([...days].map(([d, c]) => ({ k: `ankiday:${d}`, v: c })))
  onProgress?.(1)
  return { cards: cards.length, revs: revs.length }
}

export const kvGet = async <T>(k: string, d: T): Promise<T> => ((await db.kv.get(k))?.v as T) ?? d
export const kvSet = (k: string, v: unknown) => db.kv.put({ k, v })
