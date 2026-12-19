import type { usePomodoro } from '../core/pomodoro'
import { go } from '../settings'
import { breakPrompt } from '../core/adaptive'
import type { Ambient } from '../core/ambient'

const SOUNDS: [Ambient, string][] = [['off', 'Off'], ['brown', 'Brown noise'], ['rain', 'Rain'], ['lofi', 'Lo-fi rain'], ['lofi-piano', 'Piano'], ['lofi-cafe', 'Café'], ['lofi-night', 'Night']]

type Pomo = ReturnType<typeof usePomodoro>

export default function BreakRecap({ pomo, short, timer, onNext, left = 0, onFinish, ambient, setAmbient }: { pomo: Pomo; short: boolean; timer: string; onNext: () => void; left?: number; onFinish?: () => void; ambient: Ambient; setAmbient: (a: Ambient) => void }) {
  const s = pomo.summary
  const onBreak = pomo.phase === 'break' && !short
  return (
    <main className="page fade-in" style={{ maxWidth: 640 }}>
      <p style={{ margin: 0, color: 'var(--accent)', fontWeight: 500 }}>{short ? 'Session complete' : `Block ${pomo.block} complete`}</p>
      <h1 style={{ margin: 0, fontSize: 34, fontWeight: 400, letterSpacing: '-.02em' }}>{onBreak ? 'Nice work. Take a breather.' : 'Nice work.'}</h1>
      <section style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0,1fr))', gap: 10 }}>
        {[[s.cards, 'cards'], [`${s.pct}%`, 'correct'], [`${s.avgSec}s`, 'per card']].map(([v, l]) => (
          <div key={l} className="card" style={{ padding: 16 }}><span className="big" style={{ fontSize: 34 }}>{v}</span><p className="muted" style={{ margin: '4px 0 0', fontSize: 13 }}>{l}</p></div>
        ))}
      </section>
      {s.weakest && (
        <section className="card hatch" style={{ color: '#111' }}>
          <p style={{ margin: 0, fontSize: 13 }}>Weakest this block</p>
          <p style={{ margin: '2px 0 0', fontSize: 20, fontWeight: 500 }}>{s.weakest.tag.replaceAll('_', ' ').split('::').pop()} · {s.weakest.pct}%</p>
        </section>
      )}
      {onBreak && (
        <section className="card" style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16, minHeight: 240 }}>
          <div className="orb" style={{ width: 150, height: 150, borderRadius: '50%', background: 'radial-gradient(circle, var(--accent), transparent 70%)', display: 'flex', alignItems: 'center', justifyContent: 'center', animation: 'breathe 5s ease-in-out infinite alternate' }}>
            <span style={{ fontWeight: 500 }}>Breathe</span>
          </div>
          <p className="muted" style={{ margin: 0, textAlign: 'center' }}>{breakPrompt(pomo.block)}</p>
        </section>
      )}
      <div className="row" role="radiogroup" aria-label="Focus sound for the next block" style={{ justifyContent: 'center', gap: 6 }}>
        {SOUNDS.map(([id, label]) => <button key={id} role="radio" aria-checked={ambient === id} className="pill" onClick={() => setAmbient(id)} style={{ background: ambient === id ? 'var(--primary)' : 'var(--card)', color: ambient === id ? 'var(--on-primary)' : 'var(--text)', padding: '9px 14px' }}>{label}</button>)}
      </div>
      {left > 0 && onFinish && <button className="btn btn-accent" onClick={onFinish}>Finish the last {left} {left === 1 ? 'card' : 'cards'}</button>}
      <div className="row">
        <button className="btn btn-primary" style={{ flex: 1, minHeight: 64 }} onClick={onNext}>{onBreak ? `Next block in ${timer}` : short ? 'Keep going' : 'Start next block'}</button>
        <button className="btn btn-soft" style={{ minHeight: 64 }} onClick={() => go('/')}>Done</button>
      </div>
      <style>{'@keyframes breathe{from{transform:scale(.8)}to{transform:scale(1.05)}}'}</style>
    </main>
  )
}
