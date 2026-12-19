import { useEffect, useState } from 'react'
import { db } from '../core/db'

type Check = { app: boolean; cards: number; images: number; mb: number; quotaMb: number; kept: boolean }

/** Shows whether everything needed to study offline is saved here, and asks the browser to keep it. */
export default function OfflinePanel() {
  const [c, setC] = useState<Check>()
  const load = async () => {
    const [cards, images, est, kept] = await Promise.all([db.cards.count(), db.media.count(), navigator.storage?.estimate?.() ?? Promise.resolve({} as StorageEstimate), navigator.storage?.persisted?.() ?? Promise.resolve(false)])
    setC({ app: !!navigator.serviceWorker?.controller, cards, images, mb: Math.round((est.usage ?? 0) / 1e6), quotaMb: Math.round((est.quota ?? 0) / 1e6), kept })
  }
  useEffect(() => { load() }, [])
  const keep = async () => { await navigator.storage?.persist?.(); load() }
  if (!c) return null
  const row = (ok: boolean, label: string, detail?: string) => (
    <li className="row" style={{ gap: 10, alignItems: 'center' }}>
      <span aria-hidden="true" style={{ width: 22, height: 22, borderRadius: '50%', display: 'grid', placeItems: 'center', fontSize: 13, background: ok ? '#30A46C' : 'var(--soft)', color: ok ? '#fff' : 'var(--muted)' }}>{ok ? '✓' : '–'}</span>
      <span style={{ flex: 1 }}>{label}</span>{detail && <span className="muted" style={{ fontSize: 13 }}>{detail}</span>}
    </li>
  )
  const ready = c.app && c.cards > 0 && c.kept
  return (
    <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h2 style={{ margin: 0, fontSize: 18, fontWeight: 500 }}>Offline ready</h2>
        <span className="pill" style={{ padding: '4px 10px', fontSize: 13, background: ready ? '#30A46C' : 'var(--soft)', color: ready ? '#fff' : 'var(--text)' }}>{ready ? 'Ready' : 'Almost'}</span>
      </div>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
        {row(c.app, 'App saved for offline', c.app ? undefined : 'after next visit')}
        {row(c.cards > 0, 'Cards saved', c.cards.toLocaleString())}
        {row(true, 'Images saved', c.images.toLocaleString())}
        {row(c.kept, 'Protected from browser cleanup')}
      </ul>
      {!c.kept && <button className="btn btn-sm" style={{ background: 'var(--soft)' }} onClick={keep}>Keep my decks on this device</button>}
      {c.quotaMb > 0 && <p className="muted" style={{ margin: 0, fontSize: 13 }}>Using {c.mb.toLocaleString()} MB of {c.quotaMb.toLocaleString()} MB available.</p>}
    </section>
  )
}
