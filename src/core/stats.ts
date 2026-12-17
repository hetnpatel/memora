import { db, kvGet, kvSet } from './db'

export const dayKey = (t: number | Date) => { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}` }

/** Consecutive days with at least one review, ending today (or yesterday if today has none yet). */
export function streak(days: Set<string>, today = new Date()): number {
  const d = new Date(today)
  if (!days.has(dayKey(d))) d.setDate(d.getDate() - 1)
  let n = 0
  while (days.has(dayKey(d))) { n++; d.setDate(d.getDate() - 1) }
  return n
}

export async function todayStats(newPerDay: number, now = new Date()) {
  const start = new Date(now); start.setHours(0, 0, 0, 0)
  const end = new Date(start); end.setDate(end.getDate() + 1)
  const [due, newAvail, doneToday, recent, newDone] = await Promise.all([
    db.cards.where('due').between(1, end.getTime(), true, false).count(),
    db.cards.where('due').equals(0).count(),
    db.revlog.where('ts').aboveOrEqual(start.getTime()).count(),
    db.revlog.where('ts').above(now.getTime() - 400 * 86_400_000).toArray(),
    newDoneToday(now),
  ])
  const days = new Set(recent.map((r) => dayKey(r.ts)))
  return { due, newLeft: Math.min(newAvail, Math.max(0, newPerDay - newDone)), doneToday, streak: streak(days, now), total: await db.cards.count() }
}

export const newDoneToday = (now = new Date()) => kvGet(`new:${dayKey(now)}`, 0)
export const bumpNewToday = async (now = new Date()) => kvSet(`new:${dayKey(now)}`, (await newDoneToday(now)) + 1)
