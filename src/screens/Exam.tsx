import { useEffect, useState } from 'react'
import { db } from '../core/db'
import { loadCard, type CardView } from '../core/cardview'
import { answerOnly, stripHtml } from '../core/render'
import { examKeys } from '../core/study'
import { startDrill } from '../drill'
import { go } from '../settings'
import CardFrame from '../ui/CardFrame'
import { Tilt } from '../ui/motion'
import { IX } from '../ui/Icons'

const PER_CARD = 90_000

/** Timed practice test: answer every card with no feedback, then see your score. Doesn't change your schedule. */
export default function Exam() {
  const [keys, setKeys] = useState<string[]>()
  const [cards, setCards] = useState<CardView[]>()
  const [i, setI] = useState(0)
  const [marks, setMarks] = useState<boolean[]>([])
  const [ends, setEnds] = useState(0)
  const [now, setNow] = useState(Date.now())
  const done = !!keys && !!cards && (i >= keys.length || now >= ends)
  useEffect(() => {
    // Load one card at a time so images aren't released before they're shown.
    if (!keys || i >= keys.length || cards?.[i]) return
    db.cards.get(keys[i]).then((c) => c && loadCard(c)).then((v) => v && setCards((xs) => { const n = [...(xs ?? [])]; n[i] = v; return n }))
  }, [keys, i, cards])
  useEffect(() => { if (!cards || done) return; const t = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t) }, [cards, done])

  async function begin(n: number) {
    const k = await examKeys(n)
    setKeys(k); setCards([]); setI(0); setMarks([]); setEnds(Date.now() + k.length * PER_CARD); setNow(Date.now())
  }
  const mark = (ok: boolean) => { setMarks([...marks, ok]); setI(i + 1) }
  const left = Math.max(0, Math.ceil((ends - now) / 1000))

  if (!keys || !cards) return (
    <main className="page" style={{ maxWidth: 560 }}>
      <header className="row" style={{ justifyContent: 'space-between' }}>
        <h1 style={{ margin: 0, fontSize: 30, fontWeight: 400 }}>Exam mode</h1>
        <button className="pill btn-soft" aria-label="Close" onClick={() => go('/')}><IX /></button>
      </header>
      <p className="muted" style={{ margin: 0 }}>A timed block like the real thing: 90 seconds a card, no answers until the end. Your schedule isn't affected.</p>
      {[20, 40].map((n) => <button key={n} className="btn btn-primary" style={{ minHeight: 64 }} onClick={() => begin(n)}>{n} cards · {n * 1.5} minutes</button>)}
    </main>
  )

  if (done) {
    const answered = marks.length, right = marks.filter(Boolean).length
    const missed = keys.slice(0, answered).filter((_, k) => !marks[k])
    return (
      <main className="page fade-in" style={{ maxWidth: 640 }}>
        <p style={{ margin: 0, color: 'var(--accent)', fontWeight: 500 }}>Block complete</p>
        <div className="row" style={{ alignItems: 'flex-end', gap: 12 }}>
          <span className="big" style={{ fontSize: 88 }}>{answered ? Math.round((100 * right) / answered) : 0}%</span>
          <span className="muted" style={{ paddingBottom: 14 }}>{right} of {answered} correct{answered < keys.length ? ` · ${keys.length - answered} unanswered` : ''}</span>
        </div>
        <div className="row">
          <button className="btn btn-primary" style={{ flex: 1 }} disabled={!missed.length} onClick={() => startDrill(missed, 'Exam misses')}>Drill {missed.length} missed</button>
          <button className="btn btn-soft" onClick={() => go('/')}>Done</button>
        </div>
        <ol style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 8 }}>
          {cards.slice(0, answered).map((c, k) => c && (
            <li key={c.key} className="card" style={{ padding: 14, display: 'flex', gap: 12 }}>
              <span aria-label={marks[k] ? 'Correct' : 'Missed'} style={{ color: marks[k] ? '#2E9E6A' : 'var(--accent)', fontWeight: 600 }}>{marks[k] ? '✓' : '✗'}</span>
              <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}><span>{stripHtml(c.q).slice(0, 140)}</span><span className="muted" style={{ fontSize: 14 }}>{stripHtml(answerOnly(c.q, c.a)).slice(0, 140)}</span></span>
            </li>
          ))}
        </ol>
      </main>
    )
  }

  const c = cards[i]
  if (!c) return <p className="page muted">Loading…</p>
  return (
    <main className="page" style={{ maxWidth: 720, height: '100%' }}>
      <header className="row" style={{ justifyContent: 'space-between' }}>
        <button className="pill btn-soft" aria-label="End exam" onClick={() => setEnds(Date.now())}><IX /></button>
        <span className="pill btn-primary">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</span>
        <span className="pill btn-soft">{i + 1} / {keys.length}</span>
      </header>
      <Tilt><section key={c.key} className="card card-enter" style={{ flex: 1, minHeight: 0, borderRadius: 32, padding: 26, display: 'flex' }}><CardFrame html={c.q} css={c.css} fit /></section></Tilt>
      <p className="muted" style={{ margin: 0, textAlign: 'center', fontSize: 14 }}>Answer in your head, then mark it honestly</p>
      <div className="grid2">
        <button className="btn hatchg" style={{ minHeight: 68, color: 'var(--text)' }} onClick={() => mark(false)}>Didn't know</button>
        <button className="btn btn-primary" style={{ minHeight: 68 }} onClick={() => mark(true)}>Knew it</button>
      </div>
    </main>
  )
}
