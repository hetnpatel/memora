import { useEffect, useState } from 'react'
import { syncConfigured } from '../core/sync'
import { pendingCount } from '../core/syncstatus'

/** Small sync indicator: synced, waiting to upload, or offline. Hidden when sync isn't set up. */
export default function SyncDot() {
  const [n, setN] = useState(0)
  const [online, setOnline] = useState(navigator.onLine)
  useEffect(() => {
    const refresh = () => { setOnline(navigator.onLine); pendingCount().then(setN) }
    refresh()
    for (const ev of ['online', 'offline', 'memora:synced']) addEventListener(ev, refresh)
    return () => { for (const ev of ['online', 'offline', 'memora:synced']) removeEventListener(ev, refresh) }
  }, [])
  if (!syncConfigured()) return null
  const [color, label] = !online ? ['#8E9197', 'Offline'] : n ? ['var(--accent)', `${n} to sync`] : ['#2E9E6A', 'Synced']
  return <span className="row muted" style={{ gap: 6, fontSize: 13 }} aria-live="polite"><span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: '50%', background: color }} />{label}</span>
}
