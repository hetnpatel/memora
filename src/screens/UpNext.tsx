import type React from 'react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { db, type CardRow, type Why } from '../core/db'
import { BookOpen, Shuffle, FastForward } from 'lucide-react'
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
export type Ask = { id: number; pick: (w: Why) => void; skip: () => void }
const WHYS: [Why, string, string, typeof BookOpen][] = [
  ['unknown', 'New to me', "Hadn't really learned it yet", BookOpen],
  ['mixed', 'Confused it', 'Mixed it up with something similar', Shuffle],
  ['careless', 'Rushed it', 'Knew it, answered too fast', FastForward],
]

export default function UpNext({ queue, remainingMs, progress, focus, block, focusMin, ask }: { queue?: CardRow[]; remainingMs: number; progress: number; focus: boolean; block: number; focusMin: number; ask?: Ask }) {
  // Keep the last question on the back face while the rail flips home, so it doesn't blank mid-turn
  const [shown, setShown] = useState<Ask>()
  useEffect(() => { if (ask) setShown(ask) }, [ask])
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
      // measure against the box the rail is actually positioned in, so its top meets the card's top
      const op = (el.offsetParent as HTMLElement | null) ?? main
      const pad = parseFloat(getComputedStyle(main).paddingBottom) || 0
      const opTop = op.getBoundingClientRect().top - op.scrollTop
      const top = card.getBoundingClientRect().top - opTop
      const bottom = main.getBoundingClientRect().top + main.clientHeight - pad - opTop
      setBox({ top, height: Math.max(240, bottom - top) })
    }
    place()
    const ro = new ResizeObserver(place); ro.observe(main)
    const card = main.querySelector('section.card'); if (card) ro.observe(card)
    // the card slides and flips in; measure again once its motion settles
    const settle = (e: Event) => { if (e.target instanceof Element && !e.target.closest('.up-next')) place() }
    main.addEventListener('animationend', settle); main.addEventListener('transitionend', settle)
    const ts = [250, 700, 1300].map((ms) => setTimeout(place, ms))
    return () => { ro.disconnect(); main.removeEventListener('animationend', settle); main.removeEventListener('transitionend', settle); ts.forEach(clearTimeout) }
  }, [queue?.[0]?.key, ask?.id])

  const mins = Math.max(0, Math.ceil(remainingMs / 60_000))
  const total = queue?.length ?? 0
  return (
    <aside ref={ref} className={'up-next' + (ask ? ' asking' : '')} style={box} aria-label={ask ? 'What happened with this card?' : 'Up next'}>
      <div className="un-inner">
        <div className="un-face un-front" aria-hidden={ask ? true : undefined} inert={ask ? true : undefined}>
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
        </div>
        <div className="un-face un-back" aria-hidden={ask ? undefined : true} inert={ask ? undefined : true}>
          <section className="un-tile un-ask" role="group" aria-label="What happened?">
            <span className="un-label">Missed this one</span>
            <h3 className="un-q">What happened?</h3>
            <p className="un-hint">Tagging misses sharpens your weak-spot blocks.</p>
            <div className="un-opts">
              {WHYS.map(([w, label, hint, Icon], i) => (
                <button key={w} style={{ '--i': i } as React.CSSProperties} onClick={() => shown?.pick(w)}>
                  <span className="un-ico"><Icon size={18} strokeWidth={1.9} aria-hidden="true" /></span>
                  <span className="un-opt-t"><b>{label}</b><span>{hint}</span></span>
                </button>
              ))}
            </div>
            <button className="un-skip" onClick={() => shown?.skip()}>Skip</button>
            <span className="un-drain" key={shown?.id} aria-hidden="true" />
          </section>
        </div>
      </div>
    </aside>
  )
}
