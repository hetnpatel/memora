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

export async function todayStats(newPerDay: number, now = new Date()) {
  const [due, newAvail, doneToday, dayRows, newDone] = await Promise.all([
    db.cards.where('due').between(1, now.getTime(), true, true).count(),
    db.cards.where('due').equals(0).count(),
    kvGet(`day:${dayKey(now)}`, 0),
    db.kv.where('k').startsWith('day:').or('k').startsWith('ankiday:').toArray(),
    newDoneToday(now),
  ])
  const days = new Set(dayRows.filter((r) => (r.v as number) > 0).map((r) => r.k.split(':')[1]))
  return { doneTodayReviews: doneToday, due, newLeft: Math.min(newAvail, Math.max(0, newPerDay - newDone)), doneToday, streak: streak(days, now), total: await db.cards.count() }
}

export const newDoneToday = (now = new Date()) => kvGet(`new:${dayKey(now)}`, 0)
export const bumpNewToday = async (now = new Date()) => kvSet(`new:${dayKey(now)}`, (await newDoneToday(now)) + 1)
