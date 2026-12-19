import type React from 'react'
import { useEffect, useState } from 'react'
import { minutesToday, todayStats } from '../core/stats'
import { avgSeconds, cramKeys, pace, plan } from '../core/insights'
import { db } from '../core/db'
import { startDrill } from '../drill'
import { go, type Settings } from '../settings'
import { IFlame, IPlus, IUp } from '../ui/Icons'
import StartBar from '../ui/StartBar'
import LaptopHome from './LaptopHome'
import Milestone from '../ui/Milestone'
import { CountUp, Num } from '../ui/motion'
import SyncDot from '../ui/SyncDot'
import { dayKey, kvGet, kvSet } from '../core/db'

type S = Awaited<ReturnType<typeof todayStats>> & { minutes: number; blocks: number; newRemaining: number }

export default function Today({ settings }: { settings: Settings; update?: (p: Partial<Settings>) => void }) {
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
  const [wide, setWide] = useState(() => matchMedia('(min-width: 900px)').matches)
  useEffect(() => { const mq = matchMedia('(min-width: 900px)'); const on = () => setWide(mq.matches); mq.addEventListener('change', on); return () => mq.removeEventListener('change', on) }, [])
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
  const hello = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  const st = s?.streak ?? 0
  const studied = (ago: number) => (s?.doneToday ? ago < st : ago >= 1 && ago <= st)
  const week = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - 6 + i); return { label: d.toLocaleDateString(undefined, { weekday: 'narrow' }), on: studied(6 - i), today: i === 6 } })

  if (wide && s && s.total > 0) return (
    <main className="page lhome">
      <LaptopHome settings={settings} due={s.due} newLeft={s.newLeft} minutes={s.minutes} blocks={s.blocks} streak={st} goalDone={goalDone} daysToExam={days} week={week.map((w) => ({ label: w.label, on: w.on, today: w.today }))} onStart={() => start(settings.focusMin)} />
      {milestone && <Milestone days={milestone} onClose={() => { kvSet(`milestone:${milestone}`, true); setMilestone(undefined) }} />}
    </main>
  )
  return (
    <main className="page home">
      <header>
        <div className="row" style={{ justifyContent: 'space-between' }}><p className="muted" style={{ margin: 0, fontSize: 15 }}>{new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</p><SyncDot /></div>
        <h1 style={{ margin: '4px 0 0', fontSize: 34, fontWeight: 400, letterSpacing: '-.025em', whiteSpace: 'nowrap' }}>{hello}</h1>
      </header>

      {s && s.total === 0 ? (
        <section className="card home-hero" style={{ justifyContent: 'center', gap: 14 }}>
          <h2 style={{ margin: 0, fontSize: 26, fontWeight: 400 }}>Bring in your first deck</h2>
          <p className="muted" style={{ margin: 0 }}>Import an Anki .apkg or .colpkg file (AnKing works). Your review history comes along if the file has it.</p>
          <button className="btn btn-primary" onClick={() => go('/import')}><IPlus /> Import a deck</button>
        </section>
      ) : (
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
              {week.map((d, i) => <span key={i} className={d.today && d.on && prev?.ripple ? 'ripple' : ''} aria-label={`${d.label}${d.on ? ' studied' : ''}`} style={{ height: 38, borderRadius: 999, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 500, background: d.today && !d.on ? '#111' : d.on ? '#fff' : 'rgba(255,255,255,.35)', color: d.today && !d.on ? 'var(--accent)' : '#111' }}>{d.on ? '✓' : d.label}</span>)}
            </div>
          </section>

          {s && (
            <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12, padding: 20 }}>
              <div className="row" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
                <span style={{ fontWeight: 500, fontSize: 17 }}>Today's plan</span>
                <span className="row" style={{ gap: 10, alignItems: 'center' }}>
                  <span className="muted">{s.due + s.newLeft ? `~${s.minutes} min left` : 'All caught up'}</span>
                  <GoalRing done={goalDone} goal={settings.goalMin} />
                </span>
              </div>
              {s.due + s.newLeft > 0 && (
                <div aria-hidden="true" style={{ display: 'flex', gap: 6 }}>
                  {Array.from({ length: Math.min((prev?.blocksDone ?? 0) + s.blocks, 8) }, (_, i) => { const done = i < (prev?.blocksDone ?? 0), cur = i === (prev?.blocksDone ?? 0); return <span key={i} className={cur ? 'hatch' : ''} style={{ flex: 1, height: 8, borderRadius: 4, background: done ? 'var(--primary)' : cur ? undefined : 'var(--soft)', transition: 'background .6s' }} /> })}
                </div>
              )}
              <div className="row muted" style={{ justifyContent: 'space-between', fontSize: 14 }}>
                <span><Num value={s.due} /> {s.due === 1 ? 'review' : 'reviews'} due · <Num value={s.newLeft} /> new</span>
                <span>{s.blocks} {s.blocks === 1 ? 'block' : 'blocks'}</span>
              </div>
              {settings.reviewLimit > 0 && s.dueAll > settings.reviewLimit && <span style={{ fontSize: 14, color: 'var(--on-soft)', background: 'var(--accent-soft)', borderRadius: 12, padding: '8px 10px' }}>Backlog: {s.dueAll} due, but your limit is {settings.reviewLimit} a day. Raise it or add a session to catch up.</span>}
              {p?.daysLeft !== undefined && (p.behind
                ? <span style={{ fontSize: 14, color: 'var(--on-soft)', background: 'var(--accent-soft)', borderRadius: 12, padding: '8px 10px' }}>Behind: new cards finish {fmt(p.finish)}. You need {p.neededPerDay} a day to finish before the exam.</span>
                : <span className="muted" style={{ fontSize: 14 }}>On pace: new cards finish {fmt(p.finish)}</span>)}
            </section>
          )}
          {p?.daysLeft !== undefined && p.daysLeft <= 14 && (
            <button className="btn btn-accent" style={{ minHeight: 56 }} onClick={async () => startDrill(await cramKeys(new Date()), 'Cram')}>Cram mode: your 200 weakest cards</button>
          )}
          <StartBar settings={settings} onStart={() => start(settings.focusMin)} />
        </>
      )}
      {milestone && <Milestone days={milestone} onClose={() => { kvSet(`milestone:${milestone}`, true); setMilestone(undefined) }} />}
    </main>
  )
}

/** Daily goal: minutes studied today against your goal. Fills and turns green when you reach it. */
function GoalRing({ done, goal }: { done: number; goal: number }) {
  const r = 19, c = 2 * Math.PI * r, p = Math.min(1, goal ? done / goal : 0), hit = p >= 1
  return (
    <span className="goal-ring" role="img" aria-label={`${done} of ${goal} minutes studied today`} style={{ position: 'relative', width: 46, height: 46, display: 'inline-grid', placeItems: 'center' }}>
      <svg width="46" height="46" viewBox="0 0 46 46" aria-hidden="true" style={{ position: 'absolute', inset: 0 }}>
        <circle cx="23" cy="23" r={r} fill="none" stroke="var(--soft)" strokeWidth="4.5" />
        <circle cx="23" cy="23" r={r} fill="none" stroke={hit ? '#30A46C' : 'var(--accent)'} strokeWidth="4.5" strokeLinecap="round" strokeDasharray={`${c * p} ${c}`} transform="rotate(-90 23 23)" />
      </svg>
      <span style={{ fontSize: 11, fontWeight: 600, lineHeight: 1, textAlign: 'center' }}>{hit ? '✓' : <Num value={done} />}<br /><span className="muted" style={{ fontWeight: 400, fontSize: 9 }}>{hit ? '' : `/${goal}`}</span></span>
    </span>
  )
}
