import { useEffect, useRef, useState } from 'react'

export const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** Rolls a number up from `from` to `to` like an odometer. */
export function CountUp({ from, to, ms = 900 }: { from: number; to: number; ms?: number }) {
  const [v, setV] = useState(reduced() ? to : from)
  useEffect(() => {
    if (reduced() || from === to) { setV(to); return }
    let raf = 0; const t0 = performance.now()
    const step = (t: number) => { const k = Math.min(1, (t - t0) / ms); setV(Math.round(from + (to - from) * (1 - (1 - k) ** 3))); if (k < 1) raf = requestAnimationFrame(step) }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [from, to, ms])
  return <>{v}</>
}

// The logo's spiral (its six folds), then eight more quarter turns that each shrink by the golden ratio,
// so the line keeps tightening toward the center before the folds fill in.
const SPIRAL = (() => {
  let d = 'M33 22.5A34 34 0 0 1 67 56.5A21 21 0 0 1 46 77.5A13 13 0 0 1 33 64.5A8 8 0 0 1 41 56.5A5 5 0 0 1 46 61.5A3 3 0 0 1 43 64.5'
  let x = 43, y = 64.5, dx = -1, dy = 0, r = 3
  for (let k = 0; k < 8; k++) {
    r /= 1.618
    const nx = -dy, ny = dx // turn right (clockwise on screen)
    x += r * (dx + nx); y += r * (dy + ny); dx = nx; dy = ny
    d += `A${r.toFixed(3)} ${r.toFixed(3)} 0 0 1 ${x.toFixed(3)} ${y.toFixed(3)}`
  }
  return d
})()
const SPLASH_FOLDS: [string, string][] = [
  ['M33 56.5L33.00 22.50A34 34 0 0 1 67.00 56.50Z', '#F3EDE2'], ['M46 56.5L67.00 56.50A21 21 0 0 1 46.00 77.50Z', '#FF9F1C'],
  ['M46 64.5L46.00 77.50A13 13 0 0 1 33.00 64.50Z', '#C66A0A'], ['M41 64.5L33.00 64.50A8 8 0 0 1 41.00 56.50Z', '#F3EDE2'],
  ['M41 61.5L41.00 56.50A5 5 0 0 1 46.00 61.50Z', '#FF9F1C'], ['M43 61.5L46.00 61.50A3 3 0 0 1 43.00 64.50Z', '#C66A0A'],
]

/**
 * Opening: a faint line sketches the spiral, a bright glowing pass follows it and keeps winding smaller and
 * smaller toward the center, then the folds fill in, the tile appears, and the app fades in. Once per visit.
 */
export function Splash() {
  const [stage, setStage] = useState<'in' | 'out' | 'done'>(() => { try { return !sessionStorage.getItem('splash') && !reduced() ? 'in' : 'done' } catch { return 'done' } })
  useEffect(() => {
    if (stage === 'done') return
    try { sessionStorage.setItem('splash', '1') } catch { /* ignore */ }
    const root = document.documentElement
    const a = setTimeout(() => { setStage('out'); root.classList.add('revealing') }, 2900)
    const b = setTimeout(() => setStage('done'), 3450)
    const c = setTimeout(() => root.classList.remove('revealing'), 3800)
    return () => { clearTimeout(a); clearTimeout(b); clearTimeout(c) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  if (stage === 'done') return null
  return (
    <div className={`splash${stage === 'out' ? ' leaving' : ''}`} aria-hidden="true">
      <div className="splash-mark">
        <svg className="splash-svg" width="112" height="112" viewBox="0 0 100 100">
          <rect className="sp-tile" width="100" height="100" rx="22.5" fill="#121317" />
          <g transform="translate(50 50) scale(1.18) translate(-50 -50)">
            {SPLASH_FOLDS.map(([d, fill], i) => <path key={i} className="sp-fold" d={d} fill={fill} style={{ animationDelay: `${1620 + i * 75}ms` }} />)}
            <path className="sp-line faint" pathLength={1} d={SPIRAL} />
            <path className="sp-line bright" pathLength={1} d={SPIRAL} />
          </g>
        </svg>
        <span className="splash-word">Memora</span>
      </div>
    </div>
  )
}

/** A quiet landscape for "all caught up": hills, a drifting cloud, and the sun by day or the moon and stars at night. */
export function CalmScene({ size = 220 }: { size?: number }) {
  const night = ['evening', 'night'].includes(document.documentElement.dataset.daypart ?? '')
  return (
    <svg className="calm-scene" width={size} height={size * 0.62} viewBox="0 0 220 136" aria-hidden="true">
      <defs><clipPath id="cs-clip"><rect width="220" height="136" rx="28" /></clipPath></defs>
      <g clipPath="url(#cs-clip)">
        <rect width="220" height="136" fill={night ? '#1D2130' : 'color-mix(in srgb, var(--accent) 14%, #F7F4EE)'} />
        {night && [[30, 24], [62, 14], [150, 20], [186, 36], [118, 34], [200, 12]].map(([x, y], i) => <circle key={i} className="cs-star" cx={x} cy={y} r={1.3} fill="#F3EDE2" style={{ animationDelay: `${i * 0.6}s` }} />)}
        <circle className="cs-orb" cx="158" cy="44" r="17" fill={night ? '#F3EDE2' : 'var(--accent)'} />
        {night && <circle cx="165" cy="39" r="15" fill="#1D2130" />}
        <g className="cs-cloud" fill={night ? 'rgba(243,237,226,.16)' : 'rgba(255,255,255,.85)'}><ellipse cx="60" cy="40" rx="20" ry="8" /><ellipse cx="74" cy="35" rx="13" ry="9" /></g>
        <path d="M0 98 C40 76 78 80 112 94 S180 84 220 92 V136 H0Z" fill={night ? '#2A3042' : 'color-mix(in srgb, var(--accent) 30%, #E9E2D3)'} />
        <path d="M0 112 C46 98 96 104 140 114 S196 108 220 112 V136 H0Z" fill={night ? '#353C52' : 'color-mix(in srgb, var(--accent) 48%, #DCCFB8)'} />
      </g>
    </svg>
  )
}

/** Focus timer as a ring with a glowing tip; pulses in the last minute. */
export function TimerRing({ progress, label, urgent, tint = 'var(--accent)' }: { progress: number; label: string; urgent: boolean; tint?: string }) {
  const r = 15, c = 2 * Math.PI * r, p = Math.min(1, Math.max(0, progress))
  const a = -Math.PI / 2 + p * 2 * Math.PI
  return (
    <span className={`pill glass timer${urgent ? ' pulse' : ''}`} style={{ padding: '6px 14px 6px 6px', gap: 8 }}>
      <svg width="36" height="36" viewBox="0 0 36 36" aria-hidden="true">
        <circle cx="18" cy="18" r={r} fill="none" stroke="var(--line)" strokeWidth="3.5" />
        <circle cx="18" cy="18" r={r} fill="none" stroke={tint} strokeWidth="3.5" strokeLinecap="round" strokeDasharray={`${c * p} ${c}`} transform="rotate(-90 18 18)" />
        <circle cx={18 + r * Math.cos(a)} cy={18 + r * Math.sin(a)} r="3.2" fill={tint} className="tip" />
      </svg>
      <span style={{ fontWeight: 500 }}><Roll text={label} /></span>
    </span>
  )
}

/** Small line illustrations for empty states. */
export function EmptyArt({ kind }: { kind: 'done' | 'search' | 'friends' }) {
  const s = { fill: 'none', stroke: 'currentColor', strokeWidth: 2.2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
  return (
    <svg width="120" height="96" viewBox="0 0 120 96" aria-hidden="true" style={{ color: 'var(--muted)' }}>
      {kind === 'done' && <><circle cx="60" cy="48" r="30" {...s} stroke="var(--accent)" /><path d="M46 49l10 10 19-21" {...s} stroke="var(--accent)" strokeWidth={4} className="draw" /><path d="M20 22l4 4M100 20l-4 5M98 76l-5-3M22 74l5-4" {...s} /></>}
      {kind === 'search' && <><circle cx="52" cy="42" r="22" {...s} /><path d="M68 58l18 18" {...s} strokeWidth={4} /><path d="M47 36a6 6 0 1110 5c-3 2-4 3-4 6M53 53v1" {...s} stroke="var(--accent)" /></>}
      {kind === 'friends' && <><circle cx="44" cy="40" r="12" {...s} /><circle cx="78" cy="40" r="12" {...s} stroke="var(--accent)" /><path d="M24 78c3-12 11-18 20-18s17 6 20 18M58 78c3-12 11-18 20-18s17 6 20 18" {...s} /></>}
    </svg>
  )
}

/** A number that glides to its new value whenever it changes. */
export function Num({ value, ms = 600 }: { value: number; ms?: number }) {
  const prev = useRef(value)
  const from = prev.current
  useEffect(() => { prev.current = value }, [value])
  return <CountUp from={from} to={value} ms={ms} />
}

/** Text whose changed digits roll in (timer, counts); unchanged characters stay still. */
export function Roll({ text }: { text: string }) {
  return <span className="roll"><span className="sr-only">{text}</span>{text.split('').map((ch, i) => <span key={`${i}:${ch}`} aria-hidden="true" className={/\d/.test(ch) ? 'roll-d' : undefined}>{ch}</span>)}</span>
}

/** Tilts its card a few degrees toward the pointer, or with the phone's motion where the browser allows it. */
export function Tilt({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  const el = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const d = el.current
    if (!d || reduced()) return
    let tx = 0, ty = 0, x = 0, y = 0, raf = 0
    const loop = () => {
      x += (tx - x) * 0.12; y += (ty - y) * 0.12
      d.style.transform = `perspective(1100px) rotateX(${y.toFixed(2)}deg) rotateY(${x.toFixed(2)}deg)`
      raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.01 ? requestAnimationFrame(loop) : 0
    }
    const kick = () => { if (!raf) raf = requestAnimationFrame(loop) }
    const move = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      const r = d.getBoundingClientRect()
      tx = ((e.clientX - r.left) / r.width - 0.5) * 6; ty = -((e.clientY - r.top) / r.height - 0.5) * 5; kick()
    }
    const leave = () => { tx = 0; ty = 0; kick() }
    // Ignore tiny sensor jitter so the animation can rest (saves battery).
    const orient = (e: DeviceOrientationEvent) => {
      if (e.gamma == null || e.beta == null) return
      const nx = Math.max(-4, Math.min(4, e.gamma / 8)), ny = Math.max(-4, Math.min(4, (45 - e.beta) / 10))
      if (Math.abs(nx - tx) < 0.3 && Math.abs(ny - ty) < 0.3) return
      tx = nx; ty = ny; kick()
    }
    d.addEventListener('pointermove', move); d.addEventListener('pointerleave', leave)
    addEventListener('deviceorientation', orient)
    return () => { cancelAnimationFrame(raf); d.removeEventListener('pointermove', move); d.removeEventListener('pointerleave', leave); removeEventListener('deviceorientation', orient) }
  }, [])
  return <div ref={el} style={{ flex: 1, minHeight: 0, display: 'flex', willChange: 'transform', ...style }}>{children}</div>
}

/** Placeholder card with a soft shimmer while the next card loads. */
export function SkeletonCard() {
  return (
    <section className="card skeleton" aria-busy="true" aria-label="Loading card" style={{ flex: 1, borderRadius: 32, padding: 26, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 14 }}>
      <span style={{ width: '72%', height: 26 }} /><span style={{ width: '58%', height: 26 }} /><span style={{ width: '40%', height: 26 }} />
    </section>
  )
}
