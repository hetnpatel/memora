import { useEffect, useState } from 'react'
import { kvGet, kvSet } from '../core/db'
import { configureScheduler, rebuildStates } from '../core/scheduler'
import { exportProgress, importProgress } from '../core/backup'

type P = { w?: number[]; retention?: number; source?: 'anki' | 'user' }
const field = { padding: '10px 12px', borderRadius: 14, border: '1px solid var(--line)', background: 'var(--soft)' }

/** FSRS settings (from Anki or typed in) and progress backup. */
export default function FsrsPanel() {
  const [p, setP] = useState<P>({})
  const [w, setW] = useState('')
  const [ret, setRet] = useState(0.9)
  const [msg, setMsg] = useState<string>()
  useEffect(() => { kvGet<P>('fsrsParams', {}).then((x) => { setP(x); setW(x.w?.join(', ') ?? ''); setRet(x.retention ?? 0.9) }) }, [])

  async function apply() {
    const nums = w.trim() ? w.split(/[\s,]+/).filter(Boolean).map(Number) : []
    if (nums.length && (![17, 19, 21].includes(nums.length) || nums.some((x) => !Number.isFinite(x)))) { setMsg('Paste 17, 19 or 21 numbers from Anki’s deck options, or leave it empty for the defaults.'); return }
    const next: P = { w: nums.length ? nums : undefined, retention: ret, source: 'user' }
    await kvSet('fsrsParams', next); setP(next)
    configureScheduler(next)
    setMsg('Rescheduling your cards…')
    await rebuildStates()
    setMsg('Saved. Your cards are rescheduled with these settings.')
  }
  async function download() {
    const blob = new Blob([await exportProgress()], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob); a.download = `memora-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  async function restore(f?: File) {
    if (!f) return
    try { setMsg('Restoring…'); const r = await importProgress(await f.text()); setMsg(`Restored ${r.reviews.toLocaleString()} reviews.`) } catch (e) { setMsg(e instanceof Error ? e.message : 'Restore failed') }
  }

  return (
    <>
      <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: 18, fontWeight: 500 }}>Scheduling (FSRS)</h2>
        <p className="muted" style={{ margin: 0, fontSize: 14 }}>{p.source === 'anki' ? 'Using the FSRS parameters from your Anki deck.' : p.w ? 'Using your custom FSRS parameters.' : 'Using the default FSRS parameters.'}</p>
        <label className="row" style={{ justifyContent: 'space-between' }}>
          <span>Desired retention</span>
          <input type="number" min={0.7} max={0.99} step={0.01} value={ret} onChange={(e) => setRet(Math.min(0.99, Math.max(0.7, Number(e.target.value) || 0.9)))} style={{ ...field, width: 90, textAlign: 'right' }} />
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span>FSRS parameters</span>
          <textarea rows={3} value={w} onChange={(e) => setW(e.target.value)} placeholder="0.40, 1.18, 3.17, 15.69, …" style={{ ...field, fontFamily: 'ui-monospace, monospace', fontSize: 13, resize: 'vertical' }} />
          <span className="muted" style={{ fontSize: 13 }}>Copy them from Anki’s deck options → FSRS. Leave empty for defaults.</span>
        </label>
        <button className="btn btn-primary" onClick={apply}>Save and reschedule</button>
      </section>
      <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h2 style={{ margin: 0, fontSize: 18, fontWeight: 500 }}>Backup</h2>
        <p className="muted" style={{ margin: 0, fontSize: 14 }}>Saves your review history and settings to a file. Decks and images come back by re-importing them from Anki.</p>
        <div className="row">
          <button className="btn btn-soft" style={{ flex: 1, background: 'var(--soft)' }} onClick={download}>Export progress</button>
          <label className="btn btn-soft" style={{ flex: 1, background: 'var(--soft)', cursor: 'pointer' }}>Restore<input type="file" accept="application/json,.json" style={{ position: 'absolute', opacity: 0, width: 1, height: 1 }} onChange={(e) => restore(e.target.files?.[0])} /></label>
        </div>
      </section>
      {msg && <p className="card" style={{ margin: 0, fontSize: 14 }} aria-live="polite">{msg}</p>}
    </>
  )
}
