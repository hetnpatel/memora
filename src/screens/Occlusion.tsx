import { useEffect, useRef, useState } from 'react'
import { ImagePlus, Trash2, Undo2 } from 'lucide-react'
import { createOcclusion, type Mask } from '../core/occlusion'
import { go } from '../settings'
import { IX } from '../ui/Icons'

/** Shrinks big pictures so a deck of diagrams stays light, keeping PNGs (diagrams) as PNG. */
async function prepare(file: Blob): Promise<{ blob: Blob; url: string }> {
  const bmp = await createImageBitmap(file)
  const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k)
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
  const type = file.type === 'image/png' ? 'image/png' : 'image/jpeg'
  const blob = await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Could not read that picture'))), type, 0.88))
  return { blob, url: URL.createObjectURL(blob) }
}

/** Image occlusion: pick a diagram, drag boxes over the labels, and get one card per label. */
export default function Occlusion() {
  const [pic, setPic] = useState<{ blob: Blob; url: string }>()
  const [masks, setMasks] = useState<Mask[]>([])
  const [draft, setDraft] = useState<Mask>()
  const [sel, setSel] = useState<number>()
  const [header, setHeader] = useState('')
  const [deck, setDeck] = useState('My cards::Image occlusion')
  const [note, setNote] = useState('')
  const box = useRef<HTMLDivElement>(null), start = useRef<{ x: number; y: number }>(undefined)
  useEffect(() => () => { if (pic) URL.revokeObjectURL(pic.url) }, [pic])

  const pick = async (f?: File | null) => {
    if (!f || !f.type.startsWith('image/')) { setNote('Choose a picture file (PNG or JPG).'); return }
    try { setPic(await prepare(f)); setMasks([]); setSel(undefined); setNote('') } catch { setNote('That picture could not be opened. Try a PNG or JPG.') }
  }
  useEffect(() => {
    const paste = (e: ClipboardEvent) => { const f = [...(e.clipboardData?.files ?? [])].find((x) => x.type.startsWith('image/')); if (f) pick(f) }
    addEventListener('paste', paste); return () => removeEventListener('paste', paste)
  }, [])

  const at = (e: React.PointerEvent) => { const r = box.current!.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 } }
  const rect = (a: { x: number; y: number }, b: { x: number; y: number }): Mask => ({ x: Math.max(0, Math.min(a.x, b.x)), y: Math.max(0, Math.min(a.y, b.y)), w: Math.min(100, Math.abs(b.x - a.x)), h: Math.min(100, Math.abs(b.y - a.y)) })
  const down = (e: React.PointerEvent) => { if ((e.target as HTMLElement).dataset.mask) return; e.currentTarget.setPointerCapture(e.pointerId); start.current = at(e); setSel(undefined) }
  const move = (e: React.PointerEvent) => { if (start.current) setDraft(rect(start.current, at(e))) }
  const up = (e: React.PointerEvent) => {
    if (!start.current) return
    const m = rect(start.current, at(e)); start.current = undefined; setDraft(undefined)
    if (m.w > 1.2 && m.h > 1.2) setMasks((ms) => [...ms, m])
  }
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (sel !== undefined && (e.key === 'Delete' || e.key === 'Backspace') && (e.target as HTMLElement).tagName !== 'INPUT') { setMasks((ms) => ms.filter((_, i) => i !== sel)); setSel(undefined) } }
    addEventListener('keydown', k); return () => removeEventListener('keydown', k)
  }, [sel])

  const save = async () => {
    if (!pic) return
    try { const keys = await createOcclusion(pic.blob, masks, header.trim(), deck.trim() || 'My cards::Image occlusion'); setNote(`Made ${keys.length} ${keys.length === 1 ? 'card' : 'cards'}. They show up first among your new cards.`); setPic(undefined); setMasks([]); setHeader('') }
    catch (err) { setNote(err instanceof Error ? err.message : 'Could not save these cards.') }
  }

  return (
    <main className="page io-page" style={{ maxWidth: 900 }}>
      <header className="row" style={{ justifyContent: 'space-between' }}>
        <h1 style={{ margin: 0, fontSize: 30, fontWeight: 400 }}>Image occlusion</h1>
        <button className="pill btn-soft" aria-label="Close" onClick={() => go('/')}><IX /></button>
      </header>
      {!pic ? (
        <label className="io-drop" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); pick(e.dataTransfer.files[0]) }}>
          <ImagePlus size={30} strokeWidth={1.6} aria-hidden="true" />
          <span style={{ fontSize: 17, fontWeight: 500 }}>Choose a diagram or photo</span>
          <span className="muted" style={{ fontSize: 14 }}>Or drop or paste one here. Then drag boxes over the labels you want to learn.</span>
          <input type="file" accept="image/*" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
        </label>
      ) : (
        <>
          <p className="muted" style={{ margin: 0, fontSize: 14 }}>Drag over each label to hide it. Tap a box to select it, then Delete to remove it. Each box becomes its own card.</p>
          <div className="io-stage" ref={box} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { start.current = undefined; setDraft(undefined) }}>
            <img src={pic.url} alt="Your picture" draggable={false} />
            {masks.map((m, i) => (
              <button key={i} data-mask="1" className={`io-mask${sel === i ? ' sel' : ''}`} aria-label={`Box ${i + 1}${sel === i ? ', selected' : ''}`} style={{ left: `${m.x}%`, top: `${m.y}%`, width: `${m.w}%`, height: `${m.h}%` }} onClick={() => setSel(sel === i ? undefined : i)}>{i + 1}</button>
            ))}
            {draft && <span className="io-mask draft" style={{ left: `${draft.x}%`, top: `${draft.y}%`, width: `${draft.w}%`, height: `${draft.h}%` }} />}
          </div>
          <div className="row io-tools">
            <span className="muted" style={{ fontSize: 14, flex: 1 }}>{masks.length} {masks.length === 1 ? 'box' : 'boxes'}</span>
            {sel !== undefined && <button className="pill btn-soft" onClick={() => { setMasks((ms) => ms.filter((_, i) => i !== sel)); setSel(undefined) }}><Trash2 size={16} /> Remove box</button>}
            <button className="pill btn-soft" disabled={!masks.length} onClick={() => setMasks((ms) => ms.slice(0, -1))}><Undo2 size={16} /> Undo box</button>
            <button className="pill btn-soft" onClick={() => { setPic(undefined); setMasks([]) }}>Change picture</button>
          </div>
          <section className="card io-form">
            <label><span className="muted">Title shown on each card (optional)</span><input value={header} maxLength={120} onChange={(e) => setHeader(e.target.value)} placeholder="Brachial plexus" /></label>
            <label><span className="muted">Deck</span><input value={deck} maxLength={120} onChange={(e) => setDeck(e.target.value)} /></label>
            <button className="btn btn-primary" disabled={!masks.length} onClick={save}>{masks.length ? `Make ${masks.length} ${masks.length === 1 ? 'card' : 'cards'}` : 'Draw a box first'}</button>
          </section>
        </>
      )}
      {note && <p role="status" className="muted" style={{ margin: 0, fontSize: 14 }}>{note}</p>}
    </main>
  )
}
