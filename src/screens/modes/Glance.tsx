import { useEffect, useRef, useState } from 'react'
import type { ModeProps } from '../Review'
import { IUp } from '../../ui/Icons'
import { answerOnly } from '../../core/render'
import CardFrame from '../../ui/CardFrame'

/** Tap the card to flip; swipe left = missed, right = got it; long-press Got it = easy. */
export default function Glance({ card, onGrade }: ModeProps) {
  const [flipped, setFlipped] = useState(false)
  const [dx, setDx] = useState(0)
  const start = useRef<number | null>(null)
  const press = useRef<number>(0)

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); setFlipped(true) }
      else if (flipped && (e.key === 'ArrowLeft' || e.key === '1')) onGrade(1)
      else if (flipped && (e.key === 'ArrowRight' || e.key === '3')) onGrade(3)
      else if (flipped && e.key === '2') onGrade(2)
      else if (flipped && e.key === '4') onGrade(4)
    }
    addEventListener('keydown', k)
    return () => removeEventListener('keydown', k)
  }, [flipped, onGrade])

  const up = () => {
    if (start.current === null) return
    const d = dx
    start.current = null; setDx(0)
    if (Math.abs(d) < 10) { setFlipped(true); return }
    if (flipped && d < -80) { navigator.vibrate?.(12); onGrade(1) }
    else if (flipped && d > 80) { navigator.vibrate?.(12); onGrade(3) }
  }

  return (
    <>
      <section
        onPointerDown={(e) => { start.current = e.clientX }}
        onPointerMove={(e) => start.current !== null && setDx(e.clientX - start.current)}
        onPointerUp={up} onPointerCancel={() => { start.current = null; setDx(0) }}
        style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 12, touchAction: 'pan-y', perspective: 900, transform: `translateX(${dx}px) rotate(${dx / 40}deg)`, transition: start.current === null ? 'transform .45s cubic-bezier(.2,1.5,.4,1)' : 'none', userSelect: 'none' }}>
        {flipped && Math.abs(dx) > 20 && <div aria-hidden="true" className="pill" style={{ position: 'fixed', top: '40%', left: '50%', transform: 'translateX(-50%)', zIndex: 2, fontSize: 20, fontWeight: 500, padding: '14px 24px', opacity: Math.min(1, Math.abs(dx) / 80), background: dx < 0 ? 'var(--miss-b)' : 'var(--primary)', color: dx < 0 ? 'var(--text)' : 'var(--on-primary)' }}>{dx < 0 ? '← Missed' : 'Got it →'}</div>}
        <div style={{ boxShadow: flipped && dx ? `0 0 ${Math.min(48, Math.abs(dx) / 2)}px ${Math.min(10, Math.abs(dx) / 12)}px ${dx > 0 ? 'var(--accent)' : 'var(--miss-a)'}` : 'none', transition: 'box-shadow .15s, flex .35s ease', background: 'var(--accent)', color: 'var(--on-accent)', borderRadius: 36, padding: 24, overflow: 'auto', display: 'flex', flexDirection: 'column', gap: 16, minHeight: 240, flex: flipped ? '0 0 auto' : 1 }}>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <span className="pill" style={{ background: 'rgba(255,255,255,.45)', padding: '8px 14px', fontSize: 14 }}>{card.tags.slice(0, 2).join(' · ') || 'Card'}</span>
            <span className="pill" style={{ background: '#fff', color: '#111', width: 48, height: 48, justifyContent: 'center', padding: 0 }} aria-hidden="true"><IUp /></span>
          </div>
          <div style={{ marginTop: 'auto' }}><CardFrame html={card.q} css={card.css} fontSize={flipped ? 22 : 30} onAccent /></div>
        </div>
        {flipped && (
          <div className="card flip-in" style={{ borderRadius: 36, padding: 24, flex: 1, overflow: 'auto', transformOrigin: 'top center' }}><CardFrame html={answerOnly(card.q, card.a)} css={card.css} /></div>
        )}
      </section>
      <p className="muted" style={{ margin: 0, textAlign: 'center', fontSize: 14 }}>{flipped ? 'Swipe or tap to grade · long-press Got it for Easy' : 'Tap the card to flip'}</p>
      <div className="grid2">
        <button className="btn hatchg" style={{ minHeight: 76, color: 'var(--text)' }} disabled={!flipped} onClick={() => onGrade(1)}>← Missed</button>
        <button className="btn btn-primary" style={{ minHeight: 76 }} disabled={!flipped}
          onPointerDown={() => { press.current = window.setTimeout(() => { press.current = -1; onGrade(4) }, 550) }}
          onPointerUp={() => { if (press.current !== -1) { clearTimeout(press.current); onGrade(3) } }}
          onPointerLeave={() => press.current > 0 && clearTimeout(press.current)}>Got it <span style={{ color: 'var(--accent)' }}>→</span></button>
      </div>
    </>
  )
}
