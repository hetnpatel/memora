import { fsrs, createEmptyCard, type Card as FsrsCard, type Grade } from 'ts-fsrs'
import Dexie from 'dexie'
import { db, kvGet, kvSet, type CardRow, type Rating, type RevRow } from './db'
import { dayKey } from './stats'

const f = fsrs({ enable_fuzz: false })

const toJson = (c: FsrsCard) => JSON.stringify(c)
const fromJson = (s: string): FsrsCard => {
  const o = JSON.parse(s)
  return { ...o, due: new Date(o.due), last_review: o.last_review ? new Date(o.last_review) : undefined }
}

/** Replays a card's review log (sorted by ts) into its current FSRS state. */
export function stateFromLog(revs: Pick<RevRow, 'ts' | 'rating'>[]): FsrsCard {
  let c = createEmptyCard(new Date(revs[0]?.ts ?? Date.now()))
  for (const r of revs) c = f.next(c, new Date(r.ts), r.rating as Grade).card
  return c
}

function apply(row: CardRow, c: FsrsCard | undefined): CardRow {
  if (!c) return { ...row, fsrs: undefined, due: row.suspended ? -1 : 0, reps: 0, lapses: 0 }
  return { ...row, fsrs: toJson(c), due: row.suspended ? -1 : c.due.getTime(), reps: c.reps, lapses: c.lapses }
}

/** Recomputes cached state for the given cards (all cards when omitted) from the review log. */
export async function rebuildStates(keys?: string[]): Promise<void> {
  const revs = keys ? await db.revlog.where('cardKey').anyOf(keys).toArray() : await db.revlog.toArray()
  const byKey = new Map<string, RevRow[]>()
  for (const r of revs) { const l = byKey.get(r.cardKey); if (l) l.push(r); else byKey.set(r.cardKey, [r]) }
  const rows = keys ? (await db.cards.bulkGet(keys)).filter(Boolean) as CardRow[] : await db.cards.toArray()
  const out = rows.map((row) => {
    const log = byKey.get(row.key)
    return apply(row, log?.length ? stateFromLog(log.sort((a, b) => a.ts - b.ts)) : undefined)
  })
  for (let i = 0; i < out.length; i += 1000) await db.cards.bulkPut(out.slice(i, i + 1000))
}

export type QueueOpts = { newLimit: number; deck?: string; tag?: string; max?: number }
const match = (o: QueueOpts) => (c: CardRow) => (!o.deck || c.deck === o.deck || c.deck.startsWith(o.deck + '::')) && (!o.tag || c.tags.includes(o.tag))

/** Due reviews (oldest first), then up to newLimit new cards in note order. */
export async function buildQueue(now: Date, o: QueueOpts): Promise<CardRow[]> {
  const due = (await db.cards.where('due').between(1, now.getTime(), true, true).sortBy('due')).filter(match(o))
  const newCards = db.cards.where('[due+newPos]').between([0, Dexie.minKey], [0, Dexie.maxKey])
  const fresh = o.newLimit <= 0 ? [] : (o.deck || o.tag ? newCards.filter(match(o)) : newCards).limit(o.newLimit).toArray()
  const q = [...due, ...(await fresh)]
  return o.max ? q.slice(0, o.max) : q
}

let seq = 0
/** Records a review, updates the card, returns its next due time. */
export async function grade(key: string, rating: Rating, ms: number, now = new Date()): Promise<{ due: number }> {
  const row = await db.cards.get(key)
  if (!row) throw new Error(`No card ${key}`)
  const cur = row.fsrs ? fromJson(row.fsrs) : createEmptyCard(now)
  const next = f.next(cur, now, rating as Grade).card
  const id = now.getTime() * 1000 + (seq++ % 1000)
  await db.transaction('rw', db.cards, db.revlog, async () => {
    await db.revlog.put({ id, cardKey: key, rating, ts: now.getTime(), ms, source: 'app', synced: 0 })
    await db.cards.put(apply(row, next))
  })
  return { due: next.due.getTime() }
}

/** Removes the most recent in-app review and restores that card. Returns the removed review. */
export async function undoLast(): Promise<RevRow | undefined> {
  const last = await db.revlog.where('ts').above(0).reverse().filter((r) => r.source === 'app').first()
  if (!last) return
  await db.revlog.delete(last.id)
  await rebuildStates([last.cardKey])
  if ((await db.revlog.where('cardKey').equals(last.cardKey).count()) === 0) {
    const k = `new:${dayKey(last.ts)}`
    await kvSet(k, Math.max(0, (await kvGet(k, 0)) - 1))
  }
  return last
}

export function fmtInterval(ms: number): string {
  const m = ms / 60_000, d = ms / 86_400_000
  if (m < 60) return `${Math.max(1, Math.round(m))}m`
  if (d < 1) return `${Math.round(m / 60)}h`
  if (d < 30) return `${Math.round(d)}d`
  if (d < 365) return `${Math.round(d / 30)}mo`
  return `${(d / 365).toFixed(1).replace(/\.0$/, '')}y`
}

export async function previewIntervals(key: string, now = new Date()): Promise<Record<Rating, string>> {
  const row = await db.cards.get(key)
  const cur = row?.fsrs ? fromJson(row.fsrs) : createEmptyCard(now)
  const p = f.repeat(cur, now)
  const out = {} as Record<Rating, string>
  for (const r of [1, 2, 3, 4] as Rating[]) out[r] = fmtInterval(p[r as Grade].card.due.getTime() - now.getTime())
  return out
}
