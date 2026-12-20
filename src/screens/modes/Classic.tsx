import { useEffect, useRef, useState } from 'react'
import type { ModeProps } from '../Review'
import type { Rating } from '../../core/db'
import CardFrame from '../../ui/CardFrame'
import ScribblePad from '../../ui/ScribblePad'
import { Tilt } from '../../ui/motion'
import { keysBlocked } from '../../ui/keys'
import { cue } from '../../core/cues'

const BTN: [Rating, string, string, string][] = [
  [1, 'Again', 'again', ''], [2, 'Hard', 'hard', ''], [3, 'Good', 'good', ''], [4, 'Easy', 'easy', ''],
]

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

/** Show answer, then four buttons with next intervals; optional typed answer. */
export default function Classic({ card, intervals, onGrade }: ModeProps) {
  const [flipped, setFlipped] = useState(false)
  const [typed, setTyped] = useState('')
  const drag = useRef<number | null>(null)
  const [dx, setDx] = useState(0)
  const [fly, setFly] = useState(0)
  const flyT = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(flyT.current), [])
  // Grade motion: a right answer slides the card away (the next one rises in from below);
  // Again tucks it back into the deck. Skipped when reduced motion is on.
  const [leave, setLeave] = useState<'good' | 'again'>()
  const gradeNow = (r: Rating) => {
    if (fly || leave) return
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { onGrade(r); return }
    setLeave(r === 1 ? 'again' : 'good'); flyT.current = setTimeout(() => onGrade(r), 290)
  }
  const [scribble, setScribble] = useState(() => matchMedia('(any-pointer: coarse) and (min-width: 700px)').matches)
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (keysBlocked(e) || fly) return
      if ((e.target as HTMLElement).tagName === 'INPUT' && e.key !== 'Enter') return
      if (!flipped && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); setFlipped(true) }
      else if (flipped && ['1', '2', '3', '4'].includes(e.key)) gradeNow(Number(e.key) as Rating)
      else if (flipped && e.key === ' ') { e.preventDefault(); gradeNow(3) }
    }
    addEventListener('keydown', k)
    return () => removeEventListener('keydown', k)
  }, [flipped, onGrade, fly, leave]) // eslint-disable-line react-hooks/exhaustive-deps
  const ok = card.typeAnswer !== undefined && norm(typed) !== '' && (norm(card.typeAnswer).includes(norm(typed)) || norm(typed).includes(norm(card.typeAnswer)))

  return (
    <>
      <div
        onClick={() => { if (!flipped) { cue('flip'); setFlipped(true) } }}
        onPointerDown={(e) => { if (!flipped || fly) return; drag.current = e.clientX; e.currentTarget.setPointerCapture(e.pointerId) }}
        onPointerMove={(e) => { if (drag.current !== null) setDx(e.clientX - drag.current) }}
        onPointerUp={() => {
          if (drag.current === null) return
          drag.current = null
          if (Math.abs(dx) > 90) { const d = Math.sign(dx); setFly(d); flyT.current = setTimeout(() => onGrade(d < 0 ? 1 : 3), 200) } else setDx(0)
        }}
        onPointerCancel={() => { drag.current = null; setDx(0) }}
        className={`card-enter${leave ? ` leave-${leave}` : ''}`}
        style={{ flex: 1, minHeight: 0, display: 'flex', userSelect: 'none', WebkitUserSelect: 'none', transformOrigin: '50% 120%', position: 'relative', cursor: flipped ? 'grab' : 'pointer', touchAction: flipped ? 'pan-y' : 'auto',
          transform: fly ? `translateX(${fly * 130}%) rotate(${fly * 14}deg)` : dx ? `translateX(${dx}px) rotate(${dx / 28}deg)` : undefined,
          transition: drag.current !== null ? 'none' : 'transform .32s cubic-bezier(.2,.9,.3,1), opacity .32s', opacity: fly ? 0 : 1 }}>
        {flipped && dx < -10 && <span className="swipe-hint l" style={{ opacity: Math.min(1, -dx / 90) }}>Again</span>}
        {flipped && dx > 10 && <span className="swipe-hint r" style={{ opacity: Math.min(1, dx / 90) }}>Good</span>}
        <Tilt><section key={flipped ? 'a' : 'q'} className={`card study-card${flipped ? ' flip-in flip-depth' : ''}`} style={{ flex: 1, minWidth: 0, borderRadius: 32, padding: 26, transformOrigin: 'center', display: 'flex' }}><CardFrame html={flipped ? card.a : card.q} css={card.css} fit /></section></Tilt>
      </div>
      {card.typeAnswer !== undefined && (
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span className="muted" style={{ fontSize: 14 }}>Type your answer</span>
          <input data-answer value={typed} onChange={(e) => setTyped(e.target.value)} disabled={flipped} onKeyDown={(e) => e.key === 'Enter' && setFlipped(true)}
            style={{ padding: 14, borderRadius: 18, border: '1px solid var(--line)', background: 'var(--card)', fontSize: 17 }} />
          {flipped && <span style={{ fontSize: 14, color: ok ? '#1E7A4F' : '#B3261E' }}>{ok ? '✓ Match' : `✗ Expected: ${card.typeAnswer}`}</span>}
        </label>
      )}
      {flipped ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0,1fr))', gap: 8 }}>
          {BTN.map(([r, label, tone]) => (
            <button key={r} className={`grade-btn ${tone}`} disabled={!!fly || !!leave} onClick={() => gradeNow(r)}>
              <span className="g-label">{label}</span><span className="g-ivl">{intervals?.[r] ?? ''}</span>
              <kbd aria-hidden="true">{r}</kbd>
            </button>
          ))}
        </div>
      ) : (
        <>
          {scribble && <ScribblePad />}
          <div className="row">
            <button className="btn btn-soft" style={{ minHeight: 68 }} aria-pressed={scribble} onClick={() => setScribble(!scribble)}>{scribble ? 'Hide pad' : 'Scribble'}</button>
            <button className="btn btn-primary" style={{ minHeight: 68, flex: 1 }} onClick={() => { cue('flip'); setFlipped(true) }}>Show answer</button>
          </div>
        </>
      )}
    </>
  )
}
