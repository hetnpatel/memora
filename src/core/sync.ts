import { SUPABASE_KEY, SUPABASE_URL } from '../config'
import type { SupabaseClient } from '@supabase/supabase-js'
import { db, kvGet, kvSet, type RevRow } from './db'
import { rebuildStates } from './scheduler'

const URL_: string | undefined = SUPABASE_URL
const KEY: string | undefined = SUPABASE_KEY
let client: Promise<SupabaseClient> | undefined
/** Loads the Supabase library only when sync is actually used. */
export function getClient(): Promise<SupabaseClient> | undefined {
  if (!URL_ || !KEY) return undefined
  client ??= import('@supabase/supabase-js').then(({ createClient }) => createClient(URL_, KEY, { auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }))
  return client
}
export const syncConfigured = () => !!(URL_ && KEY)

type Remote = { seq: number; id: number; card_key: string; rating: number; ts: number; ms: number; source: string }

/** Pushes local reviews, pulls other devices' reviews, then reschedules the touched cards. Returns counts. */
/** Removes an undone review from the server (best effort; devices that already pulled it keep it). */
export async function unsyncReview(id: number): Promise<void> {
  const supabase = await getClient()
  if (!supabase) return
  const { error } = await supabase.from('revlog').delete().eq('id', id)
  if (error) throw error
}

/** Syncs quietly when signed in and online; never throws. */
export async function autoSync(): Promise<void> {
  if (!syncConfigured() || !navigator.onLine) return
  try {
    const c = await getClient()
    if (!(await c!.auth.getSession()).data.session) return
    await sync()
    await (await import('./buddies')).pushMyStats().catch(() => undefined)
    dispatchEvent(new Event('memora:synced'))
  } catch { /* try again next time */ }
}

export async function sync(): Promise<{ pushed: number; pulled: number }> {
  const supabase = await getClient()
  if (!supabase) return { pushed: 0, pulled: 0 }
  const { data: u } = await supabase.auth.getUser()
  if (!u.user) throw new Error('Sign in to sync')
  const uid = u.user.id

  const local = await db.revlog.where('synced').equals(0).toArray()
  for (let i = 0; i < local.length; i += 500) {
    const b = local.slice(i, i + 500)
    const { error } = await supabase.from('revlog').upsert(b.map((r) => ({ user_id: uid, id: r.id, card_key: r.cardKey, rating: r.rating, ts: r.ts, ms: r.ms, source: r.source })), { onConflict: 'user_id,id', ignoreDuplicates: true })
    if (error) throw error
    await db.revlog.where('id').anyOf(b.map((r) => r.id)).modify({ synced: 1 })
  }

  // Page by the server's insert order (seq), not review time: a device that syncs late still gets pulled.
  let since = await kvGet<number>('lastPullSeq', 0), pulled = 0
  const touched = new Set<string>()
  for (;;) {
    const { data, error } = await supabase.from('revlog').select('seq,id,card_key,rating,ts,ms,source').gt('seq', since).order('seq').limit(1000)
    if (error) throw error
    if (!data?.length) break
    const rows: RevRow[] = (data as Remote[]).map((r) => ({ id: r.id, cardKey: r.card_key, rating: r.rating as RevRow['rating'], ts: r.ts, ms: r.ms, source: r.source === 'anki' ? 'anki' : 'app', synced: 1 }))
    // Keep miss reasons, which live only on this device.
    const mine = await db.revlog.bulkGet(rows.map((r) => r.id))
    await db.revlog.bulkPut(rows.map((r, i) => (mine[i]?.why ? { ...r, why: mine[i]!.why } : r)))
    rows.forEach((r) => touched.add(r.cardKey))
    pulled += rows.length
    since = (data as Remote[])[data.length - 1].seq
    if (data.length < 1000) break
  }
  await kvSet('lastPullSeq', since)
  if (touched.size) await rebuildStates([...touched])
  return { pushed: local.length, pulled }
}
