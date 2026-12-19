import { useEffect, useRef, useState } from 'react'
import Logo from './Logo'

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

/** The mark starts large and spirals inward until it settles into the logo, then the app fades in. Once per visit. */
export function Splash() {
  const [stage, setStage] = useState<'in' | 'out' | 'done'>(() => { try { return !sessionStorage.getItem('splash') && !reduced() ? 'in' : 'done' } catch { return 'done' } })
  useEffect(() => {
    if (stage === 'done') return
    try { sessionStorage.setItem('splash', '1') } catch { /* ignore */ }
    const root = document.documentElement
    const a = setTimeout(() => { setStage('out'); root.classList.add('revealing') }, 1900)
    const b = setTimeout(() => setStage('done'), 2400)
    const c = setTimeout(() => root.classList.remove('revealing'), 2750)
    return () => { clearTimeout(a); clearTimeout(b); clearTimeout(c) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  if (stage === 'done') return null
  return <div className={`splash${stage === 'out' ? ' leaving' : ''}`} aria-hidden="true"><div className="splash-mark"><span className="splash-logo"><Logo size={104} /></span><span className="splash-word">Memora</span></div></div>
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
