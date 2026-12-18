import { useEffect } from 'react'

const COLORS = ['var(--accent)', '#F3EDE2', '#C66A0A', 'var(--accent-soft)']

/** A once-per-milestone celebration: the folded spiral unfurls and confetti falls. */
export default function Milestone({ days, onClose }: { days: number; onClose: () => void }) {
  useEffect(() => { navigator.vibrate?.([12, 60, 12]) }, [])
  return (
    <div className="more-scrim" style={{ zIndex: 40, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }} onClick={onClose}>
      <div aria-hidden="true" style={{ position: 'fixed', inset: 0, overflow: 'hidden', pointerEvents: 'none' }}>
        {Array.from({ length: 28 }, (_, i) => (
          <span key={i} className="confetti" style={{ left: `${(i * 37) % 100}%`, background: COLORS[i % 4], animationDelay: `${(i % 7) * 90}ms`, animationDuration: `${1600 + (i % 5) * 220}ms`, transform: `rotate(${i * 29}deg)` }} />
        ))}
      </div>
      <section role="dialog" aria-label={`${days}-day streak`} className="card" style={{ maxWidth: 340, width: '100%', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, padding: 28, borderRadius: 32 }} onClick={(e) => e.stopPropagation()}>
        <img src="icon.svg" alt="" width={112} height={112} className="unfurl" style={{ borderRadius: 26 }} />
        <span className="big" style={{ fontSize: 64 }}>{days}</span>
        <h2 style={{ margin: 0, fontSize: 22, fontWeight: 500 }}>{days}-day streak</h2>
        <p className="muted" style={{ margin: 0 }}>You've studied {days} days in a row. That consistency is what makes spaced repetition work.</p>
        <button className="btn btn-primary" style={{ width: '100%' }} autoFocus onClick={onClose}>Keep going</button>
      </section>
    </div>
  )
}
