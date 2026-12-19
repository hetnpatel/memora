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
const BATCH = 1000

async function chunked<T>(items: T[], put: (b: T[]) => Promise<unknown>, onStep?: () => void) {
  for (let i = 0; i < items.length; i += BATCH) { await put(items.slice(i, i + BATCH)); onStep?.() }
}

/** Writes a package to IndexedDB. Re-importing updates content, never duplicates or erases progress. */
export async function importPackage(pkg: AnkiPackage, onProgress?: (p: number) => void): Promise<{ cards: number; revs: number }> {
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
  const steps = Math.ceil(pkg.notes.length / BATCH) + Math.ceil(cards.length / BATCH) + Math.ceil(revs.length / BATCH) + 1
  let done = 0
  const tick = () => onProgress?.(0.6 + 0.4 * (++done / steps))
  await db.models.bulkPut(Object.entries(pkg.models).map(([id, m]) => ({ ...m, id })))
  await chunked(pkg.notes.map((n) => ({ ...n, scope: pkg.scope })), (b) => db.notes.bulkPut(b), tick)
  await chunked(cards, (b) => db.cards.bulkPut(b), tick)
  await chunked(revs, (b) => db.revlog.bulkPut(b), tick)
  let batch: { name: string; blob: Blob }[] = []
  for await (const [name, blob] of pkg.media()) {
    batch.push({ name: `${pkg.scope}/${name}`, blob })
    if (batch.length >= 50) { await db.media.bulkPut(batch); batch = [] }
  }
  if (batch.length) await db.media.bulkPut(batch)
  // Days with imported reviews count toward the streak (set, not added, so re-importing is safe).
  const days = new Map<string, number>()
  for (const r of revs) days.set(dayKey(r.ts), (days.get(dayKey(r.ts)) ?? 0) + 1)
  await db.kv.bulkPut([...days].map(([d, n]) => ({ k: `ankiday:${d}`, v: n })))
  const cur = await kvGet<{ source?: string } | null>('fsrsParams', null)
  if (pkg.fsrs && cur?.source !== 'user') await kvSet('fsrsParams', { w: pkg.fsrs.w, retention: pkg.fsrs.retention ?? 0.9, source: 'anki' })
  tick()
  return { cards: cards.length, revs: revs.length }
}

export const kvGet = async <T>(k: string, d: T): Promise<T> => ((await db.kv.get(k))?.v as T) ?? d
export const kvSet = (k: string, v: unknown) => db.kv.put({ k, v })
