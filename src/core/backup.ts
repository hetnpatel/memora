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
  const b = JSON.parse(json) as Backup
  if (b.app !== 'memora' || !Array.isArray(b.revlog)) throw new Error("That file isn't a Memora backup.")
  for (let i = 0; i < b.revlog.length; i += 1000) await db.revlog.bulkPut(b.revlog.slice(i, i + 1000))
  for (const r of b.kv ?? []) if (!(await kvGet(r.k, null))) await kvSet(r.k, r.v)
  try { if (b.settings) { localStorage.setItem('settings', b.settings); window.dispatchEvent(new Event('settings')) } } catch { /* not available */ }
  await rebuildStates()
  return { reviews: b.revlog.length }
}
