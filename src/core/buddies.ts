import { getClient } from './sync'
import { kvGet } from './db'
import { dayKey, todayStats } from './stats'

export type Buddy = { handle: string; streak: number; studiedToday: boolean }
const CODE = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => CODE[b % CODE.length]).join('')

async function me() {
  const c = await getClient()
  const user = c && (await c.auth.getSession()).data.session?.user
  return c && user ? { c, uid: user.id } : undefined
}

/** Your profile (created on first use), with your shareable code. */
export async function myProfile(handle?: string): Promise<{ handle: string; code: string } | undefined> {
  const m = await me()
  if (!m) return
  const { data } = await m.c.from('profiles').select('handle,code').eq('user_id', m.uid).maybeSingle()
  if (data && !handle) return data
  const row = { user_id: m.uid, handle: handle ?? data?.handle ?? 'Me', code: data?.code ?? newCode() }
  const { error } = await m.c.from('profiles').upsert(row)
  if (error) throw error
  return { handle: row.handle, code: row.code }
}

/** Shares today's streak; called after each sync. */
export async function pushMyStats(): Promise<void> {
  const m = await me()
  if (!m) return
  const s = await todayStats(0)
  const today = dayKey(new Date())
  const studied = (await kvGet(`day:${today}`, 0)) > 0
  await m.c.from('profiles').update({ streak: s.streak, ...(studied ? { studied_on: today } : {}), updated_at: new Date().toISOString() }).eq('user_id', m.uid)
}

export async function addBuddy(code: string): Promise<boolean> {
  const m = await me()
  if (!m) return false
  const { data, error } = await m.c.rpc('add_buddy', { friend_code: code })
  if (error) throw error
  return !!data
}

/** Friends who have added you back (row-level security hides everyone else). */
export async function listBuddies(): Promise<Buddy[]> {
  const m = await me()
  if (!m) return []
  const { data } = await m.c.from('profiles').select('handle,streak,studied_on').neq('user_id', m.uid).order('streak', { ascending: false })
  const today = dayKey(new Date())
  return (data ?? []).map((p) => ({ handle: p.handle, streak: p.streak, studiedToday: p.studied_on === today }))
}
