import { db, dayKey, type CardRow, type RevRow } from './db'
import { retrievability, stateOf } from './scheduler'

const D = 86_400_000
const startOfDay = (t: Date | number) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime() }
const clean = (s: string) => s.replace(/^[#^!]+/, '').replace(/^\d+[_\s-]*/, '').replace(/_/g, ' ').trim()

/** A readable topic: AnKing's ^Systems tag, else the first plain tag, else a hierarchical tag's second level. */
/** Tags that name nothing: note or deck ids, hashes, and Anki's own housekeeping tags. */
const junk = (t: string) => { const c = clean(t); return !c || /^[\d\s._-]+$/.test(t) || /^[0-9a-f-]{12,}$/i.test(t) || /^(marked|leech|duplicate|ankihub|anking|ak_)/i.test(c) }

export function topicOf(tags: string[]): string {
  for (const t of tags) { const m = /\^Systems::([^:]+)/.exec(t); if (m) return clean(m[1]) }
  const plain = tags.find((t) => !t.includes('::') && !junk(t))
  if (plain) return clean(plain)
  for (const t of tags) {
    if (!t.includes('::')) continue
    const segs = t.split('::').filter((s) => !junk(s))
    const pick = segs[1] ?? segs[0]
    if (pick) return clean(pick)
  }
  return 'Untagged'
}

/** Reviews due per day for the next `days` days; overdue cards count toward today. */
export async function forecast(now: Date, days = 14): Promise<{ day: string; count: number }[]> {
  const s = startOfDay(now)
  return Promise.all(Array.from({ length: days }, async (_, i) => ({
    day: dayKey(s + i * D),
    count: await db.cards.where('due').between(i === 0 ? 1 : s + i * D, s + (i + 1) * D, true, false).count(),
  })))
}

/** Reviews per day for the last `weeks` weeks (oldest first), counting imported Anki history too. */
export async function heatmap(now: Date, weeks = 15): Promise<{ day: string; count: number }[]> {
  const rows = await db.kv.where('k').startsWith('day:').or('k').startsWith('ankiday:').toArray()
  const by = new Map<string, number>()
  for (const r of rows) { const d = r.k.split(':')[1]; by.set(d, (by.get(d) ?? 0) + (r.v as number)) }
  const s = startOfDay(now), n = weeks * 7
  return Array.from({ length: n }, (_, i) => { const day = dayKey(s - (n - 1 - i) * D); return { day, count: by.get(day) ?? 0 } })
}

async function recent(now: Date, days: number): Promise<RevRow[]> {
  return db.revlog.where('ts').between(now.getTime() - days * D, now.getTime(), true, true).toArray()
}

export type Mastery = { topic: string; reviews: number; correct: number; pct?: number; cards: number }

/** Share of recent reviews above Again, per topic. Weakest scored topics first. */
export async function mastery(now: Date, windowDays = 60): Promise<Mastery[]> {
  const revs = await recent(now, windowDays)
  const keys = [...new Set(revs.map((r) => r.cardKey))]
  const topic = new Map<string, string>()
  ;(await db.cards.bulkGet(keys)).forEach((c, i) => topic.set(keys[i], c ? topicOf(c.tags) : 'Untagged'))
  const out = new Map<string, Mastery & { keys: Set<string> }>()
  for (const r of revs) {
    const t = topic.get(r.cardKey)!
    const m = out.get(t) ?? { topic: t, reviews: 0, correct: 0, cards: 0, keys: new Set<string>() }
    m.reviews++; if (r.rating > 1) m.correct++; m.keys.add(r.cardKey)
    out.set(t, m)
  }
  return [...out.values()]
    .map(({ keys: k, ...m }) => ({ ...m, cards: k.size, pct: m.reviews >= 5 ? Math.round((100 * m.correct) / m.reviews) : undefined }))
    .sort((a, b) => (a.pct === undefined ? 1 : 0) - (b.pct === undefined ? 1 : 0) || (a.pct ?? 0) - (b.pct ?? 0) || b.reviews - a.reviews)
}

/** Retention per week, oldest first (undefined for weeks without reviews). */
export async function weeklyTrend(now: Date, weeks = 8): Promise<{ weekStart: string; pct?: number; reviews: number }[]> {
  const revs = await recent(now, weeks * 7)
  return Array.from({ length: weeks }, (_, i) => {
    const hi = now.getTime() - (weeks - 1 - i) * 7 * D, lo = hi - 7 * D
    const w = revs.filter((r) => r.ts > lo && r.ts <= hi)
    const ok = w.filter((r) => r.rating > 1).length
    return { weekStart: dayKey(lo + 1), reviews: w.length, pct: w.length ? Math.round((100 * ok) / w.length) : undefined }
  })
}

/** Share of reviews answered right in the last 30 days, and the same for the 30 days before. */
export async function recall(now: Date): Promise<{ pct?: number; reviews: number; prev?: number }> {
  const revs = await recent(now, 60), cut = now.getTime() - 30 * D
  const pct = (rs: RevRow[]) => (rs.length ? Math.round((100 * rs.filter((r) => r.rating > 1).length) / rs.length) : undefined)
  const cur = revs.filter((r) => r.ts > cut), old = revs.filter((r) => r.ts <= cut)
  return { pct: pct(cur), reviews: cur.length, prev: pct(old) }
}

/** Cards forgotten 4 or more times (not suspended). */
export const leeches = (): Promise<string[]> => db.cards.filter((c) => c.lapses >= 4 && c.due !== -1).primaryKeys()

/** Cards that take over 30 s on average (at least 2 reviews in 90 days), slowest first. */
export async function timeSinks(now: Date, overSec = 30): Promise<string[]> {
  const by = new Map<string, number[]>()
  for (const r of await recent(now, 90)) by.set(r.cardKey, [...(by.get(r.cardKey) ?? []), r.ms])
  return [...by].filter(([, ms]) => ms.length >= 2 && ms.reduce((a, b) => a + b, 0) / ms.length > overSec * 1000)
    .sort((a, b) => b[1].reduce((x, y) => x + y, 0) / b[1].length - a[1].reduce((x, y) => x + y, 0) / a[1].length)
    .map(([k]) => k)
}

/** Average seconds per review over the last week (defaults when there's no history). */
export async function avgSeconds(now: Date): Promise<{ avgReviewSec: number; avgNewSec: number }> {
  const revs = (await recent(now, 7)).filter((r) => r.source === 'app' && r.ms > 0)
  const avg = revs.length ? revs.reduce((a, r) => a + Math.min(r.ms, 60_000), 0) / revs.length / 1000 : 8
  return { avgReviewSec: avg, avgNewSec: Math.max(20, avg * 2.5) }
}

export function plan(o: { due: number; newLeft: number; avgReviewSec: number; avgNewSec: number; focusMin: number }) {
  const minutes = Math.ceil((o.due * o.avgReviewSec + o.newLeft * o.avgNewSec) / 60)
  return { minutes, blocks: Math.max(minutes ? 1 : 0, Math.ceil(minutes / o.focusMin)) }
}

/** When new cards run out at the current pace, and whether that's after the exam. */
export function pace(o: { newRemaining: number; newPerDay: number; examDate: string; now: Date }) {
  const finishDays = o.newPerDay > 0 ? Math.ceil(o.newRemaining / o.newPerDay) : Infinity
  const finish = Number.isFinite(finishDays) ? dayKey(startOfDay(o.now) + finishDays * D) : undefined
  if (!o.examDate) return { finish, behind: false, daysLeft: undefined, neededPerDay: undefined }
  const [y, m, d] = o.examDate.split('-').map(Number)
  const daysLeft = Math.max(1, Math.round((new Date(y, m - 1, d).getTime() - startOfDay(o.now)) / D))
  return { finish, daysLeft, behind: !finish || finishDays > daysLeft, neededPerDay: Math.ceil(o.newRemaining / daysLeft) }
}

/** Reviewed cards you're most likely to have forgotten right now. */
export async function cramKeys(now: Date, n = 200): Promise<string[]> {
  const rows = await db.cards.where('due').above(0).toArray()
  return rows.map((c) => [c.key, retrievability(c, now)] as const).sort((a, b) => a[1] - b[1]).slice(0, n).map(([k]) => k)
}

/** Cards for one topic: due first, then new, then the weakest reviewed ones. */
export async function topicKeys(topic: string, now: Date, n = 30): Promise<string[]> {
  const rows = (await db.cards.filter((c) => c.due !== -1 && topicOf(c.tags) === topic).toArray())
  const due = rows.filter((c) => c.due > 0 && c.due <= now.getTime()).sort((a, b) => a.due - b.due)
  const fresh = rows.filter((c) => c.due === 0).sort((a, b) => a.newPos - b.newPos)
  const rest = rows.filter((c) => c.due > now.getTime()).sort((a, b) => retrievability(a, now) - retrievability(b, now))
  return [...due, ...fresh, ...rest].slice(0, n).map((c) => c.key)
}

/** Unsuspends cards tagged with the given UWorld question IDs; returns every matching card. */
export async function unlockUWorld(text: string): Promise<string[]> {
  const ids = new Set(text.match(/\d+/g) ?? [])
  if (!ids.size) return []
  const hits = await db.cards.filter((c) => c.tags.some((t) => { const m = /UWorld::(?:.*::)?(\d+)$/i.exec(t); return !!m && ids.has(m[1]) })).toArray()
  const unlocked: CardRow[] = hits.filter((c) => c.suspended).map((c) => ({ ...c, suspended: false, due: c.fsrs ? stateOf(c).due.getTime() : 0 }))
  await db.cards.bulkPut(unlocked)
  return hits.map((c) => c.key)
}

/** Share of tagged misses by reason over the last 30 days. */
export async function missReasons(now: Date): Promise<{ careless: number; unknown: number; mixed: number; total: number }> {
  const out = { careless: 0, unknown: 0, mixed: 0, total: 0 }
  await db.revlog.where('ts').aboveOrEqual(now.getTime() - 30 * 86_400_000).each((r) => { if (r.why) { out[r.why]++; out.total++ } })
  return out
}
