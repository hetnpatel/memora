import { useEffect, useRef, useState } from 'react'
import type { ModeProps } from '../Review'
import { IUp } from '../../ui/Icons'
import { answerOnly } from '../../core/render'
import CardFrame from '../../ui/CardFrame'
import { keysBlocked } from '../../ui/keys'
import { cue } from '../../core/cues'
import { topicOf } from '../../core/insights'
import { topicColor } from '../../ui/topic'

/** Tap the card to flip; swipe left = missed, right = got it; long-press Got it = easy. */
export default function Glance({ card, onGrade }: ModeProps) {
  const [flipped, setFlipped] = useState(false)
  const [dx, setDx] = useState(0)
  const start = useRef<number | null>(null)
  const press = useRef<number>(0)
  const [fly, setFly] = useState(0)
  const flip = () => { if (!flipped) cue('flip'); setFlipped(true) }
  const flyTimer = useRef<number>(0)
  useEffect(() => () => clearTimeout(flyTimer.current), [])
  const send = (r: 1 | 2 | 3 | 4, dir: number) => { if (fly || leave) return; setFly(dir); flyTimer.current = window.setTimeout(() => onGrade(r), 170) }
  // Buttons and keys: a right answer lifts away, a miss tucks back into the deck (swipes keep flying with your finger)
  const [leave, setLeave] = useState<'good' | 'again'>()
  const gradeNow = (r: 1 | 2 | 3 | 4) => {
    if (fly || leave) return
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { onGrade(r); return }
    setLeave(r === 1 ? 'again' : 'good'); flyTimer.current = window.setTimeout(() => onGrade(r), 300)
  }

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (keysBlocked(e)) return
      if ((e.target as HTMLElement).tagName === 'BUTTON' && (e.key === ' ' || e.key === 'Enter')) return // let buttons handle their own activation
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); flip() }
      else if (flipped && (e.key === 'ArrowLeft' || e.key === '1')) gradeNow(1)
      else if (flipped && (e.key === 'ArrowRight' || e.key === '3')) gradeNow(3)
      else if (flipped && e.key === '2') gradeNow(2)
      else if (flipped && e.key === '4') gradeNow(4)
    }
    addEventListener('keydown', k)
    return () => removeEventListener('keydown', k)
  }, [flipped, onGrade, fly, leave]) // eslint-disable-line react-hooks/exhaustive-deps

  const up = () => {
    if (start.current === null) return
    const d = dx
    start.current = null; setDx(0)
    if (Math.abs(d) < 10) { flip(); return }
    if (flipped && d < -80) { navigator.vibrate?.(12); send(1, -1) }
    else if (flipped && d > 80) { navigator.vibrate?.(12); send(3, 1) }
  }

  return (
    <>
      <section
        onPointerDown={(e) => { if (!leave) start.current = e.clientX }}
        onPointerMove={(e) => start.current !== null && setDx(e.clientX - start.current)}
        onPointerUp={up} onPointerCancel={() => { start.current = null; setDx(0) }}
        style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 12, touchAction: 'pan-y', perspective: 900, transform: fly ? `translateX(${fly * 130}%) rotate(${fly * 14}deg)` : `translateX(${dx}px) rotate(${dx / 40}deg)`, opacity: fly ? 0 : 1, transition: fly ? 'transform .2s ease-in, opacity .2s' : start.current === null ? 'transform .45s cubic-bezier(.2,1.5,.4,1)' : 'none', userSelect: 'none', position: 'relative' }} className={`card-enter${leave ? ` leave-${leave}` : ''}`}>
        <div className="stack-peek" aria-hidden="true" />
        {flipped && Math.abs(dx) > 20 && <div aria-hidden="true" className="pill" style={{ position: 'fixed', top: '40%', left: '50%', transform: 'translateX(-50%)', zIndex: 2, fontSize: 20, fontWeight: 500, padding: '14px 24px', opacity: Math.min(1, Math.abs(dx) / 80), background: dx < 0 ? 'var(--miss-b)' : 'var(--primary)', color: dx < 0 ? 'var(--text)' : 'var(--on-primary)' }}>{dx < 0 ? '← Missed' : 'Got it →'}</div>}
        <div className="study-card" style={{ boxShadow: flipped && dx ? `0 0 ${Math.min(48, Math.abs(dx) / 2)}px ${Math.min(10, Math.abs(dx) / 12)}px ${dx > 0 ? 'var(--accent)' : 'var(--miss-a)'}` : 'none', transition: 'box-shadow .15s, flex .35s ease', background: 'var(--accent)', color: 'var(--on-accent)', borderRadius: 36, padding: 24, overflow: 'auto', display: 'flex', flexDirection: 'column', gap: 16, minHeight: 0, flex: flipped ? '0 0 34%' : 1 }}>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <span className="pill" style={{ background: 'rgba(255,255,255,.45)', padding: '8px 14px', fontSize: 14 }}><span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: '50%', background: topicColor(topicOf(card.tags)) }} />{topicOf(card.tags)}</span>
            <span className="pill" style={{ background: '#fff', color: '#111', width: 48, height: 48, justifyContent: 'center', padding: 0 }} aria-hidden="true"><IUp /></span>
          </div>
          <div style={{ flex: 1, minHeight: 0, display: 'flex' }}><CardFrame html={card.q} css={card.css} onAccent fit /></div>
        </div>
        {flipped && (
          <div className="card flip-in" style={{ borderRadius: 36, padding: 24, flex: 1, minHeight: 0, display: 'flex', transformOrigin: 'top center' }}><CardFrame html={answerOnly(card.q, card.a)} css={card.css} fit /></div>
        )}
      </section>
      <p className="muted" style={{ margin: 0, textAlign: 'center', fontSize: 14 }}>{flipped ? 'Swipe or tap to grade · long-press Got it for Easy' : 'Tap the card to flip'}</p>
      <div className="grid2">
        <button className="btn hatchg" style={{ minHeight: 76, color: 'var(--text)' }} disabled={!flipped} onClick={() => gradeNow(1)}>← Missed</button>
        <button className="btn btn-primary" style={{ minHeight: 76 }} disabled={!flipped}
          onPointerDown={() => { press.current = window.setTimeout(() => { press.current = -1; navigator.vibrate?.(20); gradeNow(4) }, 550) }}
          onPointerLeave={() => press.current > 0 && clearTimeout(press.current)}
          onClick={() => { if (press.current === -1) { press.current = 0; return } clearTimeout(press.current); gradeNow(3) }}>Got it <span style={{ color: 'var(--accent)' }}>→</span></button>
      </div>
    </>
  )
}
