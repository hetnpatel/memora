import { useEffect, useState } from 'react'
import { searchCards, setSuspended, toggleFlag, updateNote, type Hit } from '../core/browse'
import { db } from '../core/db'
import { go } from '../settings'
import { IX } from '../ui/Icons'

const STATUS: Record<Hit['status'], string> = { new: 'New', review: 'Learning', suspended: 'Suspended' }

/** Find any card by text or tag; suspend, flag or edit it. */
export default function Browse() {
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<Hit[]>()
  const [edit, setEdit] = useState<{ nid: number; names: string[]; fields: string[] }>()

  const run = (text = q) => searchCards(text).then(setHits)
  useEffect(() => { const t = setTimeout(() => (q.trim() ? run() : setHits(undefined)), 250); return () => clearTimeout(t) }, [q]) // eslint-disable-line react-hooks/exhaustive-deps

  async function openEdit(nid: number) {
    const note = await db.notes.get(nid)
    const model = note && (await db.models.get(note.mid))
    if (note) setEdit({ nid, names: model?.flds ?? note.fields.map((_, i) => `Field ${i + 1}`), fields: [...note.fields] })
  }

  return (
    <main className="page" style={{ maxWidth: 720 }}>
      <header className="row" style={{ justifyContent: 'space-between' }}>
        <h1 style={{ margin: 0, fontSize: 30, fontWeight: 400 }}>Browse</h1>
        <button className="pill btn-soft" aria-label="Close" onClick={() => go('/')}><IX /></button>
      </header>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <span className="muted" style={{ fontSize: 13 }}>Search card text, or type tag:Renal or suspended</span>
        <input type="search" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="loop of Henle"
          style={{ padding: '14px 16px', borderRadius: 18, border: '1px solid var(--line)', background: 'var(--card)', fontSize: 17 }} />
      </label>
      {hits && hits.length === 0 && <p className="muted">No cards match.</p>}
      <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
        {hits?.map((h) => (
          <li key={h.key} className="card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
              <span style={{ fontWeight: 500 }}>{h.front || '(image card)'}</span>
              {h.flagged && <span aria-label="Flagged" style={{ color: 'var(--accent)' }}>●</span>}
            </div>
            <div className="row muted" style={{ fontSize: 13, justifyContent: 'space-between', flexWrap: 'wrap' }}>
              <span>{h.deck.split('::').pop()} · {STATUS[h.status]}</span>
              <span className="row" style={{ gap: 6 }}>
                <button className="pill" style={{ background: 'var(--soft)', padding: '8px 12px', minHeight: 36 }} onClick={async () => { await toggleFlag(h.key); run() }}>{h.flagged ? 'Unflag' : 'Flag'}</button>
                <button className="pill" style={{ background: 'var(--soft)', padding: '8px 12px', minHeight: 36 }} onClick={async () => { await setSuspended(h.key, h.status !== 'suspended'); run() }}>{h.status === 'suspended' ? 'Unsuspend' : 'Suspend'}</button>
                <button className="pill" style={{ background: 'var(--soft)', padding: '8px 12px', minHeight: 36 }} onClick={() => openEdit(h.nid)}>Edit</button>
              </span>
            </div>
          </li>
        ))}
      </ul>
      {edit && (
        <div className="more-scrim" style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }} onClick={(e) => e.target === e.currentTarget && setEdit(undefined)}>
          <section role="dialog" aria-label="Edit note" className="card" style={{ width: '100%', maxWidth: 640, borderRadius: '28px 28px 0 0', padding: 22, display: 'flex', flexDirection: 'column', gap: 12, maxHeight: '85vh', overflow: 'auto' }}>
            <h2 style={{ margin: 0, fontSize: 20, fontWeight: 500 }}>Edit note</h2>
            {edit.names.map((name, i) => (
              <label key={name + i} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span className="muted" style={{ fontSize: 13 }}>{name}</span>
                <textarea rows={2} value={edit.fields[i] ?? ''} onChange={(e) => { const f = [...edit.fields]; f[i] = e.target.value; setEdit({ ...edit, fields: f }) }}
                  style={{ padding: 12, borderRadius: 14, border: '1px solid var(--line)', background: 'var(--soft)', fontSize: 15, resize: 'vertical' }} />
              </label>
            ))}
            <p className="muted" style={{ margin: 0, fontSize: 13 }}>Edits stay on this device. Re-importing the deck from Anki replaces them.</p>
            <div className="row">
              <button className="btn btn-soft" style={{ flex: 1, background: 'var(--soft)' }} onClick={() => setEdit(undefined)}>Cancel</button>
              <button className="btn btn-primary" style={{ flex: 1 }} onClick={async () => { await updateNote(edit.nid, edit.fields); setEdit(undefined); run() }}>Save</button>
            </div>
          </section>
        </div>
      )}
    </main>
  )
}
