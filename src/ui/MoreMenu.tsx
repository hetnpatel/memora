import React, { useEffect, useRef, useState } from 'react'
import { go, type Mode, type Settings } from '../settings'
import { addCard } from '../core/study'
import { IGear, IMoon, IOrbit, IPlus, ISun } from './Icons'

const S = { width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true }
const IUpload = () => <svg {...S}><path d="M12 15V4M7 9l5-5 5 5M5 20h14" /></svg>
const IEye = () => <svg {...S}><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg>
const ICards = () => <svg {...S}><rect x="3" y="6" width="13" height="15" rx="2.5" /><path d="M8 3h10.5A2.5 2.5 0 0121 5.5V16" /></svg>
const IHeadphones = () => <svg {...S}><path d="M4 15v-3a8 8 0 0116 0v3" /><rect x="3" y="14" width="5" height="7" rx="2" /><rect x="16" y="14" width="5" height="7" rx="2" /></svg>
const ISearch = () => <svg {...S}><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
const IBook = () => <svg {...S}><path d="M4 5a2 2 0 012-2h13v16H6a2 2 0 00-2 2z" /><path d="M4 21V5" /></svg>
const IAdd = () => <svg {...S}><path d="M12 5v14M5 12h14" /></svg>
const IFilter = () => <svg {...S}><path d="M4 5h16l-6 8v6l-4-2v-4z" /></svg>
const ITimer = () => <svg {...S}><circle cx="12" cy="13" r="8" /><path d="M12 9v4l2 2M9 2h6" /></svg>
const IBolt = () => <svg {...S}><path d="M13 2L4 14h7l-1 8 9-12h-7z" /></svg>

const MODES: [Mode, string, () => React.JSX.Element][] = [['glance', 'Glance', IEye], ['classic', 'Classic', ICards], ['audio', 'Audio', IHeadphones]]
const QUICK = [2, 5, 10]

/** Liquid-glass "+" button. Items stack in one column; Mode and Quick session fan out as orbs to their left. */
export default function MoreMenu({ settings, update }: { settings: Settings; update: (p: Partial<Settings>) => void }) {
  const [open, setOpen] = useState(false)
  const [fan, setFan] = useState<'mode' | 'quick' | 'study' | null>(null)
  const [adding, setAdding] = useState(false)
  const [front, setFront] = useState('')
  const [back, setBack] = useState('')
  const [toast, setToast] = useState<string>()
  const first = useRef<HTMLButtonElement>(null)
  const fab = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) { setFan(null); return }
    first.current?.focus()
    const k = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (fan) setFan(null); else { setOpen(false); fab.current?.focus() }
    }
    addEventListener('keydown', k)
    return () => removeEventListener('keydown', k)
  }, [open, fan])

  useEffect(() => {
    if (!adding) return
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setAdding(false) }
    addEventListener('keydown', k)
    return () => removeEventListener('keydown', k)
  }, [adding])
  const nav = (to: string) => { setOpen(false); go(to) }
  const dark = settings.theme === 'dark'
  const current = MODES.find(([m]) => m === settings.mode) ?? MODES[0]
  const CurIcon = current[2]
  const delay = (i: number) => ({ animationDelay: `${40 + i * 40}ms` })

  return (
    <>
      {open && <div className="more-scrim" onClick={() => setOpen(false)} aria-hidden="true" />}
      {open && (
        <div className="more-panel" id="more-menu" role="dialog" aria-label="More">
          <button className="glass more-item" style={delay(7)} onClick={() => nav('/settings')}><span>Settings</span><IGear /></button>
          <button className="glass more-item" style={delay(6)} onClick={() => nav('/browse')}><span>Browse cards</span><ISearch /></button>
          <button className="glass more-item" style={delay(5)} onClick={() => nav('/import')}><span>Import a deck</span><IUpload /></button>
          <button className="glass more-item" style={delay(4)} onClick={() => update({ theme: dark ? 'light' : 'dark' })}>
            <span>{dark ? 'Light mode' : 'Dark mode'}</span>{dark ? <ISun /> : <IMoon />}
          </button>
          <div className="more-row">
            {fan === 'mode' && (
              <div className="orbs" role="radiogroup" aria-label="Review mode">
                {MODES.map(([m, label, Icon], i) => (
                  <button key={m} role="radio" aria-checked={settings.mode === m} aria-label={label} title={label}
                    className={`glass orb${settings.mode === m ? ' on' : ''}`} style={{ animationDelay: `${(2 - i) * 45}ms` }}
                    onClick={() => { update({ mode: m }); setFan(null) }}><Icon /><span>{label}</span></button>
                ))}
              </div>
            )}
            <button className={`glass more-item${fan === 'mode' ? ' active' : ''}`} style={delay(3)} aria-expanded={fan === 'mode'} onClick={() => setFan(fan === 'mode' ? null : 'mode')}>
              <span>Mode <span className="more-sub">{current[1]}</span></span><CurIcon />
            </button>
          </div>
          <button className="glass more-item" style={delay(2)} onClick={() => nav('/insights')}><span>Insights</span><IOrbit /></button>
          <div className="more-row">
            {fan === 'study' && (
              <div className="orbs" aria-label="Study options">
                {([['Add', IAdd, () => { setOpen(false); setAdding(true) }], ['Custom', IFilter, () => nav('/custom')], ['Exam', ITimer, () => nav('/exam')]] as const).map(([label, Icon, act], i) => (
                  <button key={label} aria-label={label === 'Add' ? 'Quick add a card' : label === 'Custom' ? 'Custom study' : 'Exam mode'} className="glass orb" style={{ animationDelay: `${(2 - i) * 45}ms` }} onClick={act}><Icon /><span>{label}</span></button>
                ))}
              </div>
            )}
            <button className={`glass more-item${fan === 'study' ? ' active' : ''}`} style={delay(1)} aria-expanded={fan === 'study'} onClick={() => setFan(fan === 'study' ? null : 'study')}>
              <span>Study</span><IBook />
            </button>
          </div>
          <div className="more-row">
            {fan === 'quick' && (
              <div className="orbs" aria-label="Quick session length">
                {QUICK.map((m, i) => (
                  <button key={m} aria-label={`${m}-minute session`} className="glass orb" style={{ animationDelay: `${(2 - i) * 45}ms` }}
                    onClick={() => nav(`/review?mode=${settings.mode}&min=${m}`)}><strong>{m}</strong><span>min</span></button>
                ))}
              </div>
            )}
            <button ref={first} className={`glass more-item${fan === 'quick' ? ' active' : ''}`} style={delay(0)} aria-expanded={fan === 'quick'} onClick={() => setFan(fan === 'quick' ? null : 'quick')}>
              <span>Quick session</span><IBolt />
            </button>
          </div>
        </div>
      )}
      {adding && (
        <div className="more-scrim" style={{ zIndex: 35, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }} onClick={(e) => e.target === e.currentTarget && setAdding(false)}>
          <form role="dialog" aria-label="Quick add a card" className="card" style={{ width: '100%', maxWidth: 560, borderRadius: '28px 28px 0 0', padding: 22, display: 'flex', flexDirection: 'column', gap: 12 }}
            onSubmit={async (e) => { e.preventDefault(); if (!front.trim()) return; await addCard(front.trim(), back.trim()); setFront(''); setBack(''); setAdding(false); setToast('Added to My cards'); setTimeout(() => setToast(undefined), 2200) }}>
            <h2 style={{ margin: 0, fontSize: 20, fontWeight: 500 }}>Quick add</h2>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}><span className="muted" style={{ fontSize: 13 }}>Front</span>
              <textarea required autoFocus rows={2} value={front} onChange={(e) => setFront(e.target.value)} placeholder="Pathoma ch. 4: what causes nutmeg liver?" style={{ padding: 12, borderRadius: 14, border: '1px solid var(--line)', background: 'var(--soft)', fontSize: 16, resize: 'vertical' }} /></label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}><span className="muted" style={{ fontSize: 13 }}>Back</span>
              <textarea rows={2} value={back} onChange={(e) => setBack(e.target.value)} placeholder="Right heart failure (congestion)" style={{ padding: 12, borderRadius: 14, border: '1px solid var(--line)', background: 'var(--soft)', fontSize: 16, resize: 'vertical' }} /></label>
            <div className="row">
              <button type="button" className="btn btn-soft" style={{ flex: 1, background: 'var(--soft)' }} onClick={() => setAdding(false)}>Cancel</button>
              <button className="btn btn-primary" style={{ flex: 1 }}>Add card</button>
            </div>
          </form>
        </div>
      )}
      {toast && <p role="status" className="glass pill toast">{toast}</p>}
      <button ref={fab} className={`glass fab${open ? ' open' : ''}`} aria-label={open ? 'Close menu' : 'More'} aria-expanded={open} aria-controls="more-menu" onClick={() => setOpen(!open)}>
        <IPlus />
      </button>
    </>
  )
}

