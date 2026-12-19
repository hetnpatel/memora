import { useState } from 'react'
import { go } from '../settings'
import { IX } from '../ui/Icons'

export default function Import() {
  const [p, setP] = useState<number>()
  const [msg, setMsg] = useState<string>()
  const [err, setErr] = useState<string>()

  async function sample() {
    try {
      const { base64 } = await (await fetch('sample.json')).json()
      onFile(new File([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], 'sample.apkg'))
    } catch { setErr('Couldn’t load the sample deck.') }
  }

  async function onFile(f?: File) {
    if (!f) return
    setErr(undefined); setMsg(undefined); setP(0)
    navigator.storage?.persist?.().catch(() => undefined)
    const w = new Worker(new URL('../core/import.worker.ts', import.meta.url), { type: 'module' })
    w.onmessage = (e) => {
      const d = e.data
      if (d.p !== undefined) setP(d.p)
      if (d.msg) setMsg(d.msg)
      if (d.error) { setP(undefined); setErr(d.error); w.terminate() }
      if (d.done) {
        setP(1)
        setMsg(`Imported ${d.done.cards.toLocaleString()} cards${d.done.revs ? ` and ${d.done.revs.toLocaleString()} past reviews` : ''}.${d.done.fsrs ? ' Using your Anki FSRS settings.' : ''}`)
        w.terminate()
      }
    }
    w.postMessage(f)
  }

  return (
    <main className="page" style={{ maxWidth: 640 }}>
      <header className="row" style={{ justifyContent: 'space-between' }}>
        <h1 style={{ margin: 0, fontSize: 30, fontWeight: 400 }}>Import deck</h1>
        <button className="pill btn-soft" aria-label="Close" onClick={() => go('/')}><IX /></button>
      </header>
      <label className="card" style={{ border: '2px dashed var(--line)', minHeight: 220, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 10, textAlign: 'center', cursor: 'pointer' }}>
        <span style={{ fontSize: 20, fontWeight: 500 }}>Choose an Anki file</span>
        <span className="muted" style={{ fontSize: 14 }}>.apkg or .colpkg · cards, images, tags and review history</span>
        <input type="file" accept=".apkg,.colpkg" style={{ position: 'absolute', opacity: 0, width: 1, height: 1 }} onChange={(e) => onFile(e.target.files?.[0])} />
      </label>
      <button className="btn btn-soft" onClick={sample}>Try the sample deck (20 Step 1 cards)</button>
      <button className="btn btn-soft" onClick={() => go('/occlusion')}>Make image occlusion cards from a diagram</button>
      {p !== undefined && (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ height: 12, borderRadius: 6, background: 'var(--soft)' }}>
            <div className={p < 1 ? 'hatch' : ''} style={{ width: `${Math.round(p * 100)}%`, height: 12, borderRadius: 6, background: p >= 1 ? 'var(--accent)' : undefined, transition: 'width .3s' }} />
          </div>
          <p style={{ margin: 0 }} aria-live="polite">{msg ?? `Reading… ${Math.round(p * 100)}%`}</p>
          {p >= 1 && <button className="btn btn-primary" onClick={() => go('/')}>Done</button>}
        </div>
      )}
      {err && <p role="alert" className="card" style={{ margin: 0, color: '#B3261E' }}>{err}</p>}
      <p className="muted" style={{ fontSize: 13, margin: 0 }}>Large decks can take a minute. Everything stays on this device; only your progress syncs.</p>
    </main>
  )
}
