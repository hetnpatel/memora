import { useEffect, useState } from 'react'
import { browseCounts } from '../core/browse'
import { listRootDecks, listTopics } from '../core/study'
import { topicColor } from '../ui/topic'
import { CountUp } from '../ui/motion'

/** Browse overview: what's in your collection at a glance, each item a one-tap search. */
export default function BrowseSide({ onPick, active }: { onPick: (q: string) => void; active: string }) {
  const [n, setN] = useState<Awaited<ReturnType<typeof browseCounts>>>()
  const [decks, setDecks] = useState<{ deck: string; cards: number }[]>([])
  const [topics, setTopics] = useState<{ topic: string; cards: number }[]>([])
  useEffect(() => { browseCounts().then(setN); listRootDecks().then(setDecks); listTopics().then((t) => setTopics(t.filter((x) => x.topic !== 'Untagged').slice(0, 14))) }, [])
  if (!n) return <aside className="browse-side" aria-busy="true" />
  const tiles: [string, string, number][] = [['is:new', 'New', n.fresh], ['is:due', 'Due now', n.due], ['flagged', 'Flagged', n.flagged], ['is:leech', 'Leeches', n.leech], ['suspended', 'Suspended', n.suspended]]
  const top = Math.max(1, ...decks.map((d) => d.cards))
  return (
    <aside className="browse-side" aria-label="Your collection">
      <section className="bs-tile bs-total">
        <span className="un-label">Your collection</span>
        <span className="bs-big"><CountUp from={0} to={n.total} /></span>
        <span className="muted" style={{ fontSize: 13 }}>cards across {decks.length} {decks.length === 1 ? 'deck' : 'decks'}</span>
      </section>
      <section className="bs-tile">
        <span className="un-label">Quick filters</span>
        <div className="bs-filters">
          {tiles.map(([q, label, v]) => (
            <button key={q} aria-pressed={active === q} onClick={() => onPick(active === q ? '' : q)}><span>{label}</span><b>{v.toLocaleString()}</b></button>
          ))}
        </div>
      </section>
      {decks.length > 0 && (
        <section className="bs-tile">
          <span className="un-label">Decks</span>
          <ul className="bs-decks">
            {decks.map((d, i) => (
              <li key={d.deck} style={{ '--i': i } as React.CSSProperties}>
                <button aria-pressed={active === `deck:${d.deck.toLowerCase()}`} onClick={() => onPick(`deck:${d.deck}`)}>
                  <span className="bs-row"><span className="bs-name">{d.deck}</span><span className="bs-n">{d.cards.toLocaleString()}</span></span>
                  <span className="bs-bar"><span style={{ width: `${Math.max(4, (d.cards / top) * 100)}%` }} /></span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {topics.length > 0 && (
        <section className="bs-tile">
          <span className="un-label">Topics</span>
          <div className="bs-topics">
            {topics.map((t) => <button key={t.topic} aria-pressed={active === `tag:${t.topic.toLowerCase()}`} onClick={() => onPick(`tag:${t.topic}`)}><i style={{ background: topicColor(t.topic) }} />{t.topic}<span>{t.cards}</span></button>)}
          </div>
        </section>
      )}
    </aside>
  )
}
