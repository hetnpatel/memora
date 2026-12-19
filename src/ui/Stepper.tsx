import { useEffect, useState } from 'react'

/** A number control with roomy − and + buttons. Typing is free; the value is checked when you leave the field or press Enter. */
export default function Stepper({ label, value, min, max, step = 1, set, format }: { label: string; value: number; min: number; max: number; step?: number; set: (n: number) => void; format?: (n: number) => string }) {
  const show = (n: number) => (format ? format(n) : String(n))
  const [draft, setDraft] = useState(show(value))
  useEffect(() => { setDraft(show(value)) }, [value]) // eslint-disable-line react-hooks/exhaustive-deps
  const fix = (n: number) => +Math.min(max, Math.max(min, Math.round(n / step) * step)).toFixed(step < 1 ? 2 : 0)
  const commit = () => { const n = Number(draft); if (draft.trim() !== '' && Number.isFinite(n)) { const v = fix(n); set(v); setDraft(show(v)) } else setDraft(show(value)) }
  return (
    <div className="row" style={{ justifyContent: 'space-between', gap: 12 }}>
      <span>{label}</span>
      <span className="stepper" role="group" aria-label={label}>
        <button type="button" aria-label={`Decrease ${label}`} disabled={value <= min} onClick={() => set(fix(value - step))}>−</button>
        <input inputMode="decimal" aria-label={label} value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commit() } }} />
        <button type="button" aria-label={`Increase ${label}`} disabled={value >= max} onClick={() => set(fix(value + step))}>+</button>
      </span>
    </div>
  )
}
