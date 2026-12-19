import { useEffect, useState } from 'react'
import { filterCustom, listDecks, listTopics, missedSince, weakSpotKeys } from '../core/study'
import { db, type CardRow } from '../core/db'
import { startDrill } from '../drill'
import { go } from '../settings'
import { IX } from '../ui/Icons'

const chip = (on: boolean) => ({ background: on ? 'var(--primary)' : 'var(--soft)', color: on ? 'var(--on-primary)' : 'var(--text)', padding: '9px 14px', minHeight: 40 })

/** Build a session from any mix of decks, topics, flagged cards and recent misses. */
export default function Custom() {
  const [decks, setDecks] = useState<{ deck: string; cards: number }[]>([])
  const [topics, setTopics] = useState<{ topic: string; cards: number }[]>([])
  const [d, setD] = useState<string[]>([])
  const [t, setT] = useState<string[]>([])
  const [flagged, setFlagged] = useState(false)
  const [missed, setMissed] = useState(false)
  const [keys, setKeys] = useState<string[]>([])
  const [rows, setRows] = useState<CardRow[]>([])
  const [missedSet, setMissedSet] = useState<Set<string>>(new Set())
  const [weak, setWeak] = useState<string[]>([])
  useEffect(() => { weakSpotKeys().then(setWeak); listDecks().then(setDecks); listTopics().then(setTopics); db.cards.toArray().then(setRows); missedSince(7).then(setMissedSet) }, [])
  useEffect(() => { setKeys(filterCustom(rows, { decks: d, topics: t, flagged, missedDays: missed ? 7 : undefined }, missedSet)) }, [rows, missedSet, d, t, flagged, missed])
  const flip = (xs: string[], x: string) => (xs.includes(x) ? xs.filter((y) => y !== x) : [...xs, x])

  return (
    <main className="page" style={{ maxWidth: 640, paddingBottom: 120 }}>
      <header className="row" style={{ justifyContent: 'space-between' }}>
        <h1 style={{ margin: 0, fontSize: 30, fontWeight: 400 }}>Custom study</h1>
        <button className="pill btn-soft" aria-label="Close" onClick={() => go('/')}><IX /></button>
      </header>
      {weak.length > 0 && (
        <section className="card weak-card">
          <div><p className="lh-label" style={{ margin: 0 }}>Weak spots</p><p style={{ margin: '4px 0 0', fontSize: 15, lineHeight: 1.45 }}>{weak.length} {weak.length === 1 ? 'card' : 'cards'} you mixed up lately, grouped by topic so look-alikes sit side by side.</p></div>
          <button className="btn btn-primary" onClick={() => startDrill(weak, 'Weak spots', 10)}>Start 10 min</button>
        </section>
      )}
      <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h2 style={{ margin: 0, fontSize: 17, fontWeight: 500 }}>Show only</h2>
        <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
          <button className="pill" aria-pressed={flagged} style={chip(flagged)} onClick={() => setFlagged(!flagged)}>Flagged</button>
          <button className="pill" aria-pressed={missed} style={chip(missed)} onClick={() => setMissed(!missed)}>Missed in the last 7 days</button>
        </div>
      </section>
      {decks.length > 1 && (
        <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <h2 style={{ margin: 0, fontSize: 17, fontWeight: 500 }}>Decks</h2>
          <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
            {decks.map((x) => <button key={x.deck} className="pill" aria-pressed={d.includes(x.deck)} style={chip(d.includes(x.deck))} onClick={() => setD(flip(d, x.deck))}>{x.deck.split('::').pop()} · {x.cards}</button>)}
          </div>
        </section>
      )}
      <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h2 style={{ margin: 0, fontSize: 17, fontWeight: 500 }}>Topics</h2>
        <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
          {topics.slice(0, 30).map((x) => <button key={x.topic} className="pill" aria-pressed={t.includes(x.topic)} style={chip(t.includes(x.topic))} onClick={() => setT(flip(t, x.topic))}>{x.topic} · {x.cards}</button>)}
        </div>
      </section>
      <div style={{ position: 'fixed', left: 0, right: 0, bottom: 0, padding: '14px 18px max(18px, env(safe-area-inset-bottom))', display: 'flex', justifyContent: 'center' }}>
        <button className="btn btn-primary glass-dark" style={{ width: '100%', maxWidth: 604, minHeight: 60 }} disabled={!keys.length} onClick={() => startDrill(keys, 'Custom')}>
          {keys.length ? `Study ${keys.length} ${keys.length === 1 ? 'card' : 'cards'}` : 'No cards match'}
        </button>
      </div>
    </main>
  )
}
