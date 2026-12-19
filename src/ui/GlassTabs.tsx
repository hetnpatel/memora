import { Fragment, useId } from 'react'

export type GlassTab = { id: string; label: string; Icon?: () => React.JSX.Element; tint: string }

/**
 * Glass segmented control: real radio buttons (arrow keys move between them) under a glass bar,
 * with a glider that slides to the chosen option and takes on that option's tint.
 */
export default function GlassTabs({ tabs, value, onChange, label, className = '', vertical = false }: { tabs: GlassTab[]; value: string; onChange: (id: string) => void; label: string; className?: string; vertical?: boolean }) {
  const name = useId()
  const i = Math.max(0, tabs.findIndex((t) => t.id === value))
  return (
    <div className={`glass-radio-group${vertical ? ' vertical' : ''} ${className}`} role="radiogroup" aria-label={label} aria-orientation={vertical ? 'vertical' : 'horizontal'}
      style={{ '--n': tabs.length, '--i': i, '--tint': tabs[i]?.tint ?? 'var(--accent)' } as React.CSSProperties}>
      {tabs.map((t) => (
        <Fragment key={t.id}>
          <input type="radio" className="sr-only" name={name} id={`${name}-${t.id}`} checked={t.id === value} onChange={() => onChange(t.id)} />
          <label htmlFor={`${name}-${t.id}`}>{t.Icon && <t.Icon />}<span>{t.label}</span></label>
        </Fragment>
      ))}
      <div className="glass-glider" aria-hidden="true" />
    </div>
  )
}
