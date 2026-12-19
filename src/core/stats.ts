import { db, dayKey, kvGet, kvSet } from './db'

export { dayKey }

/** Consecutive days with at least one review, ending today (or yesterday if today has none yet). */
export function streak(days: Set<string>, today = new Date()): number {
  const d = new Date(today)
  if (!days.has(dayKey(d))) d.setDate(d.getDate() - 1)
  let n = 0
  while (days.has(dayKey(d))) { n++; d.setDate(d.getDate() - 1) }
  return n
}

export type StatsOpts = { deck?: string; reviewLimit?: number; reviewsDone?: number }
const inDeck = (deck: string) => (c: { deck: string }) => c.deck === deck || c.deck.startsWith(deck + '::')

/** Today's counts, matching what a session will actually show (study deck and review cap applied). */
export async function todayStats(newPerDay: number, now = new Date(), o: StatsOpts = {}) {
  const [due, newAvail, doneToday, dayRows, newDone] = await Promise.all([
    o.deck ? db.cards.where('due').between(1, now.getTime(), true, true).filter(inDeck(o.deck)).count() : db.cards.where('due').between(1, now.getTime(), true, true).count(),
    o.deck ? db.cards.where('due').equals(0).filter(inDeck(o.deck)).count() : db.cards.where('due').equals(0).count(),
    kvGet(`day:${dayKey(now)}`, 0),
    db.kv.where('k').startsWith('day:').or('k').startsWith('ankiday:').toArray(),
    newDoneToday(now),
  ])
  const days = new Set(dayRows.filter((r) => (r.v as number) > 0).map((r) => r.k.split(':')[1]))
  const reviewsDoneToday = await kvGet(`rev:${dayKey(now)}`, 0)
  const capped = o.reviewLimit ? Math.min(due, Math.max(0, o.reviewLimit - (o.reviewsDone ?? reviewsDoneToday))) : due
  return { doneTodayReviews: doneToday, reviewsDoneToday, dueAll: due, due: capped, newLeft: Math.min(newAvail, Math.max(0, newPerDay - newDone)), doneToday, streak: streak(days, now), total: await db.cards.count() }
}

export const newDoneToday = (now = new Date()) => kvGet(`new:${dayKey(now)}`, 0)
export const bumpNewToday = async (now = new Date()) => kvSet(`new:${dayKey(now)}`, (await newDoneToday(now)) + 1)

/** Minutes actually spent studying today (each card's time, capped at 2 minutes as when it was recorded). */
export async function minutesToday(now = new Date()): Promise<number> {
  const start = new Date(now); start.setHours(0, 0, 0, 0)
  let ms = 0
  await db.revlog.where('ts').aboveOrEqual(start.getTime()).each((r) => { ms += r.ms ?? 0 })
  return Math.round(ms / 60_000)
}
