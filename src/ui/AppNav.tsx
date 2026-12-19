import { useEffect, useRef, useState } from 'react'
import { go, type Settings } from '../settings'
import GlassTabs, { type GlassTab } from './GlassTabs'
import { IGear, IOrbit } from './Icons'
import { keysBlocked } from './keys'

const S = { width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.9, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true }
const IHome = () => <svg {...S}><path d="M4 11l8-7 8 7v9a1 1 0 01-1 1h-4v-6H9v6H5a1 1 0 01-1-1z" /></svg>
const ISearch = () => <svg {...S}><circle cx="11" cy="11" r="6.5" /><path d="M20 20l-4.2-4.2" /></svg>

export const TABS: (GlassTab & { path: string })[] = [
  { id: 'today', path: '/', label: 'Today', Icon: IHome, tint: 'var(--accent)' },
  { id: 'insights', path: '/insights', label: 'Insights', Icon: IOrbit, tint: 'var(--accent)' },
  { id: 'browse', path: '/browse', label: 'Browse', Icon: ISearch, tint: 'var(--accent)' },
  { id: 'settings', path: '/settings', label: 'Settings', Icon: IGear, tint: 'var(--accent)' },
]
export const NAV_PATHS = TABS.map((t) => t.path)

/** Phone: glass tabs along the bottom (unless set to "Start + More"). iPad and laptop: a sidebar whose glider moves up and down. */
export default function AppNav({ path, settings }: { path: string; settings: Settings }) {
  const cur = TABS.find((t) => t.path === path)?.id ?? 'today'
  const pick = (id: string) => go(TABS.find((t) => t.id === id)!.path)
  return (
    <>
      <aside className="app-side" aria-label="Main">
        <span className="app-side-brand"><span className="app-nav-mark" aria-hidden="true" /><span className="app-side-name">Memora</span></span>
        <GlassTabs vertical label="Sections" tabs={TABS} value={cur} onChange={pick} />
      </aside>
      <nav className={`app-nav${settings.navStyle === 'sheet' ? ' phone-hidden' : ''}`} aria-label="Main">
        <GlassTabs label="Sections" tabs={TABS} value={cur} onChange={pick} />
      </nav>
    </>
  )
}

/** iPad and laptop top bar: search every card from anywhere. Press / to jump here. */
export function TopSearch({ path }: { path: string }) {
  const [q, setQ] = useState(() => (path === '/browse' ? new URLSearchParams(location.hash.split('?')[1] ?? '').get('q') ?? '' : ''))
  const box = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === '/' && !keysBlocked(e) && !e.metaKey && !e.ctrlKey) { e.preventDefault(); box.current?.focus() } }
    addEventListener('keydown', k)
    return () => removeEventListener('keydown', k)
  }, [])
  return (
    <form className="top-search" role="search" onSubmit={(e) => { e.preventDefault(); if (q.trim()) go(`/browse?q=${encodeURIComponent(q.trim())}`) }}>
      <ISearch />
      <label className="sr-only" htmlFor="top-search">Search cards</label>
      <input id="top-search" ref={box} type="search" placeholder="Search your cards" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" />
      <kbd aria-hidden="true">/</kbd>
    </form>
  )
}
