import { go, type Mode, type Settings } from '../settings'
import { IX } from '../ui/Icons'
import SyncPanel from './SyncPanel'

const num = (label: string, value: number, min: number, max: number, set: (n: number) => void) => (
  <label className="row" style={{ justifyContent: 'space-between' }}>
    <span>{label}</span>
    <input type="number" min={min} max={max} value={value} onChange={(e) => set(Math.min(max, Math.max(min, Number(e.target.value) || min)))}
      style={{ width: 90, padding: '10px 12px', borderRadius: 14, border: '1px solid var(--line)', background: 'var(--soft)', textAlign: 'right' }} />
  </label>
)

export default function SettingsScreen({ settings: s, update }: { settings: Settings; update: (p: Partial<Settings>) => void }) {
  return (
    <main className="page" style={{ maxWidth: 640 }}>
      <header className="row" style={{ justifyContent: 'space-between' }}>
        <h1 style={{ margin: 0, fontSize: 30, fontWeight: 400 }}>Settings</h1>
        <button className="pill btn-soft" aria-label="Close" onClick={() => go('/')}><IX /></button>
      </header>
      <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <label className="row" style={{ justifyContent: 'space-between' }}>
          <span>Dark mode</span>
          <input type="checkbox" checked={s.theme === 'dark'} onChange={(e) => update({ theme: e.target.checked ? 'dark' : 'light' })} style={{ width: 24, height: 24, accentColor: 'var(--accent)' }} />
        </label>
        {num('Focus block (min)', s.focusMin, 5, 90, (n) => update({ focusMin: n }))}
        {num('Break (min)', s.breakMin, 1, 30, (n) => update({ breakMin: n }))}
        {num('New cards per day', s.newPerDay, 0, 500, (n) => update({ newPerDay: n }))}
        <label className="row" style={{ justifyContent: 'space-between' }}>
          <span>Review style</span>
          <select value={s.mode} onChange={(e) => update({ mode: e.target.value as Mode })} style={{ padding: '10px 12px', borderRadius: 14, border: '1px solid var(--line)', background: 'var(--soft)' }}>
            <option value="glance">Glance</option><option value="classic">Classic</option><option value="audio">Hands-free</option>
          </select>
        </label>
        <label className="row" style={{ justifyContent: 'space-between' }}>
          <span>Exam date</span>
          <input type="date" value={s.examDate} onChange={(e) => update({ examDate: e.target.value })} style={{ padding: '10px 12px', borderRadius: 14, border: '1px solid var(--line)', background: 'var(--soft)' }} />
        </label>
      </section>
      <SyncPanel />
    </main>
  )
}
