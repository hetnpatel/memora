/** Small chart previews for tile headers: a progress ring and a sparkline. Both draw themselves in. */
export function MiniRing({ value, label, size = 40, title }: { value: number; label?: string; size?: number; title: string }) {
  const v = Math.max(0, Math.min(1, value || 0)), r = 15, c = 2 * Math.PI * r
  return (
    <svg className="mini-ring" width={size} height={size} viewBox="0 0 40 40" role="img" aria-label={title}>
      <title>{title}</title>
      <circle cx="20" cy="20" r={r} fill="none" stroke="var(--soft)" strokeWidth="5" />
      <circle className="mr-arc" cx="20" cy="20" r={r} fill="none" stroke="var(--accent)" strokeWidth="5" strokeLinecap="round" strokeDasharray={`${c * v} ${c}`} transform="rotate(-90 20 20)" style={{ ['--len' as string]: `${c * v}` }} />
      {label && <text x="20" y="23.5" textAnchor="middle" fontSize="10" fontWeight="600" fill="currentColor" fontFamily="inherit">{label}</text>}
    </svg>
  )
}

export function Spark({ values, width = 84, height = 30, title }: { values: number[]; width?: number; height?: number; title: string }) {
  const vs = values.length ? values : [0], max = Math.max(...vs), min = Math.min(...vs), span = max - min || 1
  const pts = vs.map((v, i) => [vs.length === 1 ? width / 2 : (i * (width - 6)) / (vs.length - 1) + 3, height - 4 - ((v - min) / span) * (height - 8)])
  const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ')
  const last = pts[pts.length - 1]
  return (
    <svg className="spark" width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={title}>
      <title>{title}</title>
      <path d={`${d} L${last[0].toFixed(1)} ${height} L${pts[0][0].toFixed(1)} ${height} Z`} fill="color-mix(in srgb, var(--accent) 18%, transparent)" stroke="none" className="sp-area" />
      <path d={d} fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" pathLength={1} className="sp-path" />
      <circle cx={last[0]} cy={last[1]} r="2.8" fill="var(--accent)" className="sp-dot" />
    </svg>
  )
}
