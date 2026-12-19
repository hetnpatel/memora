import { useEffect, useState } from 'react'
import { db, type CardRow } from '../core/db'
import { searchCards, setSuspended, updateNote, type Hit } from '../core/browse'
import { stripHtml } from '../core/render'
import type { CardView } from '../core/cardview'

const Sheet = ({ label, onClose, children }: { label: string; onClose: () => void; children: React.ReactNode }) => {
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); addEventListener('keydown', k); return () => removeEventListener('keydown', k) }, [onClose])
  return (
    <div className="more-scrim" style={{ zIndex: 40, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-label={label} className="card sheet">{children}</div>
    </div>
  )
}

/** A card you keep missing: rewrite it, set it aside, or keep going. */
export function LeechSheet({ row, onClose }: { row: CardRow; onClose: () => void }) {
  const [fields, setFields] = useState<string[]>()
  const [editing, setEditing] = useState(false)
  useEffect(() => { db.notes.get(row.nid).then((n) => setFields(n?.fields ?? [])) }, [row.nid])
  const save = async () => { if (fields) await updateNote(row.nid, fields); onClose() }
  return (
    <Sheet label="This card keeps slipping" onClose={onClose}>
      <h2 style={{ margin: 0, fontSize: 22, fontWeight: 500 }}>This card keeps slipping</h2>
      <p className="muted" style={{ margin: 0 }}>Missed {row.lapses} times. Cards like this usually stick once they're shorter, split in two, or given a memory hook.</p>
      {editing && fields ? (
        <>
          {fields.slice(0, 2).map((f, i) => (
            <label key={i} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}><span className="muted" style={{ fontSize: 13 }}>{i ? 'Back' : 'Front'}</span>
              <textarea rows={3} value={stripHtml(f)} onChange={(e) => setFields(fields.map((x, j) => (j === i ? e.target.value : x)))} style={{ padding: 12, borderRadius: 14, border: '1px solid var(--line)', background: 'var(--soft)' }} />
            </label>
          ))}
          <div className="row"><button className="btn btn-soft" style={{ flex: 1, background: 'var(--soft)' }} onClick={() => setEditing(false)}>Cancel</button><button className="btn btn-primary" style={{ flex: 1 }} onClick={save}>Save rewrite</button></div>
        </>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <button className="btn btn-primary" onClick={() => setEditing(true)} disabled={!fields}>Rewrite it</button>
          <button className="btn btn-soft" style={{ background: 'var(--soft)' }} onClick={async () => { await setSuspended(row.key, true); onClose() }}>Set it aside (suspend)</button>
          <button className="btn btn-soft" style={{ background: 'transparent' }} onClick={onClose}>Keep going</button>
        </div>
      )}
    </Sheet>
  )
}

const STOP = new Set('which what where when there their about these those would could should other after before while with from into than then that this have most more less also only very such each your they them were been being under between because during through within without against among'.split(' '))

/** Key words from the card you're on, used to find cards on the same idea. */
export function keywords(text: string, n = 4): string[] {
  const words = stripHtml(text).toLowerCase().match(/[a-z][a-z0-9-]{4,}/g) ?? []
  return [...new Set(words.filter((w) => !STOP.has(w)))].sort((a, b) => b.length - a.length).slice(0, n)
}

/** Search from inside a card: starts with cards that share its key words. */
export function RelatedSheet({ card, onClose }: { card: CardView; onClose: () => void }) {
  const words = keywords(card.q + ' ' + card.a)
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<Hit[]>()
  useEffect(() => {
    let live = true
    const nid = Number(card.key.split(':')[0])
    const run = async () => {
      if (q.trim()) return (await searchCards(q, 30)).filter((h) => h.nid !== nid)
      const score = new Map<number, { h: Hit; n: number }>()
      for (const w of words) for (const h of await searchCards(w, 40)) if (h.nid !== nid) { const s = score.get(h.nid); score.set(h.nid, { h, n: (s?.n ?? 0) + 1 }) }
      return [...score.values()].sort((a, b) => b.n - a.n).slice(0, 12).map((x) => x.h)
    }
    run().then((r) => live && setHits(r))
    return () => { live = false }
  }, [q, card.key]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Sheet label="Related cards" onClose={onClose}>
      <h2 style={{ margin: 0, fontSize: 22, fontWeight: 500 }}>Related cards</h2>
      <input autoFocus placeholder={words.length ? `Matching ${words.join(', ')}` : 'Search your cards'} value={q} onChange={(e) => setQ(e.target.value)} style={{ padding: 12, borderRadius: 14, border: '1px solid var(--line)', background: 'var(--soft)', fontSize: 16 }} />
      {!hits ? <p className="muted" style={{ margin: 0 }}>Looking…</p> : hits.length === 0 ? <p className="muted" style={{ margin: 0 }}>No related cards found.</p> : (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
          {hits.map((h) => <li key={h.key} style={{ padding: '12px 14px', borderRadius: 16, background: 'var(--soft)' }}><span style={{ display: 'block' }}>{h.front}</span><span className="muted" style={{ fontSize: 12 }}>{h.deck}</span></li>)}
        </ul>
      )}
      <button className="btn btn-soft" style={{ background: 'transparent' }} onClick={onClose}>Back to studying</button>
    </Sheet>
  )
}
