import { useEffect, useState } from 'react'
import type { usePomodoro } from '../core/pomodoro'
import { topicOf } from '../core/insights'
import { go } from '../settings'
import { breakPrompt } from '../core/adaptive'
import type { Ambient } from '../core/ambient'

const SOUNDS: [Ambient, string][] = [['off', 'Off'], ['brown', 'Brown noise'], ['rain', 'Rainstorm'], ['lofi', 'Lo-fi beats'], ['piano', 'Ambient piano'], ['fireside', 'Fireside lo-fi']]

type Pomo = ReturnType<typeof usePomodoro>

export default function BreakRecap({ pomo, short, timer, onNext, left = 0, onFinish, ambient, setAmbient }: { pomo: Pomo; short: boolean; timer: string; onNext: () => void; left?: number; onFinish?: () => void; ambient: Ambient; setAmbient: (a: Ambient) => void }) {
  const s = pomo.summary
  const onBreak = pomo.phase === 'break' && !short
  // Keep the breathing circle (and this block's number) on screen after the break timer runs out, until the next block starts
  const [blockNo] = useState(pomo.block)
  const [breathe, setBreathe] = useState(onBreak)
  useEffect(() => { if (onBreak) setBreathe(true) }, [onBreak])
  return (
    <main className="page fade-in" style={{ maxWidth: 640 }}>
      <p style={{ margin: 0, color: 'var(--accent)', fontWeight: 500 }}>{short ? 'Session complete' : `Block ${blockNo} complete`}</p>
      <h1 style={{ margin: 0, fontSize: 34, fontWeight: 400, letterSpacing: '-.02em' }}>{breathe ? 'Nice work. Take a breather.' : 'Nice work.'}</h1>
      <section style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0,1fr))', gap: 10 }}>
        {[[s.cards, 'cards'], [`${s.pct}%`, 'correct'], [`${s.avgSec}s`, 'per card']].map(([v, l]) => (
          <div key={l} className="card" style={{ padding: 16 }}><span className="big" style={{ fontSize: 34 }}>{v}</span><p className="muted" style={{ margin: '4px 0 0', fontSize: 13 }}>{l}</p></div>
        ))}
      </section>
      {s.weakest && (
        <section className="card hatch" style={{ color: '#111' }}>
          <p style={{ margin: 0, fontSize: 13 }}>Weakest this block</p>
          <p style={{ margin: '2px 0 0', fontSize: 20, fontWeight: 500 }}>{topicOf([s.weakest.tag])} · {s.weakest.pct}%</p>
        </section>
      )}
      {breathe && (
        <section className="card no-shimmer" style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16, minHeight: 240 }}>
          <div className="orb" style={{ width: 150, height: 150, borderRadius: '50%', background: 'radial-gradient(circle, var(--accent), transparent 70%)', display: 'flex', alignItems: 'center', justifyContent: 'center', animation: 'from-bar 1s cubic-bezier(.2,.8,.2,1) both, breathe 5s ease-in-out 1s infinite alternate' }}>
            <span style={{ fontWeight: 500 }}>Breathe</span>
          </div>
          <p className="muted" style={{ margin: 0, textAlign: 'center' }}>{onBreak ? breakPrompt(blockNo) : 'Break’s over. Start the next block when you’re ready.'}</p>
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
