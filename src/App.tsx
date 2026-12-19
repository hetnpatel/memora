import { lazy, Suspense } from 'react'
import { useEffect } from 'react'
import { useRoute, useSettings } from './settings'
import AppNav, { NAV_PATHS, TopSearch } from './ui/AppNav'
import { autoSync } from './core/sync'
import { Splash } from './ui/motion'

const Import = lazy(() => import('./screens/Import'))
const Insights = lazy(() => import('./screens/Insights'))
const Browse = lazy(() => import('./screens/Browse'))
const Custom = lazy(() => import('./screens/Custom'))
const Exam = lazy(() => import('./screens/Exam'))
import Today from './screens/Today'
import Review from './screens/Review'
import SettingsScreen from './screens/Settings'

export default function App() {
  const [path, q] = useRoute()
  const [settings, update] = useSettings()
  useEffect(() => {
    const h = new Date().getHours()
    document.documentElement.dataset.daypart = h < 5 ? 'night' : h < 11 ? 'morning' : h < 17 ? 'day' : h < 21 ? 'evening' : 'night'
    autoSync()
    const on = () => autoSync()
    addEventListener('online', on); addEventListener('memora:session-end', on)
    return () => { removeEventListener('online', on); removeEventListener('memora:session-end', on) }
  }, [])
  useEffect(() => { document.documentElement.dataset.nav = settings.navStyle }, [settings.navStyle])
  const screen = pick()
  return NAV_PATHS.includes(path) ? <div className="with-nav"><AppNav path={path} settings={settings} /><div className="with-nav-main"><TopSearch key={path} path={path} />{screen}</div></div> : screen
  function pick() {
  if (path === '/review') return <Review settings={settings} q={q} update={update} />
  if (path === '/import') return <Suspense fallback={<p className="page muted">Loading…</p>}><Import /></Suspense>
  if (path === '/insights') return <Suspense fallback={<p className="page muted">Loading…</p>}><Insights settings={settings} /></Suspense>
  if (path === '/custom') return <Suspense fallback={<p className="page muted">Loading…</p>}><Custom /></Suspense>
  if (path === '/exam') return <Suspense fallback={<p className="page muted">Loading…</p>}><Exam /></Suspense>
  if (path === '/browse') return <Suspense fallback={<p className="page muted">Loading…</p>}><Browse /></Suspense>
  if (path === '/settings') return <SettingsScreen settings={settings} update={update} />
  return <><Splash /><Today settings={settings} update={update} /></>
  }
}
