import { useEffect, useState } from 'react'
import { kvGet, kvSet } from '../core/db'

type Reminder = { on: boolean; hour: number; minute: number }
const supported = () => 'serviceWorker' in navigator && 'Notification' in window

/** Daily study reminder. Delivered by the installed app's background check (Android and desktop Chrome). */
export default function ReminderPanel() {
  const [r, setR] = useState<Reminder>({ on: false, hour: 19, minute: 0 })
  const [msg, setMsg] = useState<string>()
  useEffect(() => { kvGet<Reminder>('reminder', { on: false, hour: 19, minute: 0 }).then(setR) }, [])

  async function save(next: Reminder) {
    setR(next); await kvSet('reminder', next)
    if (!next.on) return
    if (!supported()) { setMsg('This browser can’t show reminders.'); return }
    if ((await Notification.requestPermission()) !== 'granted') { setMsg('Notifications are blocked for Memora in your browser settings.'); return }
    const reg = await navigator.serviceWorker.ready
    const ps = (reg as ServiceWorkerRegistration & { periodicSync?: { register: (t: string, o: object) => Promise<void> } }).periodicSync
    if (ps) {
      try { await ps.register('study-reminder', { minInterval: 60 * 60 * 1000 }); setMsg('Reminder on. It arrives after this time if cards are due and you haven’t studied yet.') }
      catch { setMsg('Install Memora to your home screen first, then turn this on again.') }
    } else setMsg('Reminders need Memora installed on Android or in desktop Chrome. iPhone reminders arrive once cloud sync is set up.')
  }

  const time = `${String(r.hour).padStart(2, '0')}:${String(r.minute).padStart(2, '0')}`
  return (
    <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <h2 style={{ margin: 0, fontSize: 18, fontWeight: 500 }}>Daily reminder</h2>
      <label className="row" style={{ justifyContent: 'space-between' }}>
        <span>Remind me to study</span>
        <input type="checkbox" checked={r.on} onChange={(e) => save({ ...r, on: e.target.checked })} style={{ width: 24, height: 24, accentColor: 'var(--accent)' }} />
      </label>
      <label className="row" style={{ justifyContent: 'space-between' }}>
        <span>After</span>
        <input type="time" value={time} onChange={(e) => { const [h, m] = e.target.value.split(':').map(Number); save({ ...r, hour: h || 0, minute: m || 0 }) }}
          style={{ padding: '10px 12px', borderRadius: 14, border: '1px solid var(--line)', background: 'var(--soft)' }} />
      </label>
      {r.on && supported() && <button className="btn btn-soft" style={{ background: 'var(--soft)' }} onClick={async () => (await navigator.serviceWorker.ready).active?.postMessage('test-reminder')}>Send a test reminder</button>}
      {msg && <p className="muted" style={{ margin: 0, fontSize: 14 }} aria-live="polite">{msg}</p>}
    </section>
  )
}
