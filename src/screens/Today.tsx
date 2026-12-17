import { useEffect, useState } from 'react'
import { todayStats } from '../core/stats'
import { go, type Mode, type Settings } from '../settings'
import { IGear, IMoon, IPlus, ISun, IUp } from '../ui/Icons'

type S = Awaited<ReturnType<typeof todayStats>>
const MODES: [Mode, string][] = [['glance', 'Glance'], ['classic', 'Classic'], ['audio', 'Audio']]

export default function Today({ settings, update }: { settings: Settings; update: (p: Partial<Settings>) => void }) {
  const [s, setS] = useState<S>()
  useEffect(() => { todayStats(settings.newPerDay).then(setS) }, [settings.newPerDay])
  const days = settings.examDate ? Math.ceil((new Date(settings.examDate).getTime() - Date.now()) / 86_400_000) : undefined
  const start = (min: number) => go(`/review?mode=${settings.mode}&min=${min}`)
  const hour = new Date().getHours()
  const hello = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  const st = s?.streak ?? 0
  const studied = (ago: number) => (s?.doneToday ? ago < st : ago >= 1 && ago <= st)
  const week = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - 6 + i); return { label: d.toLocaleDateString(undefined, { weekday: 'narrow' }), on: studied(6 - i), today: i === 6 } })

  return (
    <main className="page">
      <header className="row" style={{ justifyContent: 'space-between' }}>
        <div>
          <p className="muted" style={{ margin: 0, fontSize: 14 }}>{new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}</p>
          <h1 style={{ margin: '2px 0 0', fontSize: 34, fontWeight: 400, letterSpacing: '-.02em' }}>{hello}</h1>
        </div>
        <div className="row">
          <button className="pill btn-primary" aria-label="Toggle dark mode" onClick={() => update({ theme: settings.theme === 'light' ? 'dark' : 'light' })}>{settings.theme === 'light' ? <IMoon /> : <ISun />}</button>
          <button className="pill btn-soft" aria-label="Settings" onClick={() => go('/settings')}><IGear /></button>
        </div>
      </header>

      {s && s.total === 0 ? (
        <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2 style={{ margin: 0, fontWeight: 500 }}>Bring in your first deck</h2>
          <p className="muted" style={{ margin: 0 }}>Import an Anki .apkg or .colpkg file (AnKing works). Your review history comes along if the file has it.</p>
          <button className="btn btn-primary" onClick={() => go('/import')}><IPlus /> Import a deck</button>
        </section>
      ) : (
        <div className="today-grid">
          <section style={{ background: 'var(--accent)', color: 'var(--on-accent)', borderRadius: 32, padding: 22, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <span className="pill" style={{ background: 'rgba(255,255,255,.45)', padding: '8px 14px', fontSize: 14 }}>{days !== undefined ? `Exam in ${days} days` : 'Study streak'}</span>
              <button className="pill" style={{ background: '#fff', color: '#111', width: 48, height: 48, justifyContent: 'center', padding: 0 }} aria-label="Start a focus block" onClick={() => start(settings.focusMin)}><IUp /></button>
            </div>
            <div className="row" style={{ alignItems: 'flex-end', gap: 14 }}>
              <span className="big" style={{ fontSize: 88 }}>{s?.streak ?? 0}</span>
              <span style={{ fontSize: 18, paddingBottom: 12 }}>days in a row</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0,1fr))', gap: 6 }}>
              {week.map((d, i) => <span key={i} aria-label={`${d.label}${d.on ? ' studied' : ''}`} style={{ height: 36, borderRadius: 999, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 500, background: d.today && !d.on ? '#111' : d.on ? '#fff' : 'rgba(255,255,255,.35)', color: d.today && !d.on ? 'var(--accent)' : '#111' }}>{d.on ? '✓' : d.label}</span>)}
            </div>
          </section>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <section className="grid2">
            <div className="card"><span className="big" style={{ fontSize: 48 }}>{s?.due ?? '–'}</span><p className="muted" style={{ margin: '6px 0 0' }}>reviews due</p></div>
            <div className="card"><span className="big" style={{ fontSize: 48 }}>{s?.newLeft ?? '–'}</span><p className="muted" style={{ margin: '6px 0 0' }}>new today</p></div>
          </section>

          <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <h2 style={{ margin: '6px 0 0', fontSize: 18, fontWeight: 500 }}>Got a minute?</h2>
            <div className="grid2">
              <button className="card" style={{ textAlign: 'left' }} onClick={() => start(2)}><span className="big" style={{ fontSize: 32 }}>2 min</span><p className="muted" style={{ margin: '6px 0 0', fontSize: 14 }}>Quick burst</p></button>
              <button className="card" style={{ textAlign: 'left' }} onClick={() => start(5)}><span className="big" style={{ fontSize: 32 }}>5 min</span><p className="muted" style={{ margin: '6px 0 0', fontSize: 14 }}>Short session</p></button>
            </div>
            <button className="btn btn-primary" style={{ minHeight: 68 }} onClick={() => start(settings.focusMin)}>Start {settings.focusMin}-min focus block</button>
          </section>

          <section className="row" role="radiogroup" aria-label="Review style" style={{ background: 'var(--card)', borderRadius: 999, padding: 6 }}>
            {MODES.map(([m, label]) => (
              <button key={m} role="radio" aria-checked={settings.mode === m} className="pill" style={{ flex: 1, justifyContent: 'center', whiteSpace: 'nowrap', background: settings.mode === m ? 'var(--primary)' : 'transparent', color: settings.mode === m ? 'var(--on-primary)' : 'var(--text)' }} onClick={() => update({ mode: m })}>{label}</button>
            ))}
          </section>
          <button className="btn btn-soft" onClick={() => go('/import')}><IPlus /> Import another deck</button>
          </div>
        </div>
      )}
    </main>
  )
}
