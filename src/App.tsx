import { lazy, Suspense, useState } from 'react'
import { useEffect } from 'react'
import { useRoute, useSettings } from './settings'
import AppNav, { NAV_PATHS, TopBar } from './ui/AppNav'
import Onboarding from './screens/Onboarding'
import { autoSync } from './core/sync'
import { Splash } from './ui/motion'

const Import = lazy(() => import('./screens/Import'))
const Insights = lazy(() => import('./screens/Insights'))
const Browse = lazy(() => import('./screens/Browse'))
const Occlusion = lazy(() => import('./screens/Occlusion'))
const Custom = lazy(() => import('./screens/Custom'))
const Exam = lazy(() => import('./screens/Exam'))
const Guide = lazy(() => import('./screens/Guide'))

/**
 * Once Home is on screen and the browser is idle, fetch the other pages' code in the background
 * so Browse, Insights and the rest open instantly. Skipped on data-saver connections.
 */
function warmPages() {
  const nav = navigator as Navigator & { connection?: { saveData?: boolean } }
  if (nav.connection?.saveData) return
  const load = () => { for (const p of [() => import('./screens/Browse'), () => import('./screens/Insights'), () => import('./screens/Import'), () => import('./screens/Custom'), () => import('./screens/Exam')]) p().catch(() => {}) }
  const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }
  setTimeout(() => (w.requestIdleCallback ? w.requestIdleCallback(load, { timeout: 4000 }) : load()), 1200)
}
import Today from './screens/Today'
import Review from './screens/Review'
import SettingsScreen from './screens/Settings'

export default function App() {
  const [path, q] = useRoute()
  const [settings, update] = useSettings()
  useEffect(() => {
    const daypart = () => { const h = new Date().getHours(); document.documentElement.dataset.daypart = h < 5 ? 'night' : h < 11 ? 'morning' : h < 17 ? 'day' : h < 21 ? 'evening' : 'night' }
    daypart(); const dp = setInterval(daypart, 10 * 60_000)
    warmPages()
    autoSync()
    const on = () => autoSync()
    addEventListener('online', on); addEventListener('memora:session-end', on)
    return () => { clearInterval(dp); removeEventListener('online', on); removeEventListener('memora:session-end', on) }
  }, [])
  useEffect(() => { document.documentElement.dataset.nav = settings.navStyle }, [settings.navStyle])
  // Idle for a minute: cards start to shimmer until the next touch, key or scroll.
  useEffect(() => {
    let t = 0
    const root = document.documentElement
    const wake = () => { if (root.dataset.idle) delete root.dataset.idle; clearTimeout(t); t = window.setTimeout(() => { root.dataset.idle = '1' }, 60_000) }
    const evs = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'scroll'] as const
    evs.forEach((e) => addEventListener(e, wake, { passive: true }))
    wake()
    return () => { clearTimeout(t); evs.forEach((e) => removeEventListener(e, wake)) }
  }, [])
  // Laptop menu: hidden off the left edge until the logo is clicked; then it pushes the page right. Remembered.
  const [menu, setMenu] = useState(() => { try { return localStorage.getItem('menu') === 'open' } catch { return false } })
  useEffect(() => { document.documentElement.dataset.menu = menu ? 'open' : 'closed'; try { localStorage.setItem('menu', menu ? 'open' : 'closed') } catch { /* storage blocked */ } }, [menu])
  if (!settings.onboarded) return <><Splash /><Onboarding onDone={(name) => { update({ name, onboarded: true }); location.hash = '#/guide' }} /></>
  const screen = pick()
  return <><Splash />{NAV_PATHS.includes(path) ? <div className="with-nav"><AppNav path={path} settings={settings} menuOpen={menu} onMenu={() => setMenu((m) => !m)} /><div className="with-nav-main"><TopBar key={path} path={path} menuOpen={menu} onMenu={() => setMenu((m) => !m)} />{screen}</div></div> : screen}</>
  function pick() {
  if (path === '/review') return <Review settings={settings} q={q} update={update} />
  if (path === '/import') return <Suspense fallback={<p className="page muted">Loading…</p>}><Import /></Suspense>
  if (path === '/insights') return <Suspense fallback={<p className="page muted">Loading…</p>}><Insights settings={settings} /></Suspense>
  if (path === '/custom') return <Suspense fallback={<p className="page muted">Loading…</p>}><Custom /></Suspense>
  if (path === '/exam') return <Suspense fallback={<p className="page muted">Loading…</p>}><Exam /></Suspense>
  if (path === '/occlusion') return <Suspense fallback={<p className="page muted">Loading…</p>}><Occlusion /></Suspense>
  if (path === '/browse') return <Suspense fallback={<p className="page muted">Loading…</p>}><Browse /></Suspense>
  if (path === '/guide') return <Suspense fallback={<p className="page muted">Loading…</p>}><Guide /></Suspense>
  if (path === '/settings') return <SettingsScreen settings={settings} update={update} />
  return <Today settings={settings} update={update} />
  }
}
