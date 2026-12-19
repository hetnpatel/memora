import { useEffect, useRef, useState } from 'react'
import { go, type Settings } from '../settings'
import { addCard } from '../core/study'
import { IGear, IOrbit } from './Icons'

const S = { width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true }
const IBolt = () => <svg {...S}><path d="M13 2L4 14h7l-1 8 9-12h-7z" /></svg>
const IBook = () => <svg {...S}><path d="M4 5a2 2 0 012-2h13v16H6a2 2 0 00-2 2z" /><path d="M4 21V5" /></svg>
const ISearch = () => <svg {...S}><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
const IAdd = () => <svg {...S}><path d="M12 5v14M5 12h14" /></svg>
const IFilter = () => <svg {...S}><path d="M4 5h16l-6 8v6l-4-2v-4z" /></svg>
const ITimer = () => <svg {...S}><circle cx="12" cy="13" r="8" /><path d="M12 9v4l2 2M9 2h6" /></svg>
const IUpload = () => <svg {...S}><path d="M12 15V4M7 9l5-5 5 5M5 20h14" /></svg>
const IBack = () => <svg {...S}><path d="M15 6l-6 6 6 6" /></svg>
const IClose = () => <svg {...S}><path d="M6 6l12 12M18 6L6 18" /></svg>
const IMore = () => <svg {...S}><circle cx="5" cy="12" r="1.4" fill="currentColor" /><circle cx="12" cy="12" r="1.4" fill="currentColor" /><circle cx="19" cy="12" r="1.4" fill="currentColor" /></svg>

type View = 'closed' | 'menu' | 'quick' | 'study'
type Item = { label: string; aria?: string; Icon: () => React.JSX.Element; act: () => void; big?: string }

/** One pill: "Start focus block | ⋯". The ⋯ morphs the whole pill into actions, and Quick/Study morph again into their options. */
export default function SplitPill({ settings, onStart }: { settings: Settings; onStart: () => void }) {
  const [view, setView] = useState<View>('closed')
  const [adding, setAdding] = useState(false)
  const [front, setFront] = useState('')
  const [back, setBack] = useState('')
  const [toast, setToast] = useState<string>()
  const toggle = useRef<HTMLButtonElement>(null)
  const open = view !== 'closed'

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (adding) setAdding(false)
      else if (view === 'quick' || view === 'study') setView('menu')
      else if (view === 'menu') { setView('closed'); toggle.current?.focus() }
    }
    addEventListener('keydown', k)
    return () => removeEventListener('keydown', k)
  }, [view, adding])

  const nav = (to: string) => { setView('closed'); go(to) }
  const items: Record<Exclude<View, 'closed'>, Item[]> = {
    menu: [
      { label: 'Quick', aria: 'Quick session', Icon: IBolt, act: () => setView('quick') },
      { label: 'Study', aria: 'Study options', Icon: IBook, act: () => setView('study') },
      { label: 'Insights', Icon: IOrbit, act: () => nav('/insights') },
      { label: 'Browse', Icon: ISearch, act: () => nav('/browse') },
      { label: 'Settings', Icon: IGear, act: () => nav('/settings') },
    ],
    quick: [2, 5, 10].map((m) => ({ label: 'min', big: String(m), aria: `${m}-minute session`, Icon: IBolt, act: () => nav(`/review?mode=${settings.mode}&min=${m}`) })),
    study: [
      { label: 'Add', aria: 'Quick add a card', Icon: IAdd, act: () => { setView('closed'); setAdding(true) } },
      { label: 'Custom', aria: 'Custom study', Icon: IFilter, act: () => nav('/custom') },
      { label: 'Exam', aria: 'Exam mode', Icon: ITimer, act: () => nav('/exam') },
      { label: 'Import', aria: 'Import a deck', Icon: IUpload, act: () => nav('/import') },
    ],
  }

  // Liquid-glass highlight: follows the pointer (mouse hover or a finger sliding) on a spring, stretching with speed,
  // shimmering as it travels, and morphing the icon it carries from the last button's into the next one's.
  const pill = useRef<HTMLDivElement>(null), glider = useRef<HTMLSpanElement>(null), downEl = useRef<HTMLElement | null>(null)
  const hot = useRef<HTMLElement | null>(null)
  const sp = useRef({ x: 0, y: 0, w: 0, h: 0, fx: 0, fy: 0, fw: 0, fh: 0, tx: 0, ty: 0, tw: 0, th: 0, t0: 0, raf: 0, shown: false })
  const itemAt = (x: number, y: number) => (document.elementFromPoint(x, y) as HTMLElement | null)?.closest<HTMLElement>('[data-glide]') ?? null
  const icons = () => Array.from(glider.current?.querySelectorAll<HTMLElement>('.glide-ico') ?? [])
  const DUR = 340
  const calm = useRef(typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches)
  const ease = (k: number) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2) // ease-in-out cubic: calm start and settle
  const frame = (now: number) => {
    const s = sp.current, g = glider.current
    if (!g) return
    const k = calm.current ? 1 : Math.min(1, (now - s.t0) / DUR), e = ease(k)
    s.x = s.fx + (s.tx - s.fx) * e; s.y = s.fy + (s.ty - s.fy) * e; s.w = s.fw + (s.tw - s.fw) * e; s.h = s.fh + (s.th - s.fh) * e
    g.style.transform = `translate3d(${s.x}px, ${s.y}px, 0)`
    g.style.width = `${s.w}px`; g.style.height = `${s.h}px`
    g.style.setProperty('--sh', (e * 100).toFixed(1)); g.style.setProperty('--spd', (Math.sin(Math.PI * k) * 0.5).toFixed(3))
    const [ia, ib] = icons()
    if (ia && ib) {
      ia.style.opacity = String(1 - e); ia.style.transform = `translate3d(-50%, -2px, 0) scale(${1.12 - 0.3 * e})`; ia.style.filter = `blur(${2 * e}px)`
      ib.style.opacity = String(e); ib.style.transform = `translate3d(-50%, -2px, 0) scale(${0.82 + 0.3 * e})`; ib.style.filter = `blur(${2 * (1 - e)}px)`
    }
    s.raf = k < 1 ? requestAnimationFrame(frame) : 0
  }
  const moveTo = (el: HTMLElement | null) => {
    const p = pill.current, g = glider.current, s = sp.current
    if (!p || !g || !el || !p.contains(el)) return
    const a = p.getBoundingClientRect(), r = el.getBoundingClientRect()
    const tx = r.left - a.left, ty = r.top - a.top
    if (!s.shown) { s.x = tx; s.y = ty; s.w = r.width; s.h = r.height; s.shown = true; g.style.opacity = '1' }
    if (hot.current !== el) {
      const [ia, ib] = icons()
      ia.innerHTML = hot.current ? ib.innerHTML : ''; ia.style.top = ib.style.top
      const ico = el.classList.contains('split-item') ? el.querySelector<HTMLElement | SVGElement>(':scope > svg, :scope > strong') : null
      ib.innerHTML = ico ? ico.outerHTML : ''
      if (ico) ib.style.top = `${ico.getBoundingClientRect().top - r.top}px`
      hot.current?.classList.remove('hot'); el.classList.add('hot'); hot.current = el
      // Start the glide from wherever the bubble is right now, so a quick change of mind stays smooth.
      Object.assign(s, { fx: s.x, fy: s.y, fw: s.w, fh: s.h, tx, ty, tw: r.width, th: r.height, t0: performance.now() })
    } else Object.assign(s, { tx, ty, tw: r.width, th: r.height })
    p.classList.add('gliding')
    if (!s.raf) s.raf = requestAnimationFrame(frame)
  }
  const hide = () => {
    const s = sp.current
    s.shown = false
    if (glider.current) glider.current.style.opacity = '0'
    hot.current?.classList.remove('hot'); hot.current = null; pill.current?.classList.remove('gliding')
  }
  const glide = (e: React.PointerEvent) => { if (e.pointerType !== 'mouse' && e.buttons === 0 && e.type === 'pointermove') return; moveTo(itemAt(e.clientX, e.clientY)) }
  // A finger dragged from one button and lifted on another picks the one under it.
  const release = (e: React.PointerEvent) => {
    const el = itemAt(e.clientX, e.clientY)
    if (e.pointerType !== 'mouse') setTimeout(hide, 260)
    if (el && downEl.current && el !== downEl.current) el.click()
    downEl.current = null
  }
  useEffect(() => () => cancelAnimationFrame(sp.current.raf), [])
  useEffect(() => { hide() }, [view])

  return (
    <>
      {open && <div className="more-scrim" style={{ zIndex: 20 }} onClick={() => setView('closed')} aria-hidden="true" />}
      <div ref={pill} className={`split-pill${open ? ' open' : ''}`} role={open ? 'toolbar' : undefined} aria-label={open ? 'More actions' : undefined}
        onPointerMove={glide} onPointerDown={(e) => { downEl.current = itemAt(e.clientX, e.clientY); glide(e) }} onPointerUp={release} onPointerLeave={(e) => e.pointerType === 'mouse' && hide()} onFocus={(e) => moveTo(e.target as HTMLElement)} onBlur={(e) => { if (!pill.current?.contains(e.relatedTarget as Node | null)) hide() }}>
        <span ref={glider} className="split-glider" aria-hidden="true"><span className="glide-ico" /><span className="glide-ico" /></span>
        {!open ? (
          <button data-glide className="split-main" onClick={onStart}>Start {settings.focusMin}-min focus block</button>
        ) : (
          <div className="split-items" key={view}>
            {view !== 'menu' && <button data-glide className="split-item" aria-label="Back" onClick={() => setView('menu')} style={{ animationDelay: '0ms' }}><IBack /><span>Back</span></button>}
            {items[view].map((it, i) => (
              <button data-glide key={it.aria ?? it.label} className="split-item" aria-label={it.aria ?? it.label} onClick={it.act} style={{ animationDelay: `${30 + i * 35}ms` }}>
                {it.big ? <strong>{it.big}</strong> : <it.Icon />}<span>{it.label}</span>
              </button>
            ))}
          </div>
        )}
        <span className="split-divider" aria-hidden="true" />
        <button data-glide ref={toggle} className="split-toggle" aria-label={open ? 'Close' : 'More'} aria-expanded={open} onClick={() => setView(open ? 'closed' : 'menu')}>
          <span className="split-icon"><span className="ico-dots"><IMore /></span><span className="ico-x"><IClose /></span></span>
        </button>
      </div>

      {adding && (
        <div className="more-scrim" style={{ zIndex: 35, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }} onClick={(e) => e.target === e.currentTarget && setAdding(false)}>
          <form role="dialog" aria-label="Quick add a card" className="card" style={{ width: '100%', maxWidth: 560, borderRadius: '28px 28px 0 0', padding: 22, display: 'flex', flexDirection: 'column', gap: 12 }}
            onSubmit={async (e) => { e.preventDefault(); if (!front.trim()) return; await addCard(front.trim(), back.trim()); setFront(''); setBack(''); setAdding(false); setToast('Added to My cards'); setTimeout(() => setToast(undefined), 2200) }}>
            <h2 style={{ margin: 0, fontSize: 20, fontWeight: 500 }}>Quick add</h2>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}><span className="muted" style={{ fontSize: 13 }}>Front</span>
              <textarea required autoFocus rows={2} value={front} onChange={(e) => setFront(e.target.value)} placeholder="Pathoma ch. 4: what causes nutmeg liver?" style={{ padding: 12, borderRadius: 14, border: '1px solid var(--line)', background: 'var(--soft)', fontSize: 16, resize: 'vertical' }} /></label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}><span className="muted" style={{ fontSize: 13 }}>Back</span>
              <textarea rows={2} value={back} onChange={(e) => setBack(e.target.value)} placeholder="Right heart failure (congestion)" style={{ padding: 12, borderRadius: 14, border: '1px solid var(--line)', background: 'var(--soft)', fontSize: 16, resize: 'vertical' }} /></label>
            <div className="row">
              <button type="button" className="btn btn-soft" style={{ flex: 1, background: 'var(--soft)' }} onClick={() => setAdding(false)}>Cancel</button>
              <button className="btn btn-primary" style={{ flex: 1 }}>Add card</button>
            </div>
          </form>
        </div>
      )}
      {toast && <p role="status" className="glass pill toast">{toast}</p>}
    </>
  )
}
