import { useEffect, useRef, useState } from 'react'
import { smartSearch, setSuspended, toggleFlag, updateNote, type Hit, type Suggestion, recentCards, bulkUpdate } from '../core/browse'
import { cardHistory } from '../core/study'
import type { RevRow } from '../core/db'

const RATING = ['', 'Again', 'Hard', 'Good', 'Easy']
import { db } from '../core/db'
import { go } from '../settings'
import { IX } from '../ui/Icons'
import { EmptyArt } from '../ui/motion'
import FlagInbox from './FlagInbox'
import BrowseSide from './BrowseSide'

const STATUS: Record<Hit['status'], string> = { new: 'New', review: 'Learning', suspended: 'Suspended' }

/** Find any card by text or tag; suspend, flag or edit it. */
export default function Browse() {
  const fromHash = () => new URLSearchParams(location.hash.split('?')[1] ?? '').get('q') ?? ''
  const [q, setQ] = useState(fromHash)
  useEffect(() => { const on = () => { const v = fromHash(); if (v) setQ(v) }; addEventListener('hashchange', on); return () => removeEventListener('hashchange', on) }, [])
  const [hits, setHits] = useState<Hit[]>()
  const [hist, setHist] = useState<{ key: string; rows: RevRow[] }>()
  const [edit, setEdit] = useState<{ nid: number; names: string[]; fields: string[] }>()
  const [tab, setTab] = useState<'search' | 'flagged'>(() => (location.hash.includes('flagged') ? 'flagged' : 'search'))
  const [flagN, setFlagN] = useState<number>()
  useEffect(() => { db.cards.filter((c) => !!c.flagged).count().then(setFlagN) }, [tab])

  const [fixed, setFixed] = useState<string>()
  const [sugg, setSugg] = useState<Suggestion[]>([])
  const seqRef = useRef(0)
  const run = (text = q) => { const n = ++seqRef.current; return smartSearch(text).then((r) => { if (n !== seqRef.current) return; setHits(r.hits); setFixed(r.corrected); setSugg(r.suggestions) }) }
  // Select mode: pick several cards, then flag, suspend or move them in one go
  const [sel, setSel] = useState<Set<string>>()
  const [moving, setMoving] = useState(false)
  const [dest, setDest] = useState('')
  const [deckNames, setDeckNames] = useState<string[]>([])
  const [toast, setToast] = useState('')
  useEffect(() => { if (moving) db.cards.orderBy('deck').uniqueKeys().then((k) => setDeckNames(k as string[])) }, [moving])
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 2600); return () => clearTimeout(t) }, [toast])
  const refresh = () => (q.trim() ? run() : recentCards().then(setHits))
  const pick = (key: string) => setSel((s0) => { const n = new Set(s0); if (n.has(key)) n.delete(key); else n.add(key); return n })
  const apply = async (o: Parameters<typeof bulkUpdate>[1], verb: string) => {
    if (!sel?.size) return
    try { const n = await bulkUpdate([...sel], o); setToast(`${verb} ${n} ${n === 1 ? 'card' : 'cards'}`); setMoving(false); setDest(''); setSel(new Set()); refresh() }
    catch (e) { setToast(e instanceof Error ? e.message : 'Could not update those cards') }
  }
  // before you type, show the newest cards so the page is never empty
  useEffect(() => { const t = setTimeout(() => (q.trim() ? run() : recentCards().then(setHits)), q.trim() ? 250 : 0); return () => clearTimeout(t) }, [q]) // eslint-disable-line react-hooks/exhaustive-deps

  async function openEdit(nid: number) {
    const note = await db.notes.get(nid)
    const model = note && (await db.models.get(note.mid))
    if (note) setEdit({ nid, names: model?.flds ?? note.fields.map((_, i) => `Field ${i + 1}`), fields: [...note.fields] })
  }

  return (
    <main className="page browse-page">
      <header className="row" style={{ justifyContent: 'space-between' }}>
        <h1 style={{ margin: 0, fontSize: 30, fontWeight: 400 }}>Browse</h1>
        <button className="pill btn-soft nav-close" aria-label="Close" onClick={() => go('/')}><IX /></button>
      </header>
      <div className="seg" role="tablist" aria-label="Browse">
        <button role="tab" aria-selected={tab === 'search'} onClick={() => setTab('search')}>Search</button>
        <button role="tab" aria-selected={tab === 'flagged'} onClick={() => setTab('flagged')}>Flagged{flagN ? <span className="seg-n">{flagN}</span> : null}</button>
      </div>
      <div className="browse-grid">
      <div className="browse-main">
      {tab === 'flagged' ? <FlagInbox onCount={setFlagN} /> : <>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <span className="muted" style={{ fontSize: 13 }}>Search card text, or try tag:Renal, deck:AnKing, is:new, is:due, is:leech</span>
        <input type="search" autoFocus={tab === 'search'} value={q} onChange={(e) => setQ(e.target.value)} placeholder="loop of Henle"
          style={{ padding: '14px 16px', borderRadius: 18, border: '1px solid var(--line)', background: 'var(--card)', fontSize: 17 }} />
      </label>
      {hits && hits.length > 0 && (
        <div className="row" style={{ justifyContent: 'space-between', margin: '6px 0 -4px' }}>
          <p className="un-label" style={{ margin: 0 }}>{q.trim() ? `${hits.length}${hits.length >= 50 ? '+' : ''} ${hits.length === 1 ? 'card' : 'cards'}` : 'Recently added'}</p>
          <button className="lh-link" onClick={() => { setSel(sel ? undefined : new Set()); setMoving(false) }}>{sel ? 'Done' : 'Select'}</button>
        </div>
      )}
      {q.trim() !== '' && fixed && hits && hits.length > 0 && <p className="did-you-mean">No exact matches for <b>“{q.trim()}”</b>. Showing <b>{fixed}</b>.</p>}
      {q.trim() !== '' && hits && hits.length === 0 && (
        <div className="search-empty">
          <EmptyArt kind="search" />
          <p style={{ margin: 0, fontWeight: 500 }}>Nothing matches “{q.trim()}”</p>
          {sugg.length > 0 ? <>
            <p className="muted" style={{ margin: 0, fontSize: 14 }}>Closest in your collection:</p>
            <div className="sugg-row">{sugg.map((x) => <button key={x.kind + x.label} className="sugg" onClick={() => setQ(x.query)}><span>{x.kind === 'topic' ? 'Topic' : x.kind === 'tag' ? 'Tag' : 'Deck'}</span>{x.label}</button>)}</div>
          </> : <p className="muted" style={{ margin: 0, fontSize: 14, textAlign: 'center' }}>Try fewer or shorter words, or search a tag with <b>tag:renal</b> or a deck with <b>deck:step</b>.</p>}
        </div>
      )}
      {/* keyed by the search, so a new search or filter replays the entrance */}
      <ul key={q.trim() || 'recent'} className="hits" style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
        {hits?.map((h, idx) => (
          <li key={h.key} className={`card hit${sel?.has(h.key) ? ' picked' : ''}`} style={{ '--i': Math.min(idx, 10), padding: 16, display: 'flex', flexDirection: 'column', gap: 10 } as React.CSSProperties} onClick={sel ? () => pick(h.key) : undefined}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
              {sel && <input type="checkbox" className="hit-check" aria-label={`Select ${h.front || 'image card'}`} checked={sel.has(h.key)} onChange={() => pick(h.key)} onClick={(e) => e.stopPropagation()} />}
              <span style={{ fontWeight: 500, flex: 1 }}>{h.front || '(image card)'}</span>
              {h.flagged && <span aria-label="Flagged" style={{ color: 'var(--accent)' }}>●</span>}
            </div>
            <div className="row muted" style={{ fontSize: 13, justifyContent: 'space-between', flexWrap: 'wrap' }}>
              <span>{h.deck.split('::').pop()} · {STATUS[h.status]}</span>
              {!sel && <span className="row" style={{ gap: 6 }}>
                <button className="pill" style={{ background: 'var(--soft)', padding: '8px 12px', minHeight: 36 }} onClick={async () => { await toggleFlag(h.key); refresh() }}>{h.flagged ? 'Unflag' : 'Flag'}</button>
                <button className="pill" style={{ background: 'var(--soft)', padding: '8px 12px', minHeight: 36 }} onClick={async () => { await setSuspended(h.key, h.status !== 'suspended'); refresh() }}>{h.status === 'suspended' ? 'Unsuspend' : 'Suspend'}</button>
                <button className="pill" style={{ background: 'var(--soft)', padding: '8px 12px', minHeight: 36 }} onClick={() => openEdit(h.nid)}>Edit</button>
                <button className="pill" aria-expanded={hist?.key === h.key} style={{ background: 'var(--soft)', padding: '8px 12px', minHeight: 36 }} onClick={async () => setHist(hist?.key === h.key ? undefined : { key: h.key, rows: await cardHistory(h.key) })}>History</button>
              </span>}
            </div>
            {hist?.key === h.key && (hist.rows.length ? (
              <ol style={{ margin: 0, padding: 0, listStyle: 'none', fontSize: 13, display: 'flex', flexDirection: 'column', gap: 4 }}>
                {hist.rows.slice(0, 20).map((r) => <li key={r.id} className="row" style={{ justifyContent: 'space-between' }}><span>{new Date(r.ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</span><span style={{ color: r.rating === 1 ? 'var(--on-soft)' : 'var(--text)' }}>{RATING[r.rating]}</span><span className="muted">{Math.round(r.ms / 1000)} s</span></li>)}
              </ol>
            ) : <p className="muted" style={{ margin: 0, fontSize: 13 }}>Not reviewed yet.</p>)}
          </li>
        ))}
      </ul>
      </>}
      </div>
      <BrowseSide active={q.trim().toLowerCase()} onPick={(v) => { setTab('search'); setQ(v) }} />
      </div>
      {sel && (
        <div className="bulk-bar" role="toolbar" aria-label="Selected cards">
          <span className="bulk-n">{sel.size} selected</span>
          <button onClick={() => setSel(new Set(hits?.map((h) => h.key)))}>Select all</button>
          {moving ? (
            <form className="bulk-move" onSubmit={(e) => { e.preventDefault(); apply({ deck: dest }, 'Moved') }}>
              <input autoFocus list="bulk-decks" value={dest} maxLength={200} placeholder="Deck, e.g. Step 1::Renal" aria-label="Move to deck" onChange={(e) => setDest(e.target.value)} />
              <datalist id="bulk-decks">{deckNames.map((d) => <option key={d} value={d} />)}</datalist>
              <button type="submit" className="primary" disabled={!sel.size || !dest.trim()}>Move</button>
              <button type="button" onClick={() => setMoving(false)}>Cancel</button>
            </form>
          ) : <>
            <button disabled={!sel.size} onClick={() => apply({ flag: true }, 'Flagged')}>Flag</button>
            <button disabled={!sel.size} onClick={() => apply({ flag: false }, 'Unflagged')}>Unflag</button>
            <button disabled={!sel.size} onClick={() => apply({ suspend: true }, 'Suspended')}>Suspend</button>
            <button disabled={!sel.size} onClick={() => apply({ suspend: false }, 'Unsuspended')}>Unsuspend</button>
            <button disabled={!sel.size} className="primary" onClick={() => setMoving(true)}>Move…</button>
          </>}
        </div>
      )}
      {toast && <p className="bulk-toast" role="status">{toast}</p>}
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
