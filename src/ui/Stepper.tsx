/** A number control with roomy − and + buttons instead of the browser's cramped spinner arrows. */
export default function Stepper({ label, value, min, max, step = 1, set, format }: { label: string; value: number; min: number; max: number; step?: number; set: (n: number) => void; format?: (n: number) => string }) {
  const clamp = (n: number) => Math.min(max, Math.max(min, Math.round(n / step) * step))
  const fix = (n: number) => +clamp(n).toFixed(step < 1 ? 2 : 0)
  return (
    <div className="row" style={{ justifyContent: 'space-between', gap: 12 }}>
      <span>{label}</span>
      <span className="stepper" role="group" aria-label={label}>
        <button type="button" aria-label={`Decrease ${label}`} disabled={value <= min} onClick={() => set(fix(value - step))}>−</button>
        <input inputMode="decimal" aria-label={label} value={format ? format(value) : value} onChange={(e) => { const n = Number(e.target.value); if (Number.isFinite(n)) set(fix(n)) }} />
        <button type="button" aria-label={`Increase ${label}`} disabled={value >= max} onClick={() => set(fix(value + step))}>+</button>
      </span>
    </div>
  )
}
