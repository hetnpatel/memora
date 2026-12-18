import React, { useEffect, useRef, useState } from 'react'
import { go, type Mode, type Settings } from '../settings'
import { IChart, IGear, IMoon, IPlus, ISun } from './Icons'

const S = { width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true }
const IUpload = () => <svg {...S}><path d="M12 15V4M7 9l5-5 5 5M5 20h14" /></svg>
const IEye = () => <svg {...S}><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg>
const ICards = () => <svg {...S}><rect x="3" y="6" width="13" height="15" rx="2.5" /><path d="M8 3h10.5A2.5 2.5 0 0121 5.5V16" /></svg>
const IHeadphones = () => <svg {...S}><path d="M4 15v-3a8 8 0 0116 0v3" /><rect x="3" y="14" width="5" height="7" rx="2" /><rect x="16" y="14" width="5" height="7" rx="2" /></svg>
const ISearch = () => <svg {...S}><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
const IBolt = () => <svg {...S}><path d="M13 2L4 14h7l-1 8 9-12h-7z" /></svg>

const MODES: [Mode, string, () => React.JSX.Element][] = [['glance', 'Glance', IEye], ['classic', 'Classic', ICards], ['audio', 'Audio', IHeadphones]]
const QUICK = [2, 5, 10]

/** Liquid-glass "+" button. Items stack in one column; Mode and Quick session fan out as orbs to their left. */
export default function MoreMenu({ settings, update }: { settings: Settings; update: (p: Partial<Settings>) => void }) {
  const [open, setOpen] = useState(false)
  const [fan, setFan] = useState<'mode' | 'quick' | null>(null)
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
          <button className="glass more-item" style={delay(6)} onClick={() => nav('/settings')}><span>Settings</span><IGear /></button>
          <button className="glass more-item" style={delay(5)} onClick={() => nav('/browse')}><span>Browse cards</span><ISearch /></button>
          <button className="glass more-item" style={delay(4)} onClick={() => nav('/import')}><span>Import a deck</span><IUpload /></button>
          <button className="glass more-item" style={delay(3)} onClick={() => update({ theme: dark ? 'light' : 'dark' })}>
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
            <button className={`glass more-item${fan === 'mode' ? ' active' : ''}`} style={delay(2)} aria-expanded={fan === 'mode'} onClick={() => setFan(fan === 'mode' ? null : 'mode')}>
              <span>Mode <span className="more-sub">{current[1]}</span></span><CurIcon />
            </button>
          </div>
          <button className="glass more-item" style={delay(1)} onClick={() => nav('/insights')}><span>Insights</span><IChart /></button>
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
      <button ref={fab} className={`glass fab${open ? ' open' : ''}`} aria-label={open ? 'Close menu' : 'More'} aria-expanded={open} aria-controls="more-menu" onClick={() => setOpen(!open)}>
        <IPlus />
      </button>
    </>
  )
}

