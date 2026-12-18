import { lazy, Suspense } from 'react'
import { useRoute, useSettings } from './settings'

const Import = lazy(() => import('./screens/Import'))
const Insights = lazy(() => import('./screens/Insights'))
import Today from './screens/Today'
import Review from './screens/Review'
import SettingsScreen from './screens/Settings'

export default function App() {
  const [path, q] = useRoute()
  const [settings, update] = useSettings()
  if (path === '/review') return <Review settings={settings} q={q} />
  if (path === '/import') return <Suspense fallback={<p className="page muted">Loading…</p>}><Import /></Suspense>
  if (path === '/insights') return <Suspense fallback={<p className="page muted">Loading…</p>}><Insights settings={settings} /></Suspense>
  if (path === '/settings') return <SettingsScreen settings={settings} update={update} />
  return <Today settings={settings} update={update} />
}
