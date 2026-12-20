import { topicColor } from '../ui/topic'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { X } from 'lucide-react'
import { loadCard, type CardView } from '../core/cardview'
import { scaleFor, setScale, faceFor, setFace, type Face, skinFor, setSkin, type Skin } from '../core/textscale'
import { interleave } from '../core/scheduler'
import { topicOf } from '../core/insights'
import { Roll, SkeletonCard } from '../ui/motion'
import { BookOpen, FastForward, Flag, Focus, Shuffle } from 'lucide-react'
import SoundButton, { SOUND_ORDER } from '../ui/SoundButton'
import { keysBlocked } from '../ui/keys'
import type { Why } from '../core/db'
import { LeechSheet, RelatedSheet } from './ReviewSheets'
import type { CardRow, Rating } from '../core/db'
import { usePomodoro } from '../core/pomodoro'
import { buildQueue, grade, previewIntervals, undoRev } from '../core/scheduler'
import { bumpNewToday, todayStats } from '../core/stats'
import { stopListening, stopSpeech } from '../core/speech'
import { db } from '../core/db'
import { go, type Mode, type Settings } from '../settings'
import { unsyncReview } from '../core/sync'
import { drillKeys } from '../drill'
import { ISearch, IUndo, IX } from '../ui/Icons'
import { DoneCheck, TimerRing } from '../ui/motion'
import { cue } from '../core/cues'
import { dayKey, kvGet, kvSet } from '../core/db'
import Glance from './modes/Glance'
import Classic from './modes/Classic'
import Audio from './modes/Audio'
import BreakRecap from './BreakRecap'
import UpNext from './UpNext'
import { playAmbient, stopAmbient } from '../core/ambient'
import { shouldSuggestBreak } from '../core/adaptive'

export type ModeProps = { card: CardView; intervals?: Record<Rating, string>; onGrade: (r: Rating) => void; timer: string; left: number }

/** Decode a card's pictures ahead of time (both sides), so they paint instantly when the card appears. */
const warmed = new Set<string>()
function warmImages(v: CardView) {
  for (const m of `${v.q}${v.a}`.matchAll(/src="(blob:[^"]+)"/g)) {
    if (warmed.has(m[1])) continue
    warmed.add(m[1]); if (warmed.size > 200) warmed.delete(warmed.values().next().value!)
    const img = new Image(); img.decoding = 'async'; img.src = m[1]; img.decode?.().catch(() => {})
  }
}

export default function Review({ settings, q, update }: { settings: Settings; q: URLSearchParams; update: (p: Partial<Settings>) => void }) {
  const mode = (q.get('mode') as Mode) || settings.mode
  const min = Number(q.get('min')) || settings.focusMin
  const pomo = usePomodoro({ focusMin: min, breakMin: min >= settings.focusMin ? settings.breakMin : 0 })
  const [queue, setQueue] = useState<CardRow[]>()
  const [card, setCard] = useState<CardView>()
  const [intervals, setIntervals] = useState<Record<Rating, string>>()
  const shownAt = useRef(Date.now())
  const busy = useRef(false)
  // Smart ending: when time runs out mid-card, finish that card; optionally finish the last few.
  const [graceDone, setGraceDone] = useState(false)
  const [overtime, setOvertime] = useState(false)
  useEffect(() => { if (pomo.phase === 'focus') { setGraceDone(false); setOvertime(false); setRatings([]); setDismissed(false) } }, [pomo.phase, pomo.block])
  // Block end: chime, and count the finished focus block toward today's plan bar.
  const lastPhase = useRef(pomo.phase)
  useEffect(() => {
    if (lastPhase.current === 'focus' && pomo.phase === 'break') {
      cue('chime')
      if (min >= settings.focusMin) { const k = `blocks:${dayKey(new Date())}`; kvGet(k, 0).then((n) => kvSet(k, n + 1)) }
    }
    lastPhase.current = pomo.phase
  }, [pomo.phase]) // eslint-disable-line react-hooks/exhaustive-deps
  // Ambient sound plays during focus blocks only.
  useEffect(() => { if (pomo.phase === 'focus') playAmbient(settings.ambient); else stopAmbient(); return () => stopAmbient() }, [pomo.phase, settings.ambient])
  // Adaptive blocks: suggest an early break when accuracy dips late in a block.
  const [ratings, setRatings] = useState<number[]>([])
  const [flags, setFlags] = useState<Record<string, boolean>>({})
  const [dismissed, setDismissed] = useState(false)

  const refill = useCallback(async () => {
    if (q.get('drill')) { setQueue(((await db.cards.bulkGet(drillKeys())).filter(Boolean) as CardRow[]).filter((c) => c.due !== -1)); return }
    const s = await todayStats(settings.newPerDay, new Date(), { deck: settings.deck || undefined })
    const built = await buildQueue(new Date(), { newLimit: s.newLeft, max: 500, burySiblings: settings.bury, reviewLimit: settings.reviewLimit || undefined, reviewsDoneToday: s.reviewsDoneToday, deck: settings.deck || undefined })
    setQueue(settings.mixTopics ? interleave(built, (c) => topicOf(c.tags) || c.deck) : built)
  }, [settings.newPerDay, q])

  useEffect(() => { refill(); pomo.dispatch({ type: 'start', now: Date.now() }); return () => { stopSpeech(); stopListening(); dispatchEvent(new Event('memora:session-end')) } }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const c = queue?.[0]
    if (!c) { setCard(undefined); return }
    let live = true
    applyScale(c.deck)
    const get = (r: CardRow) => { let p = ahead.current.get(r.key); if (!p) { p = loadCard(r, { reverse: settings.reverse }); ahead.current.set(r.key, p) } return p }
    get(c).then((v) => {
      if (!live) return
      setCard(v); shownAt.current = Date.now(); shownKey.current = v.key
      // Get the next card ready now so it appears the moment you grade this one.
      // keep the next 3 cards ready, and decode their pictures now so image-heavy decks never pause
      const next = (queue ?? []).slice(1, 4), keep = new Set([c.key, ...next.map((n) => n.key)])
      for (const k of ahead.current.keys()) if (!keep.has(k)) ahead.current.delete(k)
      for (const n of next) get(n).then(warmImages).catch(() => ahead.current.delete(n.key))
    }).catch(() => ahead.current.delete(c.key))
    previewIntervals(c.key).then((p) => live && setIntervals(p))
    return () => { live = false }
  }, [queue])

  const ahead = useRef(new Map<string, Promise<CardView>>())
  const shownKey = useRef<string>(undefined)
  const [why, setWhy] = useState<{ id: number }>()
  const [whyAt, setWhyAt] = useState<CSSProperties>()
  useLayoutEffect(() => {
    if (!why) return
    // sit over the top edge of the card, whatever the screen size
    const place = () => { const r = document.querySelector('main.study section.card')?.getBoundingClientRect(); setWhyAt(r ? { top: r.top + 10, left: r.left + 10, width: r.width - 20 } : undefined) }
    place(); addEventListener('resize', place)
    const cardEl = document.querySelector('main.study section.card'), ro = cardEl ? new ResizeObserver(place) : undefined
    if (cardEl) ro!.observe(cardEl)
    const raf = requestAnimationFrame(place)
    return () => { removeEventListener('resize', place); ro?.disconnect(); cancelAnimationFrame(raf) }
  }, [why, settings.studyFocus])
  const [leech, setLeech] = useState<CardRow>()
  const [related, setRelated] = useState(false)
  const tagWhy = (w: Why) => { if (why) db.revlog.update(why.id, { why: w }); setWhy(undefined) }
  // With the Up next rail on screen, the question takes over the rail instead of covering the card
  const [wide, setWide] = useState(() => matchMedia('(min-width: 1280px)').matches)
  useEffect(() => { const m = matchMedia('(min-width: 1280px)'), on = () => setWide(m.matches); m.addEventListener('change', on); return () => m.removeEventListener('change', on) }, [])
  const inRail = wide && !settings.studyFocus
  // It doesn't cover the card in the rail, so it can wait a little longer before tucking away
  useEffect(() => { if (!why) return; const t = setTimeout(() => setWhy(undefined), inRail ? 14000 : 9000); return () => clearTimeout(t) }, [why, inRail])
  const [scale, setScaleState] = useState(1)
  const [face, setFaceState] = useState<Face>('clean')
  const [skin, setSkinState] = useState<Skin>('default')
  const applyScale = (deck: string) => { const v = scaleFor(deck), f = faceFor(deck), k = skinFor(deck); setScaleState(v); setFaceState(f); setSkinState(k); document.documentElement.style.setProperty('--card-scale', String(v)); document.documentElement.dataset.cardFace = f; document.documentElement.dataset.cardSkin = k; dispatchEvent(new Event('memora:cardscale')) }
  const [textOpen, setTextOpen] = useState(false)
  const pickText = (o: { size?: number; face?: Face; skin?: Skin }) => { const c = queue?.[0]; if (!c) return; if (o.size !== undefined) setScale(c.deck, o.size); if (o.face) setFace(c.deck, o.face); if (o.skin) setSkin(c.deck, o.skin); applyScale(c.deck) }
  useEffect(() => { if (!textOpen) return; const away = (e: PointerEvent) => { if (!(e.target as HTMLElement).closest('.text-btn')) setTextOpen(false) }; addEventListener('pointerdown', away); return () => removeEventListener('pointerdown', away) }, [textOpen])
  useEffect(() => () => { delete document.documentElement.dataset.cardFace; delete document.documentElement.dataset.cardSkin }, [])
  const cycleScale = () => { const c = queue?.[0]; if (!c) return; const order = [1, 0.85, 0.7, 1.15], v = order[(order.indexOf(scale) + 1) % order.length]; setScale(c.deck, v); applyScale(c.deck) }
  const onGrade = useCallback(async (r: Rating) => {
    const c = queue?.[0]
    if (!c || !card || busy.current || card.key !== c.key || shownKey.current !== c.key) return
    busy.current = true
    shownKey.current = undefined
    try {
      const ms = Math.min(Date.now() - shownAt.current, 120_000)
      const { due, id } = await grade(c.key, r, ms)
      ahead.current.delete(c.key) // its saved view (new/reverse) is out of date now
      undoStack.current.push({ id, rating: r, ms, tags: card.tags })
      setSeq((n) => n + 1)
      setCard(undefined) // never flash (or read aloud) the card just graded
      if (card.isNew) await bumpNewToday()
      navigator.vibrate?.(8)
      pomo.dispatch({ type: 'record', rating: r, ms, tags: card.tags })
      setRatings((x) => [...x, r])
      if (r === 1) {
        setWhy({ id })
        const after = await db.cards.get(c.key)
        if (after && after.lapses >= 4 && after.lapses % 4 === 0) setLeech(after)
      } else setWhy(undefined)
      const fresh = due - Date.now() < 10 * 60_000 ? await db.cards.get(c.key) : undefined
      setQueue((old) => [...(old ?? []).slice(1), ...(fresh ? [fresh] : [])])
      if (pomo.phase !== 'focus') setGraceDone(true)
    } finally { busy.current = false }
  }, [queue, card, pomo])

  // Undo steps back through this session's grades only, and rolls back the block stats with them.
  const undoStack = useRef<{ id: number; rating: number; ms: number; tags: string[] }[]>([])
  const [seq, setSeq] = useState(0)
  const onUndo = async () => {
    const top = undoStack.current.pop()
    if (!top) return
    setWhy(undefined); setLeech(undefined); ahead.current.clear()
    const last = await undoRev(top.id)
    if (!last) return
    pomo.dispatch({ type: 'unrecord', rating: top.rating, ms: top.ms, tags: top.tags })
    setRatings((x) => x.slice(0, -1))
    setSeq((n) => n + 1)
    if (last.synced) unsyncReview(last.id).catch(() => undefined)
    const key = last.cardKey
    const row = await db.cards.get(key)
    if (row) setQueue((old) => [row, ...(old ?? []).filter((x) => x.key !== key)])
  }

  const rem = Math.ceil(pomo.remainingMs / 1000)
  const timer = `${Math.floor(rem / 60)}:${String(rem % 60).padStart(2, '0')}`
  const progress = pomo.endsAt ? 1 - pomo.remainingMs / (min * 60_000) : 0

  const left = queue?.length ?? 0
  // once the block's time is up the bar stays full and glows once while you finish the card in hand
  const blockDone = pomo.phase !== 'focus' && !!pomo.endsAt
  const barP = blockDone ? 1 : progress
  const finishing = pomo.phase !== 'focus' && !!card && left > 0 && !graceDone
  // (decided here, returned below once every hook has run: React needs the same hooks on every render)
  const showRecap = pomo.phase !== 'focus' && !!pomo.endsAt && !finishing && !(overtime && left > 0)
  const recap = !showRecap ? null : (
    <BreakRecap ambient={settings.ambient} setAmbient={(a) => update({ ambient: a })} pomo={pomo} short={min < settings.focusMin} timer={timer} left={left <= 5 ? left : 0} onFinish={() => setOvertime(true)} onNext={() => pomo.dispatch({ type: pomo.phase === 'break' ? 'skip' : 'start', now: Date.now() })} />
  )

  const cur = queue?.[0]
  const deckName = cur ? cur.deck.split('::')[0] : ''
  const topic = cur ? (topicOf(cur.tags) === 'Untagged' ? '' : topicOf(cur.tags)) : ''
  const acc = ratings.length ? Math.round((100 * ratings.filter((x) => x > 1).length) / ratings.length) : undefined
  const flagged = cur ? (flags[cur.key] ?? !!cur.flagged) : false
  const toggleFlag = () => { if (!cur) return; const v = !flagged; setFlags((f) => ({ ...f, [cur.key]: v })); db.cards.update(cur.key, { flagged: v }) }
  // Keyboard-first study on laptop. Grading keys (Space, 1–4) live in each mode; these are the extras.
  const [help, setHelp] = useState(false)
  const nextSound = () => { const i = SOUND_ORDER.findIndex(([id]) => id === settings.ambient); update({ ambient: SOUND_ORDER[(i + 1) % SOUND_ORDER.length][0] }) }
  const keyRef = useRef<(e: KeyboardEvent) => void>(undefined)
  keyRef.current = (e) => {
    if (help && (e.key === 'Escape' || e.key === '?')) { e.preventDefault(); setHelp(false); return }
    if (keysBlocked(e) || (e.target as HTMLElement)?.tagName === 'INPUT') return
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); onUndo(); return }
    if (e.metaKey || e.ctrlKey || e.altKey) return
    const k = e.key.toLowerCase()
    if (e.key === '?') { e.preventDefault(); setHelp(true) }
    else if (k === 'f') toggleFlag()
    else if (k === 'm') nextSound()
    else if (k === '.') update({ studyFocus: !settings.studyFocus })
    else if (k === 'a') cycleScale()
    else if (k === 'r' && card) setRelated(true)
    else if (k === 'u') onUndo()
  }
  useEffect(() => { const h = (e: KeyboardEvent) => keyRef.current?.(e); addEventListener('keydown', h); return () => removeEventListener('keydown', h) }, [])
  // Magnetic toolbar on laptop: the button under the cursor leans toward it by a few pixels
  const fine = typeof matchMedia !== 'undefined' && matchMedia('(hover: hover) and (pointer: fine)').matches && !matchMedia('(prefers-reduced-motion: reduce)').matches
  const lastMag = useRef<HTMLElement | null>(null)
  const unmagnet = () => { lastMag.current?.style.removeProperty('--mx'); lastMag.current?.style.removeProperty('--my'); lastMag.current = null }
  const magnet = (e: React.PointerEvent) => {
    if (!fine) return
    const b = (e.target as HTMLElement).closest<HTMLElement>('.review-head .pill')
    if (b !== lastMag.current) unmagnet()
    if (!b) return
    const r = b.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2)
    b.style.setProperty('--mx', `${Math.max(-4, Math.min(4, dx * 0.18))}px`); b.style.setProperty('--my', `${Math.max(-3, Math.min(3, dy * 0.22))}px`); lastMag.current = b
  }
  if (recap) return recap
  const Body = mode === 'audio' ? Audio : mode === 'classic' ? Classic : Glance
  return (
    <main data-skin={skin} className={`page study${settings.studyFocus ? ' focus-mode' : ''}`} style={{ height: '100%', position: 'relative', ['--topic-color' as string]: topic ? topicColor(topic) : undefined }}>
      {pomo.phase === 'focus' && <div className="ambience" aria-hidden="true" />}
      {pomo.phase === 'focus' && !dismissed && shouldSuggestBreak(ratings, min * 60_000 - pomo.remainingMs) && (
        <div className="card row" role="status" style={{ padding: '10px 12px', gap: 8, justifyContent: 'space-between', background: 'var(--accent-soft)', color: 'var(--on-soft)' }}>
          <span style={{ fontSize: 14 }}>Accuracy is dipping. Take your break early?</span>
          <span className="row" style={{ gap: 6 }}><button className="pill" style={{ background: 'var(--primary)', color: 'var(--on-primary)', padding: '8px 12px' }} onClick={() => pomo.dispatch({ type: 'skip', now: Date.now() })}>Break now</button><button className="pill" style={{ background: 'transparent', padding: '8px 10px' }} onClick={() => setDismissed(true)}>Not yet</button></span>
        </div>
      )}
      {pomo.phase !== 'focus' && <p className="pill" role="status" style={{ alignSelf: 'center', margin: 0, background: 'var(--accent-soft)', color: 'var(--on-soft)', fontSize: 14 }}>{overtime ? `Finishing the last ${left}` : 'Time’s up. Finish this card, then take your break.'}</p>}
      <header className="row review-head" onPointerMove={magnet} onPointerLeave={unmagnet}>
        <span className="tb-group tb-session" role="group" aria-label="Session">
          <button className="pill glass" aria-label="End session" onClick={() => go('/')}><IX /></button>
          <TimerRing progress={progress} label={timer} urgent={pomo.phase === 'focus' && pomo.remainingMs < 60_000} />
          <span className="pill glass" style={{ whiteSpace: 'nowrap' }}>{q.get('label') ? `${q.get('label')} · ` : ''}{queue ? <Roll text={String(queue.length)} /> : '–'}<span className="narrow-hide"> left</span></span>
          <span className="tb-acc tb-extra" title="Accuracy this block">{acc === undefined ? '–' : `${acc}%`}<span className="sr-only"> correct this block</span></span>
        </span>
        <span className="tb-sep" aria-hidden="true" />
        <span className="tb-group tb-card" role="group" aria-label="This card">
          {topic && <span className="tb-topic tb-extra" title={topic}><span>{deckName}</span><i aria-hidden="true" /><span>{topic}</span></span>}
          <span className="tb-spacer" />
          <button className="pill glass tb-extra tb-wide" aria-label="Related cards" title="Related cards" onClick={() => setRelated(true)}><ISearch /></button>
          {queue?.[0] && <button className="pill glass tb-flag" aria-pressed={flagged} aria-label={flagged ? 'Remove flag' : 'Flag this card to edit later'} title={flagged ? 'Flagged for editing' : 'Flag for later'} onClick={toggleFlag}><Flag size={17} strokeWidth={1.9} fill={flagged ? 'currentColor' : 'none'} /></button>}
          <button className="pill glass" aria-label="Undo last grade" title="Undo" onClick={onUndo}><IUndo /></button>
        </span>
        <span className="tb-sep tb-extra" aria-hidden="true" />
        <span className="tb-group tb-tools" role="group" aria-label="Tools">
          <span className="tb-extra"><SoundButton playing={pomo.phase === 'focus'} ambient={settings.ambient} volume={settings.volume} onAmbient={(a) => update({ ambient: a })} onVolume={(v) => update({ volume: v })} /></span>
          <span className="sound-btn text-btn tb-extra tb-aa">
            <button className="pill glass" aria-expanded={textOpen} aria-label={`Text for this deck: ${Math.round(scale * 100)}%, ${face}`} title="Text size and style for this deck" onClick={() => setTextOpen(!textOpen)} style={{ fontWeight: 600 }}>Aa{scale !== 1 && <span style={{ fontSize: 12, fontWeight: 400, marginLeft: 4 }}>{Math.round(scale * 100)}%</span>}</button>
            {textOpen && (
              <span className="sound-pop text-pop" role="dialog" aria-label="Text for this deck">
                <span className="sound-pop-head"><span>Card and text for this deck</span></span>
                <span className="chips" role="group" aria-label="Size">{([[0.7, 'S'], [0.85, 'M'], [1, 'Auto'], [1.15, 'L']] as const).map(([v, l]) => <button key={v} aria-pressed={scale === v} onClick={() => pickText({ size: v })}>{l}</button>)}</span>
                <span className="chips skin-chips" role="group" aria-label="Card">{([['default', 'App'], ['paper', 'Paper'], ['slate', 'Slate'], ['tint', 'Tint']] as const).map(([v, l]) => <button key={v} aria-pressed={skin === v} onClick={() => pickText({ skin: v })}><i className={`sw sw-${v}`} />{l}</button>)}</span>
                <span className="chips face-chips" role="group" aria-label="Style">{([['clean', 'Clean', "'Geist',sans-serif"], ['reading', 'Reading', "'Iowan Old Style',Charter,Georgia,serif"], ['compact', 'Compact', "'Geist',sans-serif"]] as const).map(([v, l, ff]) => <button key={v} aria-pressed={face === v} onClick={() => pickText({ face: v })}><b style={{ fontFamily: ff, letterSpacing: v === 'compact' ? '-.02em' : undefined }}>Ag</b>{l}</button>)}</span>
              </span>
            )}
          </span>
          <button className="pill glass tb-wide" aria-pressed={settings.studyFocus} aria-label="Focus mode" title={settings.studyFocus ? 'Show everything' : 'Focus mode: hide extras'} onClick={() => update({ studyFocus: !settings.studyFocus })}><Focus size={18} strokeWidth={1.9} /></button>
        </span>
      </header>
      {queue?.[0] && <div className="study-meta phone-meta" aria-hidden="true"><span>{deckName}</span>{topic && <><i /> <span>{topic}</span></>}</div>}
      <div className={`time-bar${blockDone ? ' done' : ''}`} role="progressbar" aria-label={blockDone ? 'Block complete' : 'Time in this block'} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(Math.min(1, barP) * 100)}>
        <span className="tb-fill" style={{ width: `${Math.min(1, Math.max(0, barP)) * 100}%` }} />
        <i style={{ left: '25%' }} /><i style={{ left: '50%' }} /><i style={{ left: '75%' }} />
      </div>
      {queue && queue.length === 0 ? (
        <section className="card" style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, textAlign: 'center' }}>
          <DoneCheck />
          <div aria-hidden="true" style={{ position: 'fixed', inset: 0, overflow: 'hidden', pointerEvents: 'none' }}>{Array.from({ length: 18 }, (_, i) => <span key={i} className="confetti" style={{ left: `${(i * 41) % 100}%`, background: ['var(--accent)', 'var(--accent-soft)', 'var(--primary)'][i % 3], animationDelay: `${(i % 6) * 80}ms` }} />)}</div>
          <span className="big" style={{ fontSize: 56 }}>All done</span>
          <p className="muted" style={{ margin: 0 }}>Nothing due right now. Come back later or raise your new-card limit.</p>
          <button className="btn btn-primary" onClick={() => go('/')}>Back to Today</button>
        </section>
      ) : card ? (
        <Body key={`${card.key}:${seq}`} card={card} intervals={intervals} onGrade={onGrade} timer={timer} left={queue?.length ?? 0} />
      ) : <SkeletonCard />}
      {card && <UpNext queue={queue} remainingMs={pomo.remainingMs} progress={progress} focus={pomo.phase === 'focus'} block={pomo.block} focusMin={min} ask={why && inRail ? { id: why.id, pick: tagWhy, skip: () => setWhy(undefined) } : undefined} />}
      {why && !inRail && (
        <aside key={why.id} className="why-panel" style={whyAt} role="group" aria-label="What happened with this card?">
          <span className="why-title">What happened?</span>
          <div className="why-opts">
            <button onClick={() => tagWhy('unknown')}><BookOpen size={15} strokeWidth={1.9} aria-hidden="true" />New to me</button>
            <button onClick={() => tagWhy('mixed')}><Shuffle size={15} strokeWidth={1.9} aria-hidden="true" />Confused it</button>
            <button onClick={() => tagWhy('careless')}><FastForward size={15} strokeWidth={1.9} aria-hidden="true" />Rushed it</button>
          </div>
          <button className="why-skip" aria-label="Skip" onClick={() => setWhy(undefined)}><X size={16} /></button>
        </aside>
      )}
      {leech && <LeechSheet row={leech} onClose={() => setLeech(undefined)} onChanged={(key, gone) => { ahead.current.delete(key); if (gone) setQueue((q) => q?.filter((x) => x.key !== key)) }} />}
      {help && (
        <div className="kb-scrim" onClick={() => setHelp(false)}>
          <div className="kb-help" role="dialog" aria-modal="true" aria-label="Keyboard shortcuts" onClick={(e) => e.stopPropagation()}>
            <header><span>Keyboard shortcuts</span><button className="why-skip" aria-label="Close" onClick={() => setHelp(false)}><IX /></button></header>
            <dl>
              {([['Space', 'Show answer, then Good'], ['1  2  3  4', 'Again · Hard · Good · Easy'], ['U  or  ⌘Z', 'Undo last grade'], ['F', 'Flag card for editing'], ['M', 'Next focus sound'], ['.', 'Focus mode on or off'], ['A', 'Text size for this deck'], ['R', 'Related cards'], ['?', 'Show or hide this list']] as const).map(([k, v]) => <div key={k}><dt>{k.split('  ').map((x, i) => <kbd key={i}>{x}</kbd>)}</dt><dd>{v}</dd></div>)}
            </dl>
          </div>
        </div>
      )}
      {related && card && <RelatedSheet card={card} onClose={() => setRelated(false)} />}
    </main>
  )
}

/** Timer color from this block's grades: red when it's rough, amber when shaky, green when solid, blue when easy. */
