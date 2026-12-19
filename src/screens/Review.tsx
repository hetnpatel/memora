import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { X } from 'lucide-react'
import { loadCard, type CardView } from '../core/cardview'
import { scaleFor, setScale } from '../core/textscale'
import { interleave } from '../core/scheduler'
import { topicOf } from '../core/insights'
import { Roll, SkeletonCard } from '../ui/motion'
import { BookOpen, FastForward, Flag, Focus, Shuffle, Timer } from 'lucide-react'
import SoundButton from '../ui/SoundButton'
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
import { EmptyArt } from '../ui/motion'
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
      for (const k of ahead.current.keys()) if (k !== c.key && k !== queue?.[1]?.key) ahead.current.delete(k)
      if (queue?.[1]) get(queue[1]).catch(() => ahead.current.delete(queue[1].key))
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
  useEffect(() => { if (!why) return; const t = setTimeout(() => setWhy(undefined), 9000); return () => clearTimeout(t) }, [why])
  const tagWhy = (w: Why) => { if (why) db.revlog.update(why.id, { why: w }); setWhy(undefined) }
  const [scale, setScaleState] = useState(1)
  const applyScale = (deck: string) => { const v = scaleFor(deck); setScaleState(v); document.documentElement.style.setProperty('--card-scale', String(v)); dispatchEvent(new Event('memora:cardscale')) }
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
  const finishing = pomo.phase !== 'focus' && !!card && left > 0 && !graceDone
  if (pomo.phase !== 'focus' && pomo.endsAt && !finishing && !(overtime && left > 0)) {
    return <BreakRecap ambient={settings.ambient} setAmbient={(a) => update({ ambient: a })} pomo={pomo} short={min < settings.focusMin} timer={timer} left={left <= 5 ? left : 0} onFinish={() => setOvertime(true)} onNext={() => pomo.dispatch({ type: pomo.phase === 'break' ? 'skip' : 'start', now: Date.now() })} />
  }

  const cur = queue?.[0]
  const deckName = cur ? cur.deck.split('::')[0] : ''
  const topic = cur ? (topicOf(cur.tags) === 'Untagged' ? '' : topicOf(cur.tags)) : ''
  const acc = ratings.length ? Math.round((100 * ratings.filter((x) => x > 1).length) / ratings.length) : undefined
  const flagged = cur ? (flags[cur.key] ?? !!cur.flagged) : false
  const toggleFlag = () => { if (!cur) return; const v = !flagged; setFlags((f) => ({ ...f, [cur.key]: v })); db.cards.update(cur.key, { flagged: v }) }
  const Body = mode === 'audio' ? Audio : mode === 'classic' ? Classic : Glance
  return (
    <main className={`page study${settings.studyFocus ? ' focus-mode' : ''}`} style={{ height: '100%', position: 'relative' }}>
      {pomo.phase === 'focus' && <div className="ambience" aria-hidden="true" />}
      {pomo.phase === 'focus' && !dismissed && shouldSuggestBreak(ratings, min * 60_000 - pomo.remainingMs) && (
        <div className="card row" role="status" style={{ padding: '10px 12px', gap: 8, justifyContent: 'space-between', background: 'var(--accent-soft)', color: 'var(--on-soft)' }}>
          <span style={{ fontSize: 14 }}>Accuracy is dipping. Take your break early?</span>
          <span className="row" style={{ gap: 6 }}><button className="pill" style={{ background: 'var(--primary)', color: 'var(--on-primary)', padding: '8px 12px' }} onClick={() => pomo.dispatch({ type: 'skip', now: Date.now() })}>Break now</button><button className="pill" style={{ background: 'transparent', padding: '8px 10px' }} onClick={() => setDismissed(true)}>Not yet</button></span>
        </div>
      )}
      {pomo.phase !== 'focus' && <p className="pill" role="status" style={{ alignSelf: 'center', margin: 0, background: 'var(--accent-soft)', color: 'var(--on-soft)', fontSize: 14 }}>{overtime ? `Finishing the last ${left}` : 'Time’s up. Finish this card, then take your break.'}</p>}
      <header className="row review-head">
        <button className="pill glass" aria-label="End session" onClick={() => go('/')}><IX /></button>
        <span className={`pill glass timer${pomo.phase === 'focus' && pomo.remainingMs < 60_000 ? ' pulse' : ''}`} style={{ gap: 8 }}><Timer size={17} strokeWidth={1.9} aria-hidden="true" /><span className="mono" style={{ fontWeight: 500 }}><Roll text={timer} /></span></span>
        {topic && <span className="tb-topic tb-extra" title={topic}><span>{deckName}</span><i aria-hidden="true" /><span>{topic}</span></span>}
        <span className="tb-spacer" />
        <span className="tb-acc tb-extra" title="Accuracy this block">{acc === undefined ? '–' : `${acc}%`}<span className="sr-only"> correct this block</span></span>
        <span className="pill glass" style={{ whiteSpace: 'nowrap' }}>{q.get('label') ? `${q.get('label')} · ` : ''}{queue ? <Roll text={String(queue.length)} /> : '–'}<span className="narrow-hide"> left</span></span>
        <span className="tb-div tb-extra" aria-hidden="true" />
        <span className="row tb-tools">
          <span className="tb-extra"><SoundButton ambient={settings.ambient} volume={settings.volume} onAmbient={(a) => update({ ambient: a })} onVolume={(v) => update({ volume: v })} /></span>
          <button className="pill glass tb-extra tb-wide" aria-label="Related cards" title="Related cards" onClick={() => setRelated(true)}><ISearch /></button>
          <button className="pill glass tb-extra tb-aa" aria-label={`Text size for this deck: ${Math.round(scale * 100)}%`} title="Text size for this deck" onClick={cycleScale} style={{ fontWeight: 600 }}>Aa{scale !== 1 && <span style={{ fontSize: 12, fontWeight: 400, marginLeft: 4 }}>{Math.round(scale * 100)}%</span>}</button>
          <button className="pill glass tb-wide" aria-pressed={settings.studyFocus} aria-label="Focus mode" title={settings.studyFocus ? 'Show everything' : 'Focus mode: hide extras'} onClick={() => update({ studyFocus: !settings.studyFocus })}><Focus size={18} strokeWidth={1.9} /></button>
          {queue?.[0] && <button className="pill glass tb-flag" aria-pressed={flagged} aria-label={flagged ? 'Remove flag' : 'Flag this card to edit later'} title={flagged ? 'Flagged for editing' : 'Flag for later'} onClick={toggleFlag}><Flag size={17} strokeWidth={1.9} fill={flagged ? 'currentColor' : 'none'} /></button>}
          <button className="pill glass" aria-label="Undo last grade" title="Undo" onClick={onUndo}><IUndo /></button>
        </span>
      </header>
      {queue?.[0] && <div className="study-meta phone-meta" aria-hidden="true"><span>{deckName}</span>{topic && <><i /> <span>{topic}</span></>}</div>}
      <div className="time-bar" role="progressbar" aria-label="Time in this block" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(Math.min(1, progress) * 100)}>
        <span className="tb-fill" style={{ width: `${Math.min(1, Math.max(0, progress)) * 100}%` }} />
        <i style={{ left: '25%' }} /><i style={{ left: '50%' }} /><i style={{ left: '75%' }} />
      </div>
      {queue && queue.length === 0 ? (
        <section className="card" style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, textAlign: 'center' }}>
          <EmptyArt kind="done" />
          <div aria-hidden="true" style={{ position: 'fixed', inset: 0, overflow: 'hidden', pointerEvents: 'none' }}>{Array.from({ length: 18 }, (_, i) => <span key={i} className="confetti" style={{ left: `${(i * 41) % 100}%`, background: ['var(--accent)', 'var(--accent-soft)', 'var(--primary)'][i % 3], animationDelay: `${(i % 6) * 80}ms` }} />)}</div>
          <span className="big" style={{ fontSize: 56 }}>All done</span>
          <p className="muted" style={{ margin: 0 }}>Nothing due right now. Come back later or raise your new-card limit.</p>
          <button className="btn btn-primary" onClick={() => go('/')}>Back to Today</button>
        </section>
      ) : card ? (
        <Body key={`${card.key}:${seq}`} card={card} intervals={intervals} onGrade={onGrade} timer={timer} left={queue?.length ?? 0} />
      ) : <SkeletonCard />}
      {card && <UpNext queue={queue} remainingMs={pomo.remainingMs} progress={progress} focus={pomo.phase === 'focus'} block={pomo.block} focusMin={min} />}
      {why && (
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
      {related && card && <RelatedSheet card={card} onClose={() => setRelated(false)} />}
    </main>
  )
}

/** Timer color from this block's grades: red when it's rough, amber when shaky, green when solid, blue when easy. */
