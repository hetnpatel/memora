import { useEffect, useRef, useState } from 'react'
import type { ModeProps } from '../Review'
import { canListen, listen, speak, stopListening, stopSpeech } from '../../core/speech'
import { answerOnly as split, stripHtml } from '../../core/render'
import { IMic } from '../../ui/Icons'
import CardFrame from '../../ui/CardFrame'

const CMDS: [string, string][] = [['answer', 'Reveal'], ['repeat', 'Re-read'], ['again', 'Missed'], ['good', 'Got it']]

/** Reads the card aloud; grade by voice ("again", "good", "repeat", "skip") or by tapping. */
export default function Audio({ card, onGrade, timer }: ModeProps) {
  const answerOnly = (a: string) => split(card.q, a)
  const [flipped, setFlipped] = useState(false)
  const [state, setState] = useState<'reading' | 'listening' | 'paused'>('reading')
  const live = useRef(true)
  const voice = canListen()

  const paused = useRef(false)
  const [denied, setDenied] = useState(false)
  async function run(side: 'q' | 'a') {
    paused.current = false
    setState('reading')
    await speak(stripHtml(side === 'q' ? card.q : answerOnly(card.a)))
    if (!live.current || paused.current) return
    if (!voice || denied) { setState('paused'); return }
    await wait(side)
  }
  /** Keeps listening until you say a command; never reveals or grades on silence. */
  async function wait(side: 'q' | 'a') {
    setState('listening')
    const words = side === 'q' ? ['answer', 'show', 'reveal', 'repeat', 'again', 'good', 'skip'] : ['again', 'good', 'easy', 'hard', 'repeat', 'skip']
    while (live.current && !paused.current) {
      const t0 = Date.now()
      const heard = await listen(words)
      if (!live.current || paused.current) return
      if (heard === 'denied') { setDenied(true); setState('paused'); return }
      if (heard) { act(heard, side); return }
      if (Date.now() - t0 < 400) await new Promise((r) => setTimeout(r, 400)) // don't spin if the mic ends instantly
    }
  }
  function act(cmd: string | null, side: 'q' | 'a') {
    if (cmd === 'repeat') return run(side)
    if (cmd === 'answer' || cmd === 'show' || cmd === 'reveal') { setFlipped(true); return run('a') }
    if (cmd === 'again') return onGrade(1)
    if (cmd === 'hard') return onGrade(2)
    if (cmd === 'good' || cmd === 'skip') return onGrade(3)
    if (cmd === 'easy') return onGrade(4)
  }
  useEffect(() => { live.current = true; run('q'); return () => { live.current = false; stopSpeech(); stopListening() } }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const bars = [30, 52, 40, 78, 60, 92, 48, 70, 86, 44, 64, 36, 74, 50, 32, 24]
  return (
    <>
      <div className="row" style={{ alignItems: 'stretch' }}>
        <section className="card" style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 10, minHeight: 230 }}>
          <span className="muted" style={{ fontSize: 12, letterSpacing: '.06em' }}>{flipped ? 'ANSWER' : 'NOW READING'}</span>
          <div style={{ flex: 1, minHeight: 120, display: 'flex' }}><CardFrame html={flipped ? answerOnly(card.a) : card.q} css={card.css} fit /></div>
          <span className="muted" style={{ marginTop: 'auto', fontSize: 13 }}>{card.tags.slice(0, 2).join(' · ')}</span>
        </section>
        <div style={{ width: 92, background: 'var(--soft)', borderRadius: 46, padding: 8, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}>
          <div className="study-card" style={{ height: '72%', borderRadius: 40, background: 'var(--accent)', color: '#111', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
            <span style={{ fontSize: 20, fontWeight: 500, fontVariantNumeric: 'tabular-nums' }}>{timer}</span><span style={{ fontSize: 11 }}>focus</span>
          </div>
        </div>
      </div>
      <div className="card" aria-hidden="true" style={{ height: 110, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
        {bars.map((h, i) => <span key={i} className={i === 5 ? 'hatch' : ''} style={{ width: 12, borderRadius: 6, height: state === 'paused' ? 12 : h, transition: 'height .4s', background: i === 5 ? undefined : ['var(--primary)', '#8E9197', '#C9CBD0'][i % 3] }} />)}
      </div>
      <div className="row" style={{ justifyContent: 'center' }}>
        <button aria-label={state === 'paused' ? 'Resume reading' : 'Pause'} onClick={() => { if (state === 'paused') run(flipped ? 'a' : 'q'); else { paused.current = true; stopSpeech(); stopListening(); setState('paused') } }}
          style={{ width: 104, height: 104, borderRadius: '50%', border: '6px solid var(--accent)', background: '#111', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><IMic /></button>
      </div>
      <p className="muted" style={{ margin: 0, textAlign: 'center' }} aria-live="polite">
        {state === 'reading' ? 'Reading…' : state === 'listening' ? (flipped ? 'Listening: say again, hard, good or easy' : 'Listening: say “answer” when you’re ready') : denied ? 'The microphone isn’t available here. Tap below to continue.' : voice ? 'Paused. Tap the mic to continue.' : 'Voice commands aren’t supported in this browser. Tap below.'}
      </p>
      <div className="grid2">
        {CMDS.map(([say, does]) => (
          <button key={say} className="card row" style={{ justifyContent: 'space-between', padding: '14px 16px', borderRadius: 24 }}
            onClick={() => { paused.current = true; stopSpeech(); stopListening(); if (!flipped && (say === 'good' || say === 'again')) { setFlipped(true); run('a') } else act(say, flipped ? 'a' : 'q') }}>
            <span style={{ fontSize: 16 }}>“{say}”</span>
            <span className="pill" style={{ padding: '5px 10px', fontSize: 12, background: say === 'good' ? 'var(--primary)' : say === 'repeat' ? 'var(--accent-soft)' : 'var(--soft)', color: say === 'good' ? 'var(--on-primary)' : say === 'repeat' ? 'var(--on-soft)' : 'var(--text)' }}>{does}</span>
          </button>
        ))}
      </div>
    </>
  )
}
