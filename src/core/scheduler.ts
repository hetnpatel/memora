import { fsrs, createEmptyCard, State, type Card as FsrsCard, type Grade } from 'ts-fsrs'
import Dexie from 'dexie'
import { db, dayKey, kvGet, kvSet, type CardRow, type Rating, type RevRow } from './db'

let f = fsrs({ enable_fuzz: false })

/** Applies FSRS parameters (Anki's or the user's) and desired retention. Call rebuildStates() afterwards to reschedule. */
export function configureScheduler(p: { w?: number[]; retention?: number }) {
  f = fsrs({ enable_fuzz: false, ...(p.w?.length ? { w: p.w } : {}), ...(p.retention ? { request_retention: p.retention } : {}) })
}

const bumpKey = async (k: string, by: number) => kvSet(k, Math.max(0, (await kvGet(k, 0)) + by))
const bump = (ts: number, by: number) => bumpKey(`day:${dayKey(ts)}`, by)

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

/** Writes FSRS state onto a card row. A load-balancing shift is kept only while the review it was made for is still the latest. */
function apply(row: CardRow, c: FsrsCard | undefined, lastId?: number): CardRow {
  if (!c) return { ...row, fsrs: undefined, due: row.suspended ? -1 : 0, reps: 0, lapses: 0, dueShift: undefined, shiftFor: undefined }
  const keep = lastId !== undefined && row.shiftFor === lastId
  const shift = keep ? row.dueShift ?? 0 : 0
  return { ...row, fsrs: toJson(c), due: row.suspended ? -1 : c.due.getTime() + shift, reps: c.reps, lapses: c.lapses, dueShift: keep ? row.dueShift : undefined, shiftFor: keep ? row.shiftFor : undefined }
}

/** Recomputes cached state for the given cards (all cards when omitted) from the review log. */
export async function rebuildStates(keys?: string[]): Promise<void> {
  const state = new Map<string, FsrsCard>()
  const lastId = new Map<string, number>()
  const step = (r: RevRow) => {
    const cur: FsrsCard = state.get(r.cardKey) ?? createEmptyCard(new Date(r.ts))
    state.set(r.cardKey, f.next(cur, new Date(r.ts), r.rating as Grade).card)
    lastId.set(r.cardKey, r.id)
  }
  if (keys && keys.length < 2000) {
    for (const k of keys) await db.revlog.where('[cardKey+ts]').between([k, Dexie.minKey], [k, Dexie.maxKey]).each(step)
  } else {
    // One ordered pass over the whole log: one card at a time, no per-card queries.
    await db.revlog.orderBy('[cardKey+ts]').each(step)
  }
  const all = keys ?? (await db.cards.toCollection().primaryKeys())
  for (let i = 0; i < all.length; i += 1000) {
    const rows = (await db.cards.bulkGet(all.slice(i, i + 1000))).filter(Boolean) as CardRow[]
    await db.cards.bulkPut(rows.map((row) => apply(row, state.get(row.key), lastId.get(row.key))))
  }
}

export type QueueOpts = { newLimit: number; deck?: string; tag?: string; max?: number; burySiblings?: boolean; reviewLimit?: number; reviewsDoneToday?: number }
const match = (o: QueueOpts) => (c: CardRow) => (!o.deck || c.deck === o.deck || c.deck.startsWith(o.deck + '::')) && (!o.tag || c.tags.includes(o.tag))

/** Due reviews (oldest first), then up to newLimit new cards in note order. */
export async function buildQueue(now: Date, o: QueueOpts): Promise<CardRow[]> {
  const due = (await db.cards.where('due').between(1, now.getTime(), true, true).sortBy('due')).filter(match(o))
  const newCards = db.cards.where('[due+newPos]').between([0, Dexie.minKey], [0, Dexie.maxKey])
  const fresh = o.newLimit <= 0 ? [] : (o.deck || o.tag ? newCards.filter(match(o)) : newCards).limit(o.newLimit).toArray()
  const dueCapped = o.reviewLimit === undefined ? due : due.slice(0, Math.max(0, o.reviewLimit - (o.reviewsDoneToday ?? 0)))
  let q = [...dueCapped, ...(await fresh)]
  if (o.burySiblings) {
    // Like Anki: one card per note in a session, and none whose sibling you've already seen today.
    const start = new Date(now); start.setHours(0, 0, 0, 0)
    const seen = new Set((await db.revlog.where('ts').aboveOrEqual(start.getTime()).toArray()).map((r) => r.cardKey))
    const seenNotes = new Set([...seen].map((k) => k.split(':')[0]))
    const used = new Set<number>()
    q = q.filter((c) => {
      if (used.has(c.nid) || (seenNotes.has(String(c.nid)) && !seen.has(c.key))) return false
      used.add(c.nid); return true
    })
  }
  return o.max ? q.slice(0, o.max) : q
}

let seq = 0
/** Records a review, updates the card, returns its next due time. */
export async function grade(key: string, rating: Rating, ms: number, now = new Date()): Promise<{ due: number; id: number }> {
  const row = await db.cards.get(key)
  if (!row) throw new Error(`No card ${key}`)
  const cur = row.fsrs ? fromJson(row.fsrs) : createEmptyCard(now)
  const next = f.next(cur, now, rating as Grade).card
  const raw = next.due.getTime()
  const due = (await balancedDue(next.due, now)).getTime()
  const id = now.getTime() * 1000 + (seq++ % 1000)
  const wasReview = !!row.fsrs && cur.state === State.Review // only true reviews count toward the daily review limit
  await db.transaction('rw', db.cards, db.revlog, async () => {
    await db.revlog.put({ id, cardKey: key, rating, ts: now.getTime(), ms, source: 'app', synced: 0, ...(wasReview ? { wasReview: 1 as const } : {}) })
    await db.cards.put(apply({ ...row, dueShift: due - raw, shiftFor: id }, next, id))
  })
  await bump(now.getTime(), 1)
  if (wasReview) await bumpKey(`rev:${dayKey(now)}`, 1)
  return { due, id }
}

/** Removes the most recent in-app review and restores that card. Returns the removed review. */
export async function undoLast(): Promise<RevRow | undefined> {
  const last = await db.revlog.where('ts').above(0).reverse().filter((r) => r.source === 'app').first()
  return last ? undoRev(last.id) : undefined
}

/** Removes one specific review and restores its card and today's counters. */
export async function undoRev(id: number): Promise<RevRow | undefined> {
  const last = await db.revlog.get(id)
  if (!last) return
  await db.revlog.delete(last.id)
  if (last.wasReview) await bumpKey(`rev:${dayKey(last.ts)}`, -1)
  await rebuildStates([last.cardKey])
  await bump(last.ts, -1)
  if ((await db.revlog.where('cardKey').equals(last.cardKey).count()) === 0) {
    const k = `new:${dayKey(last.ts)}`
    await kvSet(k, Math.max(0, (await kvGet(k, 0)) - 1))
  }
  return last
}

/** The card's FSRS state (a fresh card when never reviewed). */
export const stateOf = (row: CardRow): FsrsCard => (row.fsrs ? fromJson(row.fsrs) : createEmptyCard())

/** Probability (0–1) the card is still remembered at `now`. */
export const retrievability = (row: CardRow, now: Date): number => (row.fsrs ? f.get_retrievability(fromJson(row.fsrs), now, false) : 0)

/** Load balancing: for intervals of 3+ days, move the due date up to 10% (at most 7 days) to the lightest nearby day. */
export async function balancedDue(target: Date, now: Date): Promise<Date> {
  const D = 86_400_000, days = (target.getTime() - now.getTime()) / D
  if (days < 3) return target
  const r = Math.min(7, Math.max(1, Math.round(days * 0.1)))
  const dayAt = (off: number) => { const d = new Date(target); d.setDate(d.getDate() + off); return d } // calendar days, so DST can't drift the time
  const tomorrow = new Date(now); tomorrow.setHours(0, 0, 0, 0); tomorrow.setDate(tomorrow.getDate() + 1)
  let best = 0, bestCount = Infinity
  for (const off of [0, ...Array.from({ length: r }, (_, i) => [-(i + 1), i + 1]).flat()]) {
    const lo = dayAt(off); lo.setHours(0, 0, 0, 0)
    const hi = new Date(lo); hi.setDate(hi.getDate() + 1)
    if (lo < tomorrow) continue
    const n = await db.cards.where('due').between(lo.getTime(), hi.getTime(), true, false).count()
    if (n < bestCount) { best = off; bestCount = n }
  }
  return dayAt(best)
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

/**
 * Breaks up long runs of one topic: walks the queue in order and, when the next card repeats the last topic,
 * pulls forward the nearest card (within a few places) from a different topic. Due order is mostly kept.
 */
export function interleave<T>(rows: T[], key: (r: T) => string, window = 6): T[] {
  const pool = rows.slice(), out: T[] = []
  while (pool.length) {
    const last = out.length ? key(out[out.length - 1]) : undefined
    let i = pool.slice(0, window).findIndex((r) => key(r) !== last)
    if (i < 0) i = 0
    out.push(pool.splice(i, 1)[0])
  }
  return out
}

/** Reorders as little as possible so two cards from the same note never come back to back
 *  (cloze 1 then cloze 2 gives the answer away). `prev` is the note just studied. */
export function spaceSiblings<T>(rows: T[], nid: (r: T) => string | number, prev?: string | number): T[] {
  const pool = rows.slice(), out: T[] = []
  while (pool.length) {
    const last = out.length ? nid(out[out.length - 1]) : prev
    let i = pool.findIndex((r) => nid(r) !== last)
    if (i < 0) i = 0
    out.push(pool.splice(i, 1)[0])
  }
  return out
}
