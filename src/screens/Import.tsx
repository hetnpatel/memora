import { useEffect, useState } from 'react'
import { clearImport, importState, onImport, startImport, type ImportState } from '../core/importer'
import { go } from '../settings'
import { IX } from '../ui/Icons'

export default function Import({ share }: { share?: string | null }) {
  const [st, setSt] = useState<ImportState | undefined>(importState)
  useEffect(() => onImport(setSt), [])
  const [err, setErr] = useState<string>()
  const busy = !!st && !st.done && !st.error

  async function sample() {
    try {
      const { base64 } = await (await fetch('sample.json')).json()
      onFile(new File([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], 'sample.apkg'), 'Sample deck')
    } catch { setErr('Couldn’t load the sample deck.') }
  }

  function onFile(f?: File, name?: string) {
    if (!f) return
    setErr(undefined); clearImport()
    if (!startImport(f, name)) setErr('Another deck is still importing. It will finish in the background.')
  }
  const [offer, setOffer] = useState(!!share)
  useEffect(() => setOffer(!!share), [share])
  const p = st?.p
  const msg = st?.error ? undefined : st?.done
    ? `Imported ${st.done.cards.toLocaleString()} cards${st.done.revs ? ` and ${st.done.revs.toLocaleString()} past reviews` : ''}.${st.done.fsrs ? ' Using your Anki FSRS settings.' : ''}`
    : st?.written ? `${st.written.toLocaleString()} of ${st.total!.toLocaleString()} cards ready${st.p > 0.98 ? ', saving pictures…' : '…'}`
    : st ? `Reading… ${Math.round(st.p * 100)}%` : undefined

  return (
    <main className="page" style={{ maxWidth: 640 }}>
      <header className="row" style={{ justifyContent: 'space-between' }}>
        <h1 style={{ margin: 0, fontSize: 30, fontWeight: 400 }}>Import deck</h1>
        <button className="pill btn-soft" aria-label="Close" onClick={() => go('/')}><IX /></button>
      </header>
      {offer && share && !busy && (
        <div className="card share-offer">
          <span className="un-label">Shared with you</span>
          <p style={{ margin: 0, fontSize: 18, fontWeight: 500 }}>Someone sent you a deck</p>
          <p className="muted" style={{ margin: 0, fontSize: 14 }}>It brings the cards, their note types and pictures, with fresh progress. It won’t change any deck you already have unless it’s the same deck.</p>
          <div className="row" style={{ gap: 8 }}>
            <button className="btn btn-primary" style={{ flex: 1 }} onClick={() => { setOffer(false); setErr(undefined); clearImport(); startImport({ shared: share }) }}>Import deck</button>
            <button className="btn btn-soft" onClick={() => { setOffer(false); go('/import') }}>Not now</button>
          </div>
        </div>
      )}
      <label className="card" style={{ border: '2px dashed var(--line)', minHeight: 220, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10, textAlign: 'center', cursor: 'pointer' }}>
        <span style={{ fontSize: 20, fontWeight: 500 }}>Choose an Anki file</span>
        <span className="muted" style={{ fontSize: 14 }}>.apkg or .colpkg · cards, images, tags and review history</span>
        <input type="file" accept=".apkg,.colpkg" style={{ position: 'absolute', opacity: 0, width: 1, height: 1 }} disabled={busy} onChange={(e) => onFile(e.target.files?.[0])} />
      </label>
      <button className="btn btn-soft" disabled={busy} onClick={sample}>Try the sample deck (20 Step 1 cards)</button>
      <button className="btn btn-soft" onClick={() => go('/occlusion')}>Make image occlusion cards from a diagram</button>
      {st && (
        <div className="card import-status" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="row" style={{ justifyContent: 'space-between', gap: 12 }}><b style={{ fontWeight: 500 }}>{st.name}</b>{busy && <span className="muted" style={{ fontSize: 13 }}>{Math.round((p ?? 0) * 100)}%</span>}</div>
          <div style={{ height: 12, borderRadius: 6, background: 'var(--soft)' }}>
            <div className={busy ? 'hatch' : ''} style={{ width: `${Math.round((p ?? 0) * 100)}%`, height: 12, borderRadius: 6, background: st.done ? 'var(--accent)' : undefined, transition: 'width .3s' }} />
          </div>
          {msg && <p style={{ margin: 0 }} aria-live="polite">{msg}</p>}
          {st.error && <p role="alert" style={{ margin: 0, color: '#B3261E' }}>{st.error}</p>}
          {busy && st.ready && <p className="muted" style={{ margin: 0, fontSize: 14 }}>The first cards are ready. Start studying now; the rest keeps importing in the background, even if you leave this page.</p>}
          {(st.done || (busy && st.ready)) && <div className="row" style={{ gap: 8 }}>
            <button className="btn btn-primary" style={{ flex: 1 }} onClick={() => go('/review')}>Start studying</button>
            {st.done && <button className="btn btn-soft" onClick={() => { clearImport(); go('/') }}>Done</button>}
          </div>}
        </div>
      )}
      {err && <p role="alert" className="card" style={{ margin: 0, color: '#B3261E' }}>{err}</p>}
      <p className="muted" style={{ fontSize: 13, margin: 0 }}>Big decks import in the background: you can start studying after the first cards land. Everything stays on this device; only your progress syncs.</p>
    </main>
  )
}
