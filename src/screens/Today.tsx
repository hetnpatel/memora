import type React from 'react'
import { useEffect, useState } from 'react'
import { minutesToday, todayStats } from '../core/stats'
import { avgSeconds, cramKeys, pace, plan } from '../core/insights'
import { db } from '../core/db'
import { startDrill } from '../drill'
import { go, type Settings } from '../settings'
import { IFlame, IUp } from '../ui/Icons'
import StartBar from '../ui/StartBar'
import LaptopHome from './LaptopHome'
import Milestone from '../ui/Milestone'
import { CountUp, Num } from '../ui/motion'
import SyncDot from '../ui/SyncDot'
import { dayKey, kvGet, kvSet } from '../core/db'

type S = Awaited<ReturnType<typeof todayStats>> & { minutes: number; blocks: number; newRemaining: number }

export default function Today({ settings, update }: { settings: Settings; update?: (p: Partial<Settings>) => void }) {
  const [s, setS] = useState<S>()
  useEffect(() => {
    const now = new Date()
    Promise.all([todayStats(settings.newPerDay, now, { deck: settings.deck || undefined, reviewLimit: settings.reviewLimit || undefined }), avgSeconds(now), db.cards.where('due').equals(0).count()]).then(([t, a, newRemaining]) =>
      setS({ ...t, ...plan({ due: t.due, newLeft: t.newLeft, ...a, focusMin: settings.focusMin }), newRemaining }))
      .then(() => undefined)
  }, [settings.newPerDay, settings.focusMin, settings.deck, settings.reviewLimit])
  const [goalDone, setGoalDone] = useState(0)
  useEffect(() => { minutesToday().then(setGoalDone) }, [])
  const [milestone, setMilestone] = useState<number>()
  const [wide, setWide] = useState(() => matchMedia('(min-width: 700px)').matches)
  useEffect(() => { const mq = matchMedia('(min-width: 700px)'); const on = () => setWide(mq.matches); mq.addEventListener('change', on); return () => mq.removeEventListener('change', on) }, [])
  const [prev, setPrev] = useState<{ streak: number; ripple: boolean; blocksDone: number }>()
  useEffect(() => {
    if (!s) return
    const day = new Date().toDateString()
    Promise.all([kvGet('lastStreak', 0), kvGet(`rippled:${day}`, false), kvGet(`blocks:${dayKey(new Date())}`, 0)]).then(([ls, rippled, b]) => {
      setPrev({ streak: ls, ripple: !rippled && s.doneTodayReviews > 0, blocksDone: b })
      kvSet('lastStreak', s.streak)
      if (s.doneTodayReviews > 0) kvSet(`rippled:${day}`, true)
    })
  }, [s])
  useEffect(() => {
    if (!s) return
    if (s.due) navigator.setAppBadge?.(s.due).catch(() => undefined); else navigator.clearAppBadge?.().catch(() => undefined)
    if ([7, 30, 100, 365].includes(s.streak)) kvGet(`milestone:${s.streak}`, false).then((seen) => !seen && setMilestone(s.streak))
  }, [s])
  const p = s ? pace({ newRemaining: s.newRemaining, newPerDay: settings.newPerDay, examDate: settings.examDate, now: new Date() }) : undefined
  const fmt = (d?: string) => d ? new Date(d + 'T12:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '' 
  const days = settings.examDate ? Math.ceil((new Date(settings.examDate).getTime() - Date.now()) / 86_400_000) : undefined
  const start = (min: number) => go(`/review?mode=${settings.mode}&min=${min}`)
  const hour = new Date().getHours()
  const hello = greeting(settings.name, hour)
  const st = s?.streak ?? 0
  // the streak covers its study days plus any forgiven (frozen) days
  const span = st + (s?.frozen?.length ?? 0)
  const studied = (ago: number) => (s?.doneToday ? ago < span : ago >= 1 && ago <= span)
  const week = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - 6 + i); const frozen = !!s?.frozen?.includes(dayKey(d)); return { label: d.toLocaleDateString(undefined, { weekday: 'narrow' }), on: studied(6 - i) && !frozen, frozen, today: i === 6 } })

  if (wide && s) return (
    <main className="page lhome">
      <LaptopHome onAmbient={(a) => update?.({ ambient: a })} hello={hello} empty={s.total === 0} settings={settings} due={s.due} newLeft={s.newLeft} minutes={s.minutes} blocks={s.blocks} streak={st} goalDone={goalDone} daysToExam={days} week={week} pace={p} onPace={(n) => update?.({ newPerDay: n })} onStart={() => start(settings.focusMin)} />
      {milestone && <Milestone days={milestone} onClose={() => { kvSet(`milestone:${milestone}`, true); setMilestone(undefined) }} />}
    </main>
  )
  return (
    <main className="page home">
      <header>
        <div className="row" style={{ justifyContent: 'space-between' }}><p className="muted" style={{ margin: 0, fontSize: 15 }}>{new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</p><SyncDot /></div>
        <h1 style={{ margin: '4px 0 0', fontSize: 34, fontWeight: 400, letterSpacing: '-.025em', whiteSpace: 'nowrap' }}>{hello}</h1>
      </header>

      {/* everything below waits for the stats (a few ms), so nothing already on screen jumps when they arrive */}
      {s && s.total === 0 && <GetStarted />}
      {s && (
        <>
          <section className="home-hero" style={{ background: 'var(--accent)', color: 'var(--on-accent)', position: 'relative', overflow: 'hidden', viewTransitionName: 'hero' } as React.CSSProperties}>
            <img src="spiral-mark.svg" alt="" aria-hidden="true" className="watermark" />
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <span className="pill" style={{ background: 'rgba(255,255,255,.45)', padding: '8px 14px', fontSize: 14 }}><IFlame />{days !== undefined ? `Exam in ${days} days` : 'Study streak'}</span>
              <button className="pill" style={{ background: '#fff', color: '#111', width: 48, height: 48, justifyContent: 'center', padding: 0 }} aria-label="Start a focus block" onClick={() => start(settings.focusMin)}><IUp /></button>
            </div>
            <div>
              <span className="big" style={{ fontSize: 'clamp(104px, 34vw, 168px)', display: 'block', marginLeft: -6 }}>{prev ? <CountUp from={Math.min(prev.streak, s?.streak ?? 0)} to={s?.streak ?? 0} /> : (s?.streak ?? 0)}</span>
              <span style={{ fontSize: 20 }}>{(s?.streak ?? 0) === 1 ? 'day in a row' : 'days in a row'}</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0,1fr))', gap: 6 }}>
              {week.map((d, i) => <span key={i} className={d.today && d.on && prev?.ripple ? 'ripple' : ''} aria-label={`${d.label}${d.on ? ' studied' : ''}`} style={{ height: 38, borderRadius: 999, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 500, background: d.today && !d.on ? '#111' : d.on ? '#fff' : 'rgba(255,255,255,.35)', color: d.today && !d.on ? 'var(--accent)' : '#111' }}>{d.on ? '✓' : d.frozen ? '❄' : d.label}</span>)}
            </div>
          </section>

          {s && (
            <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: 20 }}>
              <div className="row" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
                <span style={{ fontWeight: 500, fontSize: 17 }}>Today's plan</span>
                {s.due + s.newLeft === 0 && <span className="muted">All caught up</span>}
              </div>
              {s.due + s.newLeft > 0 && (
                <div aria-hidden="true" style={{ display: 'flex', gap: 6 }}>
                  {Array.from({ length: Math.min((prev?.blocksDone ?? 0) + s.blocks, 8) }, (_, i) => { const done = i < (prev?.blocksDone ?? 0), cur = i === (prev?.blocksDone ?? 0); return <span key={i} className={cur ? 'hatch' : ''} style={{ flex: 1, height: 8, borderRadius: 4, background: done ? 'var(--primary)' : cur ? undefined : 'var(--soft)', transition: 'background .6s' }} /> })}
                </div>
              )}
              <div className="row muted" style={{ justifyContent: 'space-between', fontSize: 14 }}>
                <span><Num value={s.due} /> {s.due === 1 ? 'review' : 'reviews'} due · <Num value={s.newLeft} /> new</span>
              </div>
              {settings.reviewLimit > 0 && s.dueAll > settings.reviewLimit && <span style={{ fontSize: 14, color: 'var(--on-soft)', background: 'var(--accent-soft)', borderRadius: 12, padding: '8px 10px' }}>Backlog: {s.dueAll} due, but your limit is {settings.reviewLimit} a day. Raise it or add a session to catch up.</span>}
              {p?.daysLeft !== undefined && (p.behind
                ? <span style={{ fontSize: 14, color: 'var(--on-soft)', background: 'var(--accent-soft)', borderRadius: 12, padding: '8px 10px', display: 'flex', alignItems: 'center', gap: 10, justifyContent: 'space-between' }}><span>Behind: new cards finish {fmt(p.finish)}. You need {p.neededPerDay} a day to finish before the exam.</span>{update && p.neededPerDay && <button className="btn btn-primary" style={{ padding: '8px 12px', fontSize: 13, flex: 'none' }} onClick={() => update({ newPerDay: p.neededPerDay! })}>Use {p.neededPerDay}/day</button>}</span>
                : <span className="muted" style={{ fontSize: 14 }}>On pace: new cards finish {fmt(p.finish)}</span>)}
            </section>
          )}
          {p?.daysLeft !== undefined && p.daysLeft <= 14 && (
            <button className="btn btn-accent" style={{ minHeight: 56 }} onClick={async () => startDrill(await cramKeys(new Date()), 'Cram')}>Cram mode: your 200 weakest cards</button>
          )}
          <StartBar settings={settings} onStart={() => start(settings.focusMin)} onAmbient={(a) => update?.({ ambient: a })} />
        </>
      )}
      {milestone && <Milestone days={milestone} onClose={() => { kvSet(`milestone:${milestone}`, true); setMilestone(undefined) }} />}
    </main>
  )
}


/** "Good evening, Het!" — or "Welcome back, Het!" on the first open of a new day. Decided once per visit. */
function greeting(name: string, hour: number) {
  const n = name.trim()
  let back = false
  try {
    const today = new Date().toDateString(), seen = sessionStorage.getItem('greet')
    if (seen) back = seen === 'back'
    else {
      const last = localStorage.getItem('lastVisit')
      back = !!last && last !== today
      sessionStorage.setItem('greet', back ? 'back' : 'time')
      localStorage.setItem('lastVisit', today)
    }
  } catch { /* storage blocked */ }
  const base = back ? 'Welcome back' : hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  return n ? `${base}, ${n}!` : base
}

/** No cards yet: a gentle start, never a wall. Import a deck or write your own. */
export function GetStarted() {
  return (
    <section className="card get-started">
      <h2>Add your first cards</h2>
      <p className="muted">Bring in an Anki deck with its history, or write your own cards as you study.</p>
      <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
        <button className="btn btn-primary" style={{ flex: '1 1 160px' }} onClick={() => go('/import')}>Import a deck</button>
        <button className="btn btn-soft" style={{ flex: '1 1 160px', background: 'var(--soft)' }} onClick={() => dispatchEvent(new Event('memora:add-card'))}>Write a card</button>
      </div>
    </section>
  )
}
