import Dexie, { type Table } from 'dexie'
import type { AnkiPackage, Model, Note } from './anki'

export type Rating = 1 | 2 | 3 | 4
/** due: -1 suspended, 0 new, otherwise next review time (ms). */
export type CardRow = { key: string; nid: number; ord: number; mid: string; deck: string; tags: string[]; due: number; fsrs?: string; reps: number; lapses: number; suspended?: boolean; newPos: number }
export type RevRow = { id: number; cardKey: string; rating: Rating; ts: number; ms: number; source: 'anki' | 'app'; synced: 0 | 1 }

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
  }
}
export const db = new StudyDB()

export const cardKey = (nid: number, ord: number) => `${nid}:${ord}`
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
  await chunked(pkg.notes, (b) => db.notes.bulkPut(b), tick)
  await chunked(cards, (b) => db.cards.bulkPut(b), tick)
  await chunked(revs, (b) => db.revlog.bulkPut(b), tick)
  let batch: { name: string; blob: Blob }[] = []
  for await (const [name, blob] of pkg.media()) {
    batch.push({ name, blob })
    if (batch.length >= 50) { await db.media.bulkPut(batch); batch = [] }
  }
  if (batch.length) await db.media.bulkPut(batch)
  tick()
  navigator.storage?.persist?.().catch(() => undefined)
  return { cards: cards.length, revs: revs.length }
}

export const kvGet = async <T>(k: string, d: T): Promise<T> => ((await db.kv.get(k))?.v as T) ?? d
export const kvSet = (k: string, v: unknown) => db.kv.put({ k, v })
