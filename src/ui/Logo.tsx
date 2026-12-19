/** Memora's folded-spiral mark. `animate` unfolds each fold in turn (used by the opening animation). */
const FOLDS: [string, string][] = [
  ['M33 56.5L33.00 22.50A34 34 0 0 1 67.00 56.50Z', '#F3EDE2'], ['M46 56.5L67.00 56.50A21 21 0 0 1 46.00 77.50Z', '#FF9F1C'],
  ['M46 64.5L46.00 77.50A13 13 0 0 1 33.00 64.50Z', '#C66A0A'], ['M41 64.5L33.00 64.50A8 8 0 0 1 41.00 56.50Z', '#F3EDE2'],
  ['M41 61.5L41.00 56.50A5 5 0 0 1 46.00 61.50Z', '#FF9F1C'], ['M43 61.5L46.00 61.50A3 3 0 0 1 43.00 64.50Z', '#C66A0A'],
]
export default function Logo({ size = 32, animate = false }: { size?: number; animate?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" className={animate ? 'logo-anim' : undefined} style={{ flex: 'none', display: 'block' }}>
      <rect width="100" height="100" rx="22.5" fill="#121317" className="logo-tile" />
      <g transform="translate(50 50) scale(1.18) translate(-50 -50)">
        {FOLDS.map(([d, fill], i) => <path key={i} d={d} fill={fill} className="logo-fold" style={{ animationDelay: `${120 + i * 85}ms`, transformOrigin: '45px 60px' }} />)}
      </g>
    </svg>
  )
}
