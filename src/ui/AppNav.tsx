import { useEffect, useRef, useState } from 'react'
import { ChartNoAxesColumn, House, Search, Settings2 } from 'lucide-react'
import { go, type Settings } from '../settings'
import Logo from './Logo'
import GlassTabs from './GlassTabs'
import { keysBlocked } from './keys'

export const TABS = [
  { id: 'today', path: '/', label: 'Today', Icon: House },
  { id: 'insights', path: '/insights', label: 'Insights', Icon: ChartNoAxesColumn },
  { id: 'browse', path: '/browse', label: 'Browse', Icon: Search },
  { id: 'settings', path: '/settings', label: 'Settings', Icon: Settings2 },
]
export const NAV_PATHS = TABS.map((t) => t.path)

const link = (t: (typeof TABS)[number], cur: string, cls: string) => (
  <a key={t.id} href={`#${t.path}`} className={cls} aria-current={t.path === cur ? 'page' : undefined} onClick={(e) => { e.preventDefault(); go(t.path) }}>
    <span className="nav-ico"><t.Icon size={20} strokeWidth={1.9} aria-hidden="true" /></span><span className="nav-txt">{t.label}</span>
  </a>
)

/**
 * Laptop: a solid sidebar with the logo. iPad: a top bar with the logo, section links and search.
 * Phone: a bottom tab bar (hidden when phone navigation is set to "Start + More").
 */
export default function AppNav({ path, settings, menuOpen, onMenu }: { path: string; settings: Settings; menuOpen: boolean; onMenu: () => void }) {
  const initial = (settings.name || '').trim().charAt(0).toUpperCase()
  return (
    <>
      <aside id="side-nav" className="side-nav" aria-label="Main">
        <button type="button" className="side-toggle" aria-label="Hide menu" title="Hide menu" aria-expanded={menuOpen} aria-controls="side-nav" onClick={(e) => { const kb = e.detail === 0; onMenu(); if (kb) setTimeout(() => document.querySelector<HTMLElement>('.menu-toggle')?.focus(), 60) }}><Logo size={36} /><span>Memora</span></button>
        <nav className="side-links">{TABS.map((t) => link(t, path, 'side-link'))}</nav>
        <button type="button" className="side-me" title="Your profile" onClick={() => go('/settings?edit=name')}><span className="avatar" aria-hidden="true">{initial || '?'}</span><span>{settings.name || 'Add your name'}</span></button>
      </aside>
      <nav className={`bottom-nav${settings.navStyle === 'sheet' ? ' phone-hidden' : ''}`} aria-label="Main">
        <GlassTabs label="Sections" value={TABS.find((t) => t.path === path)?.id ?? 'today'} onChange={(id) => go(TABS.find((t) => t.id === id)!.path)}
          tabs={TABS.map((t) => ({ id: t.id, label: t.label, tint: 'var(--accent)', Icon: () => <t.Icon size={20} strokeWidth={1.9} aria-hidden="true" /> }))} />
      </nav>
    </>
  )
}

/** iPad and laptop top bar: logo and links (iPad only), plus search for every card. Press / to jump to search. */
export function TopBar({ path, menuOpen, onMenu }: { path: string; menuOpen: boolean; onMenu: () => void }) {
  const [q, setQ] = useState(() => (path === '/browse' ? new URLSearchParams(location.hash.split('?')[1] ?? '').get('q') ?? '' : ''))
  const box = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === '/' && !keysBlocked(e) && !e.metaKey && !e.ctrlKey) { e.preventDefault(); box.current?.focus() } }
    addEventListener('keydown', k)
    return () => removeEventListener('keydown', k)
  }, [])
  return (
    <header className="top-bar">
      <a href="#/" className="brand tb-only" onClick={(e) => { e.preventDefault(); go('/') }}><Logo size={30} /><span>Memora</span></a>
      <button type="button" className="menu-toggle" aria-label="Show menu" title="Menu" aria-expanded={menuOpen} aria-controls="side-nav" tabIndex={menuOpen ? -1 : 0} aria-hidden={menuOpen || undefined}
        onClick={(e) => { const kb = e.detail === 0; onMenu(); if (kb) setTimeout(() => document.querySelector<HTMLElement>('.side-toggle')?.focus(), 60) }}><Logo size={36} /></button>
      <nav className="top-links tb-only" aria-label="Main">{TABS.map((t) => link(t, path, 'top-link'))}</nav>
      <form className="top-search" role="search" onSubmit={(e) => { e.preventDefault(); if (q.trim()) go(`/browse?q=${encodeURIComponent(q.trim())}`) }}>
        <Search size={18} strokeWidth={2} aria-hidden="true" />
        <label className="sr-only" htmlFor="top-search">Search cards</label>
        <input id="top-search" ref={box} type="search" placeholder="Search your cards" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" />
        <kbd aria-hidden="true">/</kbd>
      </form>
    </header>
  )
}
