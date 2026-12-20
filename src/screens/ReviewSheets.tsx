import { useEffect, useRef, useState } from 'react'
import { db, type CardRow } from '../core/db'
import { searchCards, setSuspended, updateNote, type Hit } from '../core/browse'
import { stripHtml } from '../core/render'
import type { CardView } from '../core/cardview'

const Sheet = ({ label, onClose, children }: { label: string; onClose: () => void; children: React.ReactNode }) => {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null
    if (!box.current?.contains(document.activeElement)) box.current?.querySelector<HTMLElement>('input, textarea, button')?.focus()
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); onClose(); return }
      if (e.key !== 'Tab' || !box.current) return
      const f = [...box.current.querySelectorAll<HTMLElement>('button:not([disabled]), input, textarea')]
      if (!f.length) return
      const first = f[0], last = f[f.length - 1]
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
    }
    addEventListener('keydown', k)
    return () => { removeEventListener('keydown', k); back?.focus?.() }
  }, [onClose])
  return (
    <div className="more-scrim" style={{ zIndex: 40, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={box} role="dialog" aria-modal="true" aria-label={label} className="card sheet">{children}</div>
    </div>
  )
}

/** A card you keep missing: rewrite it, set it aside, or keep going. */
export function LeechSheet({ row, onClose, onChanged }: { row: CardRow; onClose: () => void; onChanged: (key: string, gone: boolean) => void }) {
  const [fields, setFields] = useState<string[]>()
  const [orig, setOrig] = useState<string[]>([])
  const [editing, setEditing] = useState(false)
  useEffect(() => { db.notes.get(row.nid).then((n) => { setFields(n?.fields ?? []); setOrig(n?.fields ?? []) }) }, [row.nid])
  // Only fields you changed are written back, so images and formatting elsewhere stay intact.
  const save = async () => { if (fields && fields.some((f, i) => f !== orig[i])) { await updateNote(row.nid, fields); onChanged(row.key, false) } onClose() }
  return (
    <Sheet label="This card keeps slipping" onClose={onClose}>
      <h2 style={{ margin: 0, fontSize: 22, fontWeight: 500 }}>This card keeps slipping</h2>
      <p className="muted" style={{ margin: 0 }}>Missed {row.lapses} times. Cards like this usually stick once they're shorter, split in two, or given a memory hook.</p>
      {editing && fields ? (
        <>
          {fields.slice(0, 2).map((f, i) => (
            <label key={i} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}><span className="muted" style={{ fontSize: 13 }}>{i ? 'Back' : 'Front'}</span>
              <textarea rows={3} value={f} onChange={(e) => setFields(fields.map((x, j) => (j === i ? e.target.value : x)))} style={{ padding: 12, borderRadius: 14, border: '1px solid var(--line)', background: 'var(--soft)' }} />
              {/<img|<[a-z]/i.test(orig[i] ?? '') && <span className="muted" style={{ fontSize: 12 }}>This field has formatting or images. Edit around the tags to keep them.</span>}
            </label>
          ))}
          <div className="row"><button className="btn btn-soft" style={{ flex: 1, background: 'var(--soft)' }} onClick={() => setEditing(false)}>Cancel</button><button className="btn btn-primary" style={{ flex: 1 }} onClick={save}>Save rewrite</button></div>
        </>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <button className="btn btn-primary" onClick={() => setEditing(true)} disabled={!fields}>Rewrite it</button>
          <button className="btn btn-soft" style={{ background: 'var(--soft)' }} onClick={async () => { await setSuspended(row.key, true); onChanged(row.key, true); onClose() }}>Set it aside (suspend)</button>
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

/** Plain fields (text and line breaks only) are edited as plain text; anything richer is shown as-is so formatting is never lost. */
const isPlain = (h: string) => !/<(?!br\s*\/?>)[a-z!/]/i.test(h)
const toText = (h: string) => isPlain(h) ? h.replace(/<br\s*\/?>/gi, '\n').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>') : h
const toHtml = (t: string, wasPlain: boolean) => wasPlain ? t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>') : t

/** Fix a typo or add a memory hook mid-session. Saves to the note, so every card from it updates. */
export function EditSheet({ row, onClose, onSaved }: { row: CardRow; onClose: () => void; onSaved: (o: { nid: number; key: string; myNote?: string }) => void }) {
  const [names, setNames] = useState<string[]>([])
  const [orig, setOrig] = useState<string[]>()
  const [plain, setPlain] = useState<boolean[]>([])
  const [vals, setVals] = useState<string[]>([])
  const [note, setNote] = useState(row.myNote ?? '')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    Promise.all([db.notes.get(row.nid), db.models.get(row.mid)]).then(([n, m]) => {
      const f = n?.fields ?? []
      setOrig(f); setPlain(f.map(isPlain)); setVals(f.map(toText))
      setNames(m?.flds?.length ? m.flds : f.map((_, i) => `Field ${i + 1}`))
    })
  }, [row.nid, row.mid])
  const io = row.mid === 'memora-io'
  const fields = orig ? vals.map((v, i) => toHtml(v, plain[i])) : []
  const changed = !!orig && fields.some((f, i) => f !== orig[i])
  const noteChanged = note.trim() !== (row.myNote ?? '')
  const save = async () => {
    if (busy) return
    setBusy(true)
    if (changed) await updateNote(row.nid, fields)
    const myNote = note.trim() ? note.trim().slice(0, 2000) : undefined
    if (noteChanged) await db.cards.update(row.key, { myNote })
    onSaved({ nid: row.nid, key: row.key, myNote }); onClose()
  }
  return (
    <Sheet label="Edit this card" onClose={onClose}>
      <div className="sheet-grip" aria-hidden="true" />
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
        <h2 style={{ margin: 0, fontSize: 22, fontWeight: 500 }}>Edit this card</h2>
        <span className="muted" style={{ fontSize: 13 }}>{row.deck.split('::').pop()}</span>
      </div>
      <div className="edit-fields" onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); save() } }}>
        {!orig ? <p className="muted" style={{ margin: 0 }}>Loading…</p> : io ? <p className="muted" style={{ margin: 0, fontSize: 14 }}>Image occlusion card: the boxes are edited from Import → Image occlusion. You can still add a note.</p> : names.map((n, i) => (
          <label key={i} className="inbox-field">
            <span>{n}{!plain[i] && <em> formatted text, edit carefully</em>}</span>
            <textarea rows={i === 0 ? 3 : 2} value={vals[i] ?? ''} spellCheck onChange={(e) => { const v = [...vals]; v[i] = e.target.value; setVals(v) }} />
          </label>
        ))}
        <label className="inbox-field">
          <span>Your note or mnemonic <em>shown under the answer</em></span>
          <textarea rows={2} value={note} maxLength={2000} placeholder="e.g. Loops act on the Loop of Henle" onChange={(e) => setNote(e.target.value)} />
        </label>
      </div>
      <div className="row" style={{ gap: 8, justifyContent: 'flex-end' }}>
        <button className="btn btn-soft" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={busy || (!changed && !noteChanged)} onClick={save}>Save</button>
      </div>
      <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>Saved on this device and applied to every card from this note. Re-importing the deck from Anki replaces text edits; your notes are kept.</p>
    </Sheet>
  )
}
