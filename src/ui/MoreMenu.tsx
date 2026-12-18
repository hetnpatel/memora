import { useEffect, useRef, useState } from 'react'
import { go, type Mode, type Settings } from '../settings'
import { IChart, IGear, IMoon, IPlus, ISun } from './Icons'

const MODES: [Mode, string][] = [['glance', 'Glance'], ['classic', 'Classic'], ['audio', 'Audio']]
const IUpload = () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 15V4M7 9l5-5 5 5M5 20h14" /></svg>

/** Liquid-glass "+" button that opens the secondary actions over a dimmed screen. */
export default function MoreMenu({ settings, update }: { settings: Settings; update: (p: Partial<Settings>) => void }) {
  const [open, setOpen] = useState(false)
  const first = useRef<HTMLButtonElement>(null)
  const fab = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    first.current?.focus()
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); fab.current?.focus() } }
    addEventListener('keydown', k)
    return () => removeEventListener('keydown', k)
  }, [open])

  const nav = (to: string) => { setOpen(false); go(to) }
  const dark = settings.theme === 'dark'

  return (
    <>
      {open && <div className="more-scrim" onClick={() => setOpen(false)} aria-hidden="true" />}
      {open && (
        <div className="more-panel" id="more-menu" role="dialog" aria-label="More">
          <div className="glass more-item more-modes" role="radiogroup" aria-label="Review style" style={{ animationDelay: '200ms' }}>
            {MODES.map(([m, label]) => (
              <button key={m} role="radio" aria-checked={settings.mode === m} className={settings.mode === m ? 'on' : ''} onClick={() => update({ mode: m })}>{label}</button>
            ))}
          </div>
          <button className="glass more-item" style={{ animationDelay: '160ms' }} onClick={() => update({ theme: dark ? 'light' : 'dark' })}>
            <span>{dark ? 'Light mode' : 'Dark mode'}</span>{dark ? <ISun /> : <IMoon />}
          </button>
          <button className="glass more-item" style={{ animationDelay: '120ms' }} onClick={() => nav('/import')}><span>Import a deck</span><IUpload /></button>
          <button className="glass more-item" style={{ animationDelay: '80ms' }} onClick={() => nav('/settings')}><span>Settings</span><IGear /></button>
          <button ref={first} className="glass more-item" style={{ animationDelay: '40ms' }} onClick={() => nav('/insights')}><span>Insights</span><IChart /></button>
        </div>
      )}
      <button ref={fab} className={`glass fab${open ? ' open' : ''}`} aria-label={open ? 'Close menu' : 'More'} aria-expanded={open} aria-controls="more-menu" onClick={() => setOpen(!open)}>
        <IPlus />
      </button>
    </>
  )
}
