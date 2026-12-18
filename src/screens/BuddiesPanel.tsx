import { useEffect, useState } from 'react'
import { syncConfigured, getClient } from '../core/sync'
import { EmptyArt } from '../ui/motion'
import { addBuddy, listBuddies, myProfile, type Buddy } from '../core/buddies'

/** Share streaks with friends. Needs cloud sync and sign-in. */
export default function BuddiesPanel() {
  const [signedIn, setSignedIn] = useState(false)
  const [me, setMe] = useState<{ handle: string; code: string }>()
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [list, setList] = useState<Buddy[]>([])
  const [msg, setMsg] = useState<string>()

  useEffect(() => {
    getClient()?.then((c) => c.auth.getSession()).then(async ({ data }) => {
      if (!data.session) return
      setSignedIn(true)
      const p = await myProfile(); setMe(p); setName(p?.handle ?? '')
      setList(await listBuddies())
    }).catch(() => setMsg('Couldn’t reach study buddies right now.'))
  }, [])

  if (!syncConfigured()) return null
  return (
    <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <h2 style={{ margin: 0, fontSize: 18, fontWeight: 500 }}>Study buddies</h2>
      {!signedIn ? <p className="muted" style={{ margin: 0, fontSize: 14 }}>Sign in under Sync to share streaks with friends.</p> : (
        <>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <span className="muted" style={{ fontSize: 14 }}>Your code</span>
            <strong style={{ letterSpacing: '.18em', fontSize: 18 }}>{me?.code ?? '…'}</strong>
          </div>
          <label className="row" style={{ justifyContent: 'space-between', gap: 8 }}>
            <span>Your name</span>
            <input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} onBlur={async () => name.trim() && setMe(await myProfile(name.trim()))}
              style={{ width: 160, padding: '10px 12px', borderRadius: 14, border: '1px solid var(--line)', background: 'var(--soft)' }} />
          </label>
          <form className="row" onSubmit={async (e) => {
            e.preventDefault()
            try { setMsg((await addBuddy(code)) ? 'Added. They’ll appear once they add your code too.' : 'No one has that code.'); setCode(''); setList(await listBuddies()) }
            catch { setMsg('Couldn’t add that code. Try again.') }
          }}>
            <input aria-label="Friend's code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Friend's code" maxLength={6} required
              style={{ flex: 1, padding: '12px 14px', borderRadius: 14, border: '1px solid var(--line)', background: 'var(--soft)', letterSpacing: '.12em' }} />
            <button className="btn btn-primary">Add</button>
          </form>
          {list.length === 0 ? <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}><EmptyArt kind="friends" /><p className="muted" style={{ margin: 0, fontSize: 14 }}>No buddies yet. Share your code with a friend.</p></div> : (
            <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
              {list.map((b) => (
                <li key={b.handle} className="row" style={{ justifyContent: 'space-between', background: 'var(--soft)', borderRadius: 16, padding: '12px 14px' }}>
                  <span>{b.handle}{b.studiedToday && <span style={{ color: 'var(--accent)', marginLeft: 8 }} aria-label="studied today">✓ today</span>}</span>
                  <span className="big" style={{ fontSize: 22 }}>{b.streak}<span className="muted" style={{ fontSize: 13, marginLeft: 4, fontFamily: 'Inter' }}>days</span></span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {msg && <p className="muted" style={{ margin: 0, fontSize: 14 }} aria-live="polite">{msg}</p>}
    </section>
  )
}
