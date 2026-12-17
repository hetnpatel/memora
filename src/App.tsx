import { useRoute, useSettings } from './settings'
import Today from './screens/Today'
import Review from './screens/Review'
import Import from './screens/Import'
import SettingsScreen from './screens/Settings'

export default function App() {
  const [path, q] = useRoute()
  const [settings, update] = useSettings()
  if (path === '/review') return <Review settings={settings} q={q} />
  if (path === '/import') return <Import />
  if (path === '/settings') return <SettingsScreen settings={settings} update={update} />
  return <Today settings={settings} update={update} />
}
