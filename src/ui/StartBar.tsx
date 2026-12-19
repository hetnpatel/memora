import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { playAmbient, stopAmbient, type Ambient } from '../core/ambient'
import { go, type Settings } from '../settings'
import { addCard } from '../core/study'
import { IGear, IOrbit } from './Icons'

const S = { width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true }
const ISearch = () => <svg {...S}><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
const IAdd = () => <svg {...S}><path d="M12 5v14M5 12h14" /></svg>
const IFilter = () => <svg {...S}><path d="M4 5h16l-6 8v6l-4-2v-4z" /></svg>
const ITimer = () => <svg {...S}><circle cx="12" cy="13" r="8" /><path d="M12 9v4l2 2M9 2h6" /></svg>
const IUpload = () => <svg {...S}><path d="M12 15V4M7 9l5-5 5 5M5 20h14" /></svg>
const IClose = () => <svg {...S}><path d="M6 6l12 12M18 6L6 18" /></svg>
const IMore = () => <svg {...S}><circle cx="5" cy="12" r="1.4" fill="currentColor" /><circle cx="12" cy="12" r="1.4" fill="currentColor" /><circle cx="19" cy="12" r="1.4" fill="currentColor" /></svg>

type Tile = { label: string; Icon: () => React.JSX.Element; act: () => void }

/**
 * Start a focus block, or open More: a sheet with quick sessions and every other action.
 * On phones the sheet also holds Insights, Browse and Settings (phones have no side menu).
 */
const SOUNDS: [Ambient, string][] = [['off', 'Off'], ['lofi', 'Lo-fi beats'], ['piano', 'Ambient piano'], ['fireside', 'Fireside lo-fi'], ['rain', 'Rainstorm'], ['brown', 'Brown noise']]

export default function StartBar({ settings, onStart, inline = false, onAmbient }: { settings: Settings; onStart: () => void; inline?: boolean; onAmbient?: (a: Ambient) => void }) {
  // Choosing a sound plays a 6-second preview; it then plays during focus blocks.
  const preview = useRef(0)
  const pickSound = (a: Ambient) => { onAmbient?.(a); clearTimeout(preview.current); if (a === 'off') { stopAmbient(); return } playAmbient(a); preview.current = window.setTimeout(stopAmbient, 6000) }
  useEffect(() => () => { clearTimeout(preview.current); if (preview.current) stopAmbient() }, [])
  const soundRow = onAmbient && (
    <div className="opt-row" role="radiogroup" aria-label="Background sound">
      <span className="opt-label">Sound</span>
      <div className="opt-chips">{SOUNDS.map(([id, l]) => <button key={id} role="radio" aria-checked={settings.ambient === id} className={`opt-chip${settings.ambient === id ? ' on' : ''}`} onClick={() => pickSound(id)}>{l}</button>)}</div>
    </div>
  )
  const [open, setOpen] = useState(false)
  const [adding, setAdding] = useState(false)
  const [front, setFront] = useState('')
  const [back, setBack] = useState('')
  const [toast, setToast] = useState<string>()
  const more = useRef<HTMLButtonElement>(null)
  const sheet = useRef<HTMLDivElement>(null)

  useEffect(() => { const on = () => setAdding(true); addEventListener('memora:add-card', on); return () => removeEventListener('memora:add-card', on) }, [])
  useEffect(() => {
    if (!open && !adding) return
    if (open && !inline) sheet.current?.querySelector<HTMLElement>('button')?.focus()
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); if (adding) setAdding(false); else { setOpen(false); more.current?.focus() } }
      if (e.key === 'Tab' && open && !inline && sheet.current) {
        const f = [...sheet.current.querySelectorAll<HTMLElement>('button')]
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus() }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus() }
      }
    }
    addEventListener('keydown', k)
    return () => removeEventListener('keydown', k)
  }, [open, adding, inline])

  const nav = (to: string) => { setOpen(false); go(to) }
  // Insights, Browse and Settings live in the menu on iPad and laptop; only the phone sheet (no menu there) repeats them
  const sheetNav = !inline && settings.navStyle === 'sheet'
  const tiles: Tile[] = [
    ...(sheetNav ? [{ label: 'Insights', Icon: IOrbit, act: () => nav('/insights') }, { label: 'Browse', Icon: ISearch, act: () => nav('/browse') }] : []),
    { label: 'Add card', Icon: IAdd, act: () => { setOpen(false); setAdding(true) } },
    { label: 'Custom', Icon: IFilter, act: () => nav('/custom') },
    { label: 'Exam', Icon: ITimer, act: () => nav('/exam') },
    { label: 'Import', Icon: IUpload, act: () => nav('/import') },
    ...(sheetNav ? [{ label: 'Settings', Icon: IGear, act: () => nav('/settings') }] : []),
  ]

  return (
    <>
      <div className="start-bar">
        <button className="btn btn-primary start-main" onClick={onStart}>Start {settings.focusMin}-min focus block</button>
        <button ref={more} className="start-more" aria-label={inline && open ? 'Close options' : 'More'} aria-haspopup={inline ? undefined : 'dialog'} aria-expanded={open} onClick={() => setOpen(inline ? !open : true)}>{inline && open ? <IClose /> : <IMore />}</button>
      </div>
      {open && inline && (
        <div ref={sheet} className="hero-more" role="group" aria-label="More options">
          <div className="opt-row">
            <span className="opt-label">Quick</span>
            <div className="opt-chips">{[2, 5, 10].map((m) => <button key={m} className="opt-chip accent" onClick={() => nav(`/review?mode=${settings.mode}&min=${m}`)}>{m} min</button>)}</div>
          </div>
          {soundRow}
          <div className="opt-row">
            <span className="opt-label">Go to</span>
            <div className="opt-chips">{tiles.map((t) => <button key={t.label} className="opt-chip" onClick={t.act}><t.Icon /><span>{t.label}</span></button>)}</div>
          </div>
        </div>
      )}
      {open && !inline && createPortal(
        <div className="more-scrim sheet-wrap" onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
          <div ref={sheet} role="dialog" aria-modal="true" aria-label="More" className="card more-sheet">
            <span className="sheet-grip" aria-hidden="true" />
            <h2 className="sheet-label">Quick session</h2>
            <div className="sheet-quick">
              {[2, 5, 10].map((m) => <button key={m} onClick={() => nav(`/review?mode=${settings.mode}&min=${m}`)}>{m} min</button>)}
            </div>
            {onAmbient && <><h2 className="sheet-label">Sound</h2><div className="sheet-sounds" role="radiogroup" aria-label="Background sound">{SOUNDS.map(([id, l]) => <button key={id} role="radio" aria-checked={settings.ambient === id} className={settings.ambient === id ? 'on' : ''} onClick={() => pickSound(id)}>{l}</button>)}</div></>}
            <h2 className="sheet-label">Go to</h2>
            <div className="sheet-tiles">
              {tiles.map((t) => <button key={t.label} onClick={t.act}><t.Icon /><span>{t.label}</span></button>)}
            </div>
            <div className="start-bar">
              <button className="btn btn-primary start-main" onClick={() => { setOpen(false); onStart() }}>Start {settings.focusMin}-min focus block</button>
              <button className="start-more" aria-label="Close" onClick={() => { setOpen(false); more.current?.focus() }}><IClose /></button>
            </div>
          </div>
        </div>,
        document.body)}
      {adding && createPortal(
        <div className="more-scrim" style={{ zIndex: 35, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }} onClick={(e) => e.target === e.currentTarget && setAdding(false)}>
          <form role="dialog" aria-label="Quick add a card" className="card" style={{ width: '100%', maxWidth: 560, borderRadius: '28px 28px 0 0', padding: 22, display: 'flex', flexDirection: 'column', gap: 12 }}
            onSubmit={async (e) => { e.preventDefault(); if (!front.trim()) return; await addCard(front.trim(), back.trim()); setFront(''); setBack(''); setAdding(false); setToast('Added to My cards'); setTimeout(() => setToast(undefined), 2200) }}>
            <h2 style={{ margin: 0, fontSize: 20, fontWeight: 500 }}>Quick add</h2>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}><span className="muted" style={{ fontSize: 13 }}>Front</span>
              <textarea required autoFocus rows={2} value={front} onChange={(e) => setFront(e.target.value)} placeholder="Pathoma ch. 4: what causes nutmeg liver?" style={{ padding: 12, borderRadius: 14, border: '1px solid var(--line)', background: 'var(--soft)', fontSize: 16, resize: 'vertical' }} /></label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}><span className="muted" style={{ fontSize: 13 }}>Back</span>
              <textarea rows={2} value={back} onChange={(e) => setBack(e.target.value)} placeholder="Right heart failure (congestion)" style={{ padding: 12, borderRadius: 14, border: '1px solid var(--line)', background: 'var(--soft)', fontSize: 16, resize: 'vertical' }} /></label>
            <p className="muted" style={{ margin: 0, fontSize: 12.5, lineHeight: 1.5 }}>Math: <code>{'\\(E = mc^2\\)'}</code> inline or <code>{'\\[ \\frac{a}{b} \\]'}</code> on its own line. Chemistry: <code>{'\\(\\ce{2H2 + O2 -> 2H2O}\\)'}</code></p>
            <div className="row">
              <button type="button" className="btn btn-soft" style={{ flex: 1, background: 'var(--soft)' }} onClick={() => setAdding(false)}>Cancel</button>
              <button className="btn btn-primary" style={{ flex: 1 }}>Add card</button>
            </div>
          </form>
        </div>,
        document.body)}
      {toast && <p role="status" className="glass pill toast">{toast}</p>}
    </>
  )
}
