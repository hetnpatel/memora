import { masteryColor } from '../ui/topic'
import { weakSpotKeys } from '../core/study'
import { useEffect, useState } from 'react'
import { forecast, leeches, mastery, missReasons, topicKeys, type Mastery } from '../core/insights'
import { startDrill } from '../drill'
import { go, type Settings } from '../settings'
import StartBar from '../ui/StartBar'
import { Num } from '../ui/motion'

type Props = { onAmbient: (a: Settings['ambient']) => void; hello: string; empty: boolean; settings: Settings; due: number; newLeft: number; minutes: number; blocks: number; streak: number; goalDone: number; daysToExam?: number; week: { label: string; on: boolean; frozen?: boolean; today: boolean }[]; pace?: { behind: boolean; daysLeft?: number; neededPerDay?: number }; onPace?: (n: number) => void; onStart: () => void }
type Extra = { days: { label: string; count: number; today: boolean }[]; why: Awaited<ReturnType<typeof missReasons>>; leech: string[]; topics: Mastery[] }

const WHY = { unknown: ['Mostly new gaps', 'Cover these topics once in a first-pass resource, then let reviews hold them.'], mixed: ['Mostly look-alikes', 'Study confusable pairs side by side, then mix them in a custom session.'], careless: ['Mostly slips', 'Slow down: read the whole question before you flip the card.'] } as const

/** Laptop Today: one decision (start), then five calm tiles that each answer a single question. */
export default function LaptopHome(p: Props) {
  const [x, setX] = useState<Extra>()
  useEffect(() => {
    const now = new Date()
    Promise.all([forecast(now, 7), missReasons(now), leeches(), mastery(now)]).then(([f, why, leech, m]) =>
      setX({ topics: m.filter((t) => t.pct !== undefined).sort((a, b) => b.reviews - a.reviews).slice(0, 6), days: f.map((d, i) => ({ label: i === 0 ? 'Today' : new Date(d.day + 'T12:00').toLocaleDateString(undefined, { weekday: 'short' }), count: d.count, today: i === 0 })), why, leech }))
  }, [])
  const work = p.due + p.newLeft
  const max = Math.max(1, ...(x?.days.map((d) => d.count) ?? [1]))
  const busiest = x?.days.slice(1).reduce((a, b) => (b.count > a.count ? b : a), { label: '', count: 0, today: false })
  const goal = p.settings.goalMin, pct = Math.min(1, p.goalDone / goal), r = 52, c = 2 * Math.PI * r
  const top = x && x.why.total > 0 ? (['unknown', 'mixed', 'careless'] as const).reduce((a, b) => (x.why[b] > x.why[a] ? b : a)) : undefined
  const date = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })

  return (
    <>
    <h1 className="lh-greeting">{p.hello}</h1>
    <div className="lh-grid">
      <section className="lh-tile lh-wide lh-hero">
        <p className="lh-label">{date}{p.daysToExam !== undefined && p.daysToExam >= 0 ? ` · Exam in ${p.daysToExam} days` : ''}{p.pace?.daysLeft !== undefined && (p.pace.behind ? <> · <button className="lh-pace" title="Set new cards per day so you finish before the exam" onClick={() => p.onPace?.(p.pace!.neededPerDay!)}>Behind pace: use {p.pace.neededPerDay} new/day</button></> : ' · On pace')}</p>
        <div>
          <h2 className="lh-headline">{p.empty ? 'Add your first cards' : !work ? 'You’re all caught up' : <>{p.due > 0 && <><Num value={p.due} /> {p.due === 1 ? 'review' : 'reviews'}</>}{p.due > 0 && p.newLeft > 0 && ' and '}{p.newLeft > 0 && <><Num value={p.newLeft} /> new {p.newLeft === 1 ? 'card' : 'cards'}</>}</>}</h2>
          <p style={{ margin: '10px 0 0', color: '#A3A7B1', fontSize: 16 }}>{p.empty ? 'Import an Anki deck with its history, or write your own cards.' : work ? `About ${p.minutes} minutes · ${p.blocks} focus ${p.blocks === 1 ? 'block' : 'blocks'}` : 'Nothing due. A quick session keeps the streak warm.'}</p>
        </div>
        {p.empty ? (
          <div className="start-bar">
            <button className="btn btn-primary start-main" onClick={() => go('/import')}>Import a deck</button>
            <button className="btn start-alt" onClick={() => dispatchEvent(new Event('memora:add-card'))}>Write a card</button>
          </div>
        ) : null}
        <div style={{ display: p.empty ? 'none' : undefined }}><StartBar inline settings={p.settings} onStart={p.onStart} onAmbient={p.onAmbient} /></div>
      </section>

      <section className="lh-tile lh-streak">
        <p className="lh-label">Study streak</p>
        <div><span className="big"><Num value={p.streak} /></span><p style={{ margin: '4px 0 0', fontSize: 16 }}>{p.streak === 1 ? 'day in a row' : 'days in a row'}</p></div>
        <div className="lh-dots" aria-label={`Studied ${p.week.filter((d) => d.on).length} of the last 7 days`}>{p.week.map((d, i) => <span key={i} className={d.on ? 'on' : d.frozen ? 'frozen' : ''} title={d.frozen ? 'Streak freeze used' : undefined} aria-hidden="true">{d.frozen ? '❄' : d.label}</span>)}</div>
      </section>

      <section className="lh-tile" style={{ alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
        <p className="lh-label" style={{ position: 'absolute', top: 26, left: 26 }}>Daily goal</p>
        <span role="img" aria-label={`${p.goalDone} of ${goal} minutes studied today`} style={{ position: 'relative', width: 128, height: 128, display: 'grid', placeItems: 'center' }}>
          <svg width="128" height="128" viewBox="0 0 128 128" aria-hidden="true" style={{ position: 'absolute', inset: 0, filter: 'drop-shadow(0 6px 12px color-mix(in srgb, var(--accent) 35%, transparent))' }}>
            <circle cx="64" cy="64" r={r} fill="none" stroke="var(--soft)" strokeWidth="12" />
            <circle cx="64" cy="64" r={r} fill="none" stroke={pct >= 1 ? '#30A46C' : 'var(--accent)'} strokeWidth="12" strokeLinecap="round" strokeDasharray={`${c * pct} ${c}`} transform="rotate(-90 64 64)" style={{ transition: 'stroke-dasharray .9s cubic-bezier(.2,.9,.3,1)' }} />
          </svg>
          <span className="mono" style={{ fontSize: 34, fontWeight: 500 }}>{pct >= 1 ? '✓' : <Num value={p.goalDone} />}</span>
        </span>
        <p className="muted" style={{ margin: 0, fontSize: 14 }}>{pct >= 1 ? 'Goal reached today' : `${goal - p.goalDone} min to go`}</p>
      </section>

      <section className="lh-tile lh-wide">
        <div className="row" style={{ justifyContent: 'space-between' }}><p className="lh-label">Coming up</p>{busiest && busiest.count > 0 && <span className="muted" style={{ fontSize: 13 }}>Heaviest: {busiest.label}, {busiest.count} cards</span>}</div>
        {x && x.days.every((d) => !d.count) && <p className="muted" style={{ margin: 0, fontSize: 14 }}>Nothing scheduled this week yet. Reviews appear here as you study.</p>}
        <div className="lh-bars" aria-label="Reviews due over the next 7 days">
          {(x?.days ?? Array.from({ length: 7 }, (_, i) => ({ label: '', count: 0, today: i === 0 }))).map((d, i) => (
            <div key={i} className={d.today ? 'today' : ''}><span className="mono" style={{ fontSize: 12, color: 'var(--muted)' }}>{d.count || ''}</span><i style={{ height: `${(d.count / max) * 100}%` }} /><small>{d.label}</small></div>
          ))}
        </div>
      </section>

      <section className="lh-tile lh-mastery">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <p className="lh-label">Topic mastery</p>
          {x && x.topics.length > 0 && <button className="lh-link" onClick={async () => { const w = [...x.topics].sort((a, b) => (a.pct ?? 0) - (b.pct ?? 0))[0]; startDrill(await topicKeys(w.topic, new Date()), w.topic) }}>Drill weakest</button>}
        </div>
        {x && x.topics.length ? (
          <ul className="lh-topics">
            {x.topics.map((t, i) => (
              <li key={t.topic} style={{ '--i': i } as React.CSSProperties}>
                <button onClick={async () => startDrill(await topicKeys(t.topic, new Date()), t.topic)} aria-label={`${t.topic}: ${t.pct}% correct. Drill this topic`}>
                  <span className="lh-topic-name">{t.topic}</span>
                  <span className="lh-meter" aria-hidden="true"><i className="mastery-fill" style={{ width: `${t.pct}%`, '--m': masteryColor(t.pct) } as React.CSSProperties} /></span>
                  <span className="lh-pct">{t.pct}%</span>
                </button>
              </li>
            ))}
          </ul>
        ) : <p className="muted" style={{ margin: 0, fontSize: 14, lineHeight: 1.5 }}>Review a few cards and your topics show up here, from strongest to shakiest.</p>}
      </section>

      <section className="lh-tile">
        <p className="lh-label">Why you miss</p>
        {top && x ? (
          <>
            <h2 style={{ margin: 0, fontSize: 22, fontWeight: 500 }}>{WHY[top][0]}</h2>
            <div aria-hidden="true" style={{ display: 'flex', height: 8, borderRadius: 4, overflow: 'hidden', gap: 2 }}>
              <span style={{ flex: x.why.unknown, background: '#E5484D' }} /><span style={{ flex: x.why.mixed, background: '#F59E0B' }} /><span style={{ flex: x.why.careless, background: '#3E8EF7' }} />
            </div>
            <p className="muted" style={{ margin: 0, fontSize: 14, lineHeight: 1.5 }}>{WHY[top][1]}</p>
            {x.why.mixed > 0 && <button className="lh-link" style={{ alignSelf: 'flex-start' }} onClick={async () => { const k = await weakSpotKeys(); if (k.length) startDrill(k, 'Weak spots', 10) }}>Practice weak spots · 10 min</button>}
          </>
        ) : <p className="muted" style={{ margin: 0, fontSize: 14, lineHeight: 1.5 }}>After you press Again, tap a reason. Patterns show up here.</p>}
      </section>

      <section className="lh-tile">
        <p className="lh-label">Needs rescue</p>
        {x && x.leech.length ? (
          <>
            <span className="lh-big-num"><Num value={x.leech.length} /></span>
            <p className="muted" style={{ margin: 0, fontSize: 14 }}>{x.leech.length === 1 ? 'card keeps' : 'cards keep'} slipping</p>
            <button className="lh-action" onClick={() => startDrill(x.leech, 'Leeches')}>Rescue {x.leech.length === 1 ? 'it' : 'them'}</button>
          </>
        ) : <><span className="lh-big-num" style={{ color: '#30A46C' }}>0</span><p className="muted" style={{ margin: 0, fontSize: 14 }}>No cards keep slipping. Nice.</p></>}
      </section>
    </div>
    </>
  )
}
