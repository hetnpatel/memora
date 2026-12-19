import { DEFAULTS } from '../settings'
import { db, kvGet, kvSet, type RevRow } from './db'
import { rebuildStates } from './scheduler'

type Backup = { app: 'memora'; v: 1; exportedAt: string; revlog: RevRow[]; kv: { k: string; v: unknown }[]; settings: string | null }

/** Everything needed to restore progress on any device. Decks and images are re-imported from Anki files. */
export async function exportProgress(): Promise<string> {
  const kv = await db.kv.filter((r) => /^(day|ankiday|new|fsrsParams)/.test(r.k)).toArray()
  let settings: string | null = null
  try { settings = localStorage.getItem('settings') } catch { /* not available */ }
  const b: Backup = { app: 'memora', v: 1, exportedAt: new Date().toISOString(), revlog: await db.revlog.toArray(), kv, settings }
  return JSON.stringify(b)
}

export async function importProgress(json: string): Promise<{ reviews: number }> {
  if (json.length > 200e6) throw new Error('That backup is too large.')
  let b: Backup
  try { b = JSON.parse(json) as Backup } catch { throw new Error("That file isn't a Memora backup.") }
  if (!b || b.app !== 'memora' || !Array.isArray(b.revlog)) throw new Error("That file isn't a Memora backup.")
  // Keep only well-formed review rows; anything else in the file is ignored.
  const ok = (r: RevRow) => r && Number.isSafeInteger(r.id) && typeof r.cardKey === 'string' && r.cardKey.length < 200 && [1, 2, 3, 4].includes(r.rating) && Number.isFinite(r.ts) && Number.isFinite(r.ms) && r.ms >= 0 && r.ms < 3_600_000 && (r.source === 'app' || r.source === 'anki')
  b.revlog = b.revlog.filter(ok).map((r) => ({ id: r.id, cardKey: r.cardKey, rating: r.rating, ts: r.ts, ms: r.ms, source: r.source, synced: 0 as const, ...(r.wasReview ? { wasReview: 1 as const } : {}), ...(['careless', 'unknown', 'mixed'].includes(r.why as string) ? { why: r.why } : {}) }))
  b.kv = (Array.isArray(b.kv) ? b.kv : []).filter((r) => r && typeof r.k === 'string' && r.k.length < 120 && JSON.stringify(r.v ?? null).length < 100_000)
  for (let i = 0; i < b.revlog.length; i += 1000) await db.revlog.bulkPut(b.revlog.slice(i, i + 1000))
  for (const r of b.kv ?? []) if (!(await kvGet(r.k, null))) await kvSet(r.k, r.v)
  try {
    if (typeof b.settings === 'string') {
      const theirs = JSON.parse(b.settings) as Record<string, unknown>, mine = JSON.parse(localStorage.getItem('settings') ?? '{}') as Record<string, unknown>
      // only known setting names, with the same type as the defaults
      for (const [k, v] of Object.entries(theirs)) if (k in DEFAULTS && typeof v === typeof (DEFAULTS as Record<string, unknown>)[k]) mine[k] = v
      localStorage.setItem('settings', JSON.stringify(mine)); window.dispatchEvent(new Event('settings'))
    }
  } catch { /* ignore a bad settings block */ }
  await rebuildStates()
  return { reviews: b.revlog.length }
}
