import { useEffect, useRef } from 'react'

/** Write your answer by hand (Apple Pencil, finger or mouse) before revealing. Line width follows pen pressure. */
export default function ScribblePad() {
  const ref = useRef<HTMLCanvasElement>(null)
  const last = useRef<{ x: number; y: number } | null>(null)
  useEffect(() => {
    const c = ref.current!
    const fit = () => { const r = c.getBoundingClientRect(), dpr = devicePixelRatio || 1; c.width = r.width * dpr; c.height = r.height * dpr; c.getContext('2d')!.scale(dpr, dpr) }
    fit()
    addEventListener('resize', fit)
    return () => removeEventListener('resize', fit)
  }, [])
  const pt = (e: React.PointerEvent) => { const r = ref.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top } }
  const draw = (e: React.PointerEvent) => {
    if (!last.current) return
    const g = ref.current!.getContext('2d')!, p = pt(e)
    g.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--text').trim() || '#111'
    g.lineWidth = 1.5 + (e.pressure || 0.5) * 3.5; g.lineCap = 'round'; g.lineJoin = 'round'
    g.beginPath(); g.moveTo(last.current.x, last.current.y); g.lineTo(p.x, p.y); g.stroke()
    last.current = p
  }
  return (
    <div style={{ position: 'relative' }}>
      <canvas ref={ref} aria-label="Scribble your answer" role="img"
        onPointerDown={(e) => { (e.target as Element).setPointerCapture(e.pointerId); last.current = pt(e) }}
        onPointerMove={draw} onPointerUp={() => { last.current = null }} onPointerCancel={() => { last.current = null }}
        style={{ width: '100%', height: 170, borderRadius: 20, border: '1.5px dashed var(--line)', background: 'var(--card)', touchAction: 'none', display: 'block' }} />
      <button className="pill" style={{ position: 'absolute', right: 10, top: 10, background: 'var(--soft)', padding: '6px 12px', minHeight: 32, fontSize: 13 }}
        onClick={() => { const c = ref.current!; c.getContext('2d')!.clearRect(0, 0, c.width, c.height) }}>Clear</button>
    </div>
  )
}
