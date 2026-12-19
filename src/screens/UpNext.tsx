import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { db, type CardRow } from '../core/db'
import { topicOf } from '../core/insights'
import { stripHtml } from '../core/render'

type Item = { key: string; topic: string; text: string; missed: boolean }

/** A short, answer-free preview of a card's front: cloze answers become […], math keeps its letters, sounds are dropped. */
export function previewText(front: string): string {
  const t = stripHtml(
    front
      .replace(/\{\{c\d+::[\s\S]*?(?:::([\s\S]*?))?\}\}/g, (_, hint) => (hint ? `[${hint}]` : '[…]'))
      .replace(/\[sound:[^\]]*\]/g, '')
      .replace(/\\\(|\\\)|\\\[|\\\]|\$\$|\[\/?\$\$?\]/g, ''),
  ).replace(/\s+/g, ' ').trim()
  return t.length > 110 ? t.slice(0, 108).trimEnd() + '…' : t
}

/**
 * Laptop study rail: the next few cards (topic and the first words of the question, never the answer)
 * and when the break comes. Sits beside the card, from its top edge to the bottom of the grade buttons.
 */
export default function UpNext({ queue, remainingMs, progress, focus, block, focusMin }: { queue?: CardRow[]; remainingMs: number; progress: number; focus: boolean; block: number; focusMin: number }) {
  const [items, setItems] = useState<Item[]>([])
  const next = (queue ?? []).slice(1, 4)
  const sig = next.map((c) => c.key).join('|')
  useEffect(() => {
    let live = true
    Promise.all(next.map(async (c) => {
      const note = await db.notes.get(c.nid)
      return { key: c.key, topic: topicOf(c.tags) === 'Untagged' ? c.deck.split('::').pop()! : topicOf(c.tags), text: previewText(note?.fields[0] ?? ''), missed: c.lapses > 0 }
    })).then((r) => { if (live) setItems(r) })
    return () => { live = false }
  }, [sig]) // eslint-disable-line react-hooks/exhaustive-deps

  // line the rail up with the card's top edge and the bottom of the study area
  const ref = useRef<HTMLElement>(null)
  const [box, setBox] = useState<{ top: number; height: number }>()
  useLayoutEffect(() => {
    const el = ref.current, main = el?.parentElement
    if (!el || !main) return
    const place = () => {
      const card = main.querySelector<HTMLElement>('section.card')
      if (!card) return
      const pad = parseFloat(getComputedStyle(main).paddingBottom) || 0
      const top = card.getBoundingClientRect().top - main.getBoundingClientRect().top + main.scrollTop
      setBox({ top, height: Math.max(240, main.clientHeight - pad - top) })
    }
    place()
    const ro = new ResizeObserver(place); ro.observe(main)
    const card = main.querySelector('section.card'); if (card) ro.observe(card)
    return () => ro.disconnect()
  }, [queue?.[0]?.key])

  const mins = Math.max(0, Math.ceil(remainingMs / 60_000))
  const total = queue?.length ?? 0
  return (
    <aside ref={ref} className="up-next" style={box} aria-label="Up next">
      <section className="un-tile un-list">
        <header className="un-head"><span className="un-label">Up next</span>{total > 1 && <span className="un-count">{total - 1} after this</span>}</header>
        {items.length ? (
          <ol>
            {items.map((it, i) => (
              <li key={it.key} style={{ opacity: 1 - i * 0.18 }}>
                <span className="un-topic">{it.topic}{it.missed && <span className="un-again"> · missed before</span>}</span>
                <span className="un-text">{it.text || 'Image card'}</span>
              </li>
            ))}
          </ol>
        ) : <p className="un-empty">This is the last card in your queue.</p>}
      </section>
      <section className="un-tile un-break">
        <span className="un-label">{focus ? 'Break in' : 'Break'}</span>
        <span className="un-time">{focus ? (mins <= 1 ? 'under a minute' : `${mins} min`) : 'after this card'}</span>
        <span className="un-track" aria-hidden="true"><span style={{ width: `${Math.round(Math.min(1, Math.max(0, progress)) * 100)}%` }} /></span>
        <span className="un-sub">Block {block} · {focusMin} min focus</span>
      </section>
    </aside>
  )
}
