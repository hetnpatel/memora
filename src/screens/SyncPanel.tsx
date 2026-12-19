import { useEffect, useState } from 'react'
import { getClient, sync, syncConfigured } from '../core/sync'

export default function SyncPanel() {
  const [email, setEmail] = useState('')
  const [user, setUser] = useState<string>()
  const [msg, setMsg] = useState<string>()
  useEffect(() => { getClient()?.then((c) => c.auth.getUser()).then(({ data }) => setUser(data.user?.email ?? undefined)) }, [])

  if (!syncConfigured()) return <section className="card muted" style={{ fontSize: 14 }}>Cloud sync isn’t set up for this copy of the app. Your progress is saved on this device.</section>

  const run = async () => {
    setMsg('Syncing…')
    try { const r = await sync(); setMsg(`Synced: sent ${r.pushed}, received ${r.pulled} reviews.`) } catch (e) { setMsg(e instanceof Error ? e.message : 'Sync failed') }
  }
  return (
    <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <h2 style={{ margin: 0, fontSize: 18, fontWeight: 500 }}>Sync</h2>
      {user ? (
        <>
          <p className="muted" style={{ margin: 0 }}>Signed in as {user}</p>
          <div className="row">
            <button className="btn btn-primary" style={{ flex: 1 }} onClick={run}>Sync now</button>
            <button className="btn btn-soft" onClick={async () => { await (await getClient()!).auth.signOut(); setUser(undefined) }}>Sign out</button>
          </div>
        </>
      ) : (
        <form className="row" onSubmit={async (e) => {
          e.preventDefault()
          const { error } = await (await getClient()!).auth.signInWithOtp({ email, options: { emailRedirectTo: location.href.split('#')[0] } })
          setMsg(error ? error.message : 'Check your email for a sign-in link.')
        }}>
          <label style={{ flex: 1 }}><span className="muted" style={{ fontSize: 13 }}>Email</span>
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} style={{ width: '100%', padding: 12, borderRadius: 14, border: '1px solid var(--line)', background: 'var(--soft)' }} />
          </label>
          <button className="btn btn-primary btn-sm" style={{ alignSelf: 'flex-end', minHeight: 40, padding: '0 18px', fontSize: 14 }}>Send link</button>
        </form>
      )}
      {msg && <p style={{ margin: 0, fontSize: 14 }} aria-live="polite">{msg}</p>}
    </section>
  )
}
