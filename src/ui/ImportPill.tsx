import { useEffect, useState } from 'react'
import { clearImport, importState, onImport, type ImportState } from '../core/importer'
import { go } from '../settings'

/** While a deck imports, a small pill follows you around the app. Hidden on the Import page and while studying. */
export default function ImportPill({ path }: { path: string }) {
  const [st, setSt] = useState<ImportState | undefined>(importState)
  useEffect(() => onImport(setSt), [])
  useEffect(() => { if (!st?.done) return; const t = setTimeout(clearImport, 9000); return () => clearTimeout(t) }, [st?.done])
  if (!st || path === '/import' || path === '/review' || st.error) return null
  const pct = Math.round(st.p * 100), r = 9, c = 2 * Math.PI * r
  return (
    <button className="import-pill" onClick={() => go(st.done ? '/review' : '/import')} aria-label={st.done ? `${st.name} imported. Start studying` : `Importing ${st.name}, ${pct}%`}>
      <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r={r} fill="none" stroke="currentColor" strokeOpacity=".15" strokeWidth="3" />
        <circle cx="12" cy="12" r={r} fill="none" stroke="var(--accent)" strokeWidth="3" strokeLinecap="round" strokeDasharray={`${c * st.p} ${c}`} transform="rotate(-90 12 12)" style={{ transition: 'stroke-dasharray .4s' }} />
      </svg>
      <span>{st.done ? <><b>{st.name}</b> imported · Study</> : st.ready ? <><b>{st.written?.toLocaleString()}</b> cards ready · {pct}%</> : <>Importing <b>{st.name}</b> · {pct}%</>}</span>
    </button>
  )
}
