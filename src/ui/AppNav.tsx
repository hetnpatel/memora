import { go, type Settings } from '../settings'
import GlassTabs, { type GlassTab } from './GlassTabs'
import { IGear, IOrbit } from './Icons'

const S = { width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.9, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true }
const IHome = () => <svg {...S}><path d="M4 11l8-7 8 7v9a1 1 0 01-1 1h-4v-6H9v6H5a1 1 0 01-1-1z" /></svg>
const ISearch = () => <svg {...S}><circle cx="11" cy="11" r="6.5" /><path d="M20 20l-4.2-4.2" /></svg>

/** Main sections. Today follows the theme's accent; the others keep their own tints, like the glass control they come from. */
export const TABS: (GlassTab & { path: string })[] = [
  { id: 'today', path: '/', label: 'Today', Icon: IHome, tint: 'var(--accent)' },
  { id: 'insights', path: '/insights', label: 'Insights', Icon: IOrbit, tint: '#A0D8FF' },
  { id: 'browse', path: '/browse', label: 'Browse', Icon: ISearch, tint: '#DCDCDC' },
  { id: 'settings', path: '/settings', label: 'Settings', Icon: IGear, tint: '#FFCC00' },
]
export const NAV_PATHS = TABS.map((t) => t.path)

/** Laptop: a top bar. Phone: a bar along the bottom, unless phone navigation is set to "Start + More". */
export default function AppNav({ path, settings }: { path: string; settings: Settings }) {
  const cur = TABS.find((t) => t.path === path)?.id ?? 'today'
  return (
    <nav className={`app-nav${settings.navStyle === 'sheet' ? ' phone-hidden' : ''}`} aria-label="Main">
      <span className="app-nav-brand" aria-hidden="true"><span className="app-nav-mark" />Memora</span>
      <GlassTabs label="Sections" tabs={TABS} value={cur} onChange={(id) => go(TABS.find((t) => t.id === id)!.path)} />
    </nav>
  )
}
