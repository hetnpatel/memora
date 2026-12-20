import { CountUp } from '../ui/motion'
import type React from 'react'
import { useEffect, useState } from 'react'
import { recall, cramKeys, forecast, heatmap, leeches, mastery, missReasons, timeSinks, topicKeys, unlockUWorld, weeklyTrend, type Mastery } from '../core/insights'
import { startDrill } from '../drill'
import { go, type Settings } from '../settings'
import { IX } from '../ui/Icons'
import { topicColor } from '../ui/topic'
import { MiniRing, Spark } from '../ui/MiniCharts'
import { db } from '../core/db'

type Data = { seen: number; rc: Awaited<ReturnType<typeof recall>>; m: Mastery[]; f: { day: string; count: number }[]; h: { day: string; count: number }[]; t: { weekStart: string; pct?: number }[]; leech: string[]; sinks: string[]; why: Awaited<ReturnType<typeof missReasons>> }

const H2 = ({ children, note, chart }: { children: string; note?: string; chart?: React.ReactNode }) => (
  <div className="row ins-head" style={{ justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
    <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}><h2 style={{ margin: 0, fontSize: 18, fontWeight: 500 }}>{children}</h2>{note && <span className="muted" style={{ fontSize: 13 }}>{note}</span>}</div>
    {chart && <span className="ins-mini">{chart}</span>}
  </div>
)

export default function Insights({ settings }: { settings: Settings }) {
  const [d, setD] = useState<Data>()
  const [qids, setQids] = useState('')
  const [msg, setMsg] = useState<string>()
  const [grown, setGrown] = useState(false)
  useEffect(() => { if (d) requestAnimationFrame(() => setGrown(true)) }, [d])
  useEffect(() => {
    const now = new Date()
    Promise.all([mastery(now), forecast(now), heatmap(now), weeklyTrend(now), leeches(), timeSinks(now), missReasons(now), recall(now), db.cards.filter((c) => !!c.fsrs).count()])
      .then(([m, f, h, t, leech, sinks, why, rc, seen]) => setD({ m, f, h, t, leech, sinks, why, rc, seen }))
  }, [])
  const days = settings.examDate ? Math.ceil((new Date(settings.examDate).getTime() - Date.now()) / 86_400_000) : undefined
  const maxF = Math.max(1, ...(d?.f.map((x) => x.count) ?? [1]))
  const maxH = Math.max(1, ...(d?.h.map((x) => x.count) ?? [1]))
  const trend = d?.t.filter((w) => w.pct !== undefined) ?? []

  async function uworld() {
    const keys = await unlockUWorld(qids)
    if (!keys.length) { setMsg('No cards are tagged with those question IDs.'); return }
    startDrill(keys, 'UWorld')
  }

  return (
    <main className="page">
      <header className="row" style={{ justifyContent: 'space-between' }}>
        <h1 style={{ margin: 0, fontSize: 34, fontWeight: 400, letterSpacing: '-.02em' }}>Insights</h1>
        <button className="pill btn-soft nav-close" aria-label="Close" onClick={() => go('/')}><IX /></button>
      </header>
      {!d ? <p className="muted">Crunching your reviews…</p> : (<>
        <section className="ins-hero" aria-label="Recall this month">
          <div>
            <p className="lh-label" style={{ margin: 0 }}>Recall · last 30 days</p>
            <p className="ins-big">{d.rc.pct === undefined ? '–' : <><CountUp from={0} to={d.rc.pct} /><span>%</span></>}</p>
          </div>
          <p className="ins-sub">{d.rc.pct === undefined ? 'Study for a few days and your monthly recall shows up here.' : <>Of {d.rc.reviews.toLocaleString()} {d.rc.reviews === 1 ? 'review' : 'reviews'}, you got {d.rc.pct}% right.{d.rc.prev !== undefined && <> {d.rc.pct >= d.rc.prev ? <span className="ins-up">Up {d.rc.pct - d.rc.prev} points</span> : <span className="ins-down">Down {d.rc.prev - d.rc.pct} points</span>} from the month before.</>}{days !== undefined && days >= 0 ? ` Exam in ${days} days.` : ''}</>}</p>
        </section>
        <div className="today-grid ins-quiet">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12, viewTransitionName: 'hero' } as React.CSSProperties}>
              <H2 note="Last 60 days · tap to drill" chart={(() => { const sc = d.m.filter((t) => t.pct !== undefined); const avg = sc.length ? Math.round(sc.reduce((a, t) => a + t.pct!, 0) / sc.length) : 0; return <MiniRing value={avg / 100} label={sc.length ? `${avg}` : '–'} title={`Average mastery ${avg}%`} /> })()}>Mastery map</H2>
              {d.m.length === 0 ? <p className="muted" style={{ margin: 0 }}>Review a few cards and your topics will show up here.</p> : (
                <div className="grid2">
                  {d.m.slice(0, 12).map((t, i) => {
                    const fg = 'var(--text)'
                    return (
                      <button key={t.topic} onClick={async () => startDrill(await topicKeys(t.topic, new Date()), t.topic)}
                        style={{ position: 'relative', overflow: 'hidden', background: 'var(--soft)', color: fg, borderRadius: 18, padding: '12px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, textAlign: 'left' }}>
                        <span aria-hidden="true" className="mastery-fill" style={{ width: grown ? `${t.pct ?? 0}%` : 0, transitionDelay: `${i * 60}ms`, '--full': `${10000 / Math.max(1, t.pct ?? 1)}%` } as React.CSSProperties} />
                        <span style={{ position: 'relative', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: 6 }}><span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: '50%', flex: 'none', background: topicColor(t.topic) }} />{t.topic}</span>
                        <span style={{ position: 'relative', fontVariantNumeric: 'tabular-nums' }}>{t.pct === undefined ? `${t.reviews} rev` : `${t.pct}%`}</span>
                      </button>
                    )
                  })}
                </div>
              )}
            </section>
            {d.why.total > 0 && (
              <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <H2 note="last 30 days" chart={(() => { const top = WHY.reduce((a, w) => (d.why[w[0]] > d.why[a[0]] ? w : a)); const share = d.why[top[0]] / d.why.total; return <MiniRing value={share} label={`${Math.round(share * 100)}`} title={`${top[1]}: ${Math.round(share * 100)}% of misses`} /> })()}>Why you miss</H2>
                <div aria-hidden="true" style={{ display: 'flex', height: 12, borderRadius: 6, overflow: 'hidden', gap: 2 }}>
                  {WHY.map(([k, , col]) => d.why[k] > 0 && <span key={k} style={{ flex: d.why[k], background: col }} />)}
                </div>
                <div className="row" style={{ flexWrap: 'wrap', gap: 12, fontSize: 14 }}>
                  {WHY.map(([k, label, col]) => <span key={k} className="row" style={{ gap: 6 }}><span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: 3, background: col }} />{label} {Math.round((d.why[k] / d.why.total) * 100)}%</span>)}
                </div>
                <p className="muted" style={{ margin: 0, fontSize: 13 }}>{whyTip(d.why)}</p>
              </section>
            )}
            <section className="grid2">
              <button className="card" style={{ textAlign: 'left' }} disabled={!d.leech.length} onClick={() => startDrill(d.leech, 'Leeches')}>
                <span className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}><span className="big" style={{ fontSize: 34 }}>{d.leech.length}</span><MiniRing size={36} value={d.seen ? d.leech.length / d.seen : 0} title={`${d.seen ? ((100 * d.leech.length) / d.seen).toFixed(1) : 0}% of reviewed cards are leeches`} /></span><p className="muted" style={{ margin: '6px 0 0', fontSize: 14 }}>leeches · rescue</p>
              </button>
              <button className="card" style={{ textAlign: 'left' }} disabled={!d.sinks.length} onClick={() => startDrill(d.sinks, 'Slow cards')}>
                <span className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}><span className="big" style={{ fontSize: 34 }}>{d.sinks.length}</span><MiniRing size={36} value={d.seen ? d.sinks.length / d.seen : 0} title={`${d.seen ? ((100 * d.sinks.length) / d.seen).toFixed(1) : 0}% of reviewed cards are slow`} /></span><p className="muted" style={{ margin: '6px 0 0', fontSize: 14 }}>slow cards (&gt;30 s)</p>
              </button>
            </section>
            {days !== undefined && days <= 14 && days >= 0 && (
              <button className="btn btn-accent" style={{ minHeight: 64 }} onClick={async () => startDrill(await cramKeys(new Date()), 'Cram')}>Cram mode: your 200 weakest cards</button>
            )}
            <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <H2 note="Unsuspends matching AnKing cards">Missed UWorld questions</H2>
              <label className="muted" style={{ fontSize: 14 }} htmlFor="qids">Paste question IDs (any separator)</label>
              <textarea id="qids" rows={2} value={qids} onChange={(e) => { setQids(e.target.value); setMsg(undefined) }} placeholder="1234, 5678, 9012"
                style={{ padding: 12, borderRadius: 14, border: '1px solid var(--line)', background: 'var(--soft)', resize: 'vertical' }} />
              <button className="btn btn-primary" onClick={uworld}>Unlock and study</button>
              {msg && <p role="alert" style={{ margin: 0, fontSize: 14 }}>{msg}</p>}
            </section>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <H2 note={`${d.f.slice(0, 7).reduce((a, x) => a + x.count, 0)} due this week`} chart={<Spark values={d.f.map((x) => x.count)} title="Reviews due over the next 14 days" />}>Next 14 days</H2>
              <div role="img" aria-label={`Reviews due: ${d.f.map((x) => x.count).join(', ')}`} style={{ height: 120, display: 'flex', alignItems: 'flex-end', gap: 5 }}>
                {d.f.map((x, i) => <span key={x.day} title={`${x.day}: ${x.count}`} className={i === 0 || !x.count ? '' : 'hatch'} style={{ flex: 1, minHeight: 4, height: `${(100 * x.count) / maxF}%`, borderRadius: '6px 6px 2px 2px', background: i === 0 ? 'var(--primary)' : x.count ? undefined : 'var(--soft)' }} />)}
              </div>
              <div className="row muted" style={{ justifyContent: 'space-between', fontSize: 12 }}><span>Today · {d.f[0].count}</span><span>+7d</span><span>+13d</span></div>
            </section>
            <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <H2 note="15 weeks" chart={(() => { const last = d.h.slice(-28), n = last.filter((x) => x.count).length; return <MiniRing value={n / 28} label={`${n}`} title={`Studied ${n} of the last 28 days`} /> })()}>Study days</H2>
              <div role="img" aria-label="Reviews per day heatmap" style={{ display: 'grid', gridTemplateColumns: 'repeat(15, minmax(0,1fr))', gridTemplateRows: 'repeat(7, 12px)', gridAutoFlow: 'column', gap: 3 }}>
                {d.h.map((x) => <span key={x.day} title={`${x.day}: ${x.count}`} style={{ borderRadius: 3, background: x.count ? 'var(--accent)' : 'var(--soft)', opacity: x.count ? 0.35 + (0.65 * x.count) / maxH : 1 }} />)}
              </div>
            </section>
            <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <H2 note="weekly, last 8 weeks" chart={trend.length ? <Spark values={trend.map((w) => w.pct!)} title={`Weekly retention, latest ${trend[trend.length - 1].pct}%`} /> : <MiniRing value={0} label="–" title="Not enough reviews yet" />}>Retention</H2>
              {trend.length < 2 ? <p className="muted" style={{ margin: 0 }}>Two weeks of reviews will draw your trend.</p> : (
                <>
                  <svg role="img" aria-label={`Weekly retention: ${trend.map((w) => w.pct + '%').join(', ')}`} viewBox="0 0 320 80" width="100%" height="80" preserveAspectRatio="none">
                    <polyline fill="none" stroke="var(--accent)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"
                      points={trend.map((w, i) => `${(320 * i) / (trend.length - 1)},${76 - (72 * (w.pct! - 50)) / 50}`).join(' ')} />
                  </svg>
                  <p className="muted" style={{ margin: 0, fontSize: 14 }}>{trend[0].pct}% → <strong style={{ color: 'var(--text)' }}>{trend[trend.length - 1].pct}%</strong></p>
                </>
              )}
            </section>
          </div>
        </div>
      </>)}
    </main>
  )
}

const WHY: ['unknown' | 'mixed' | 'careless', string, string][] = [['unknown', "Didn't know", '#E5484D'], ['mixed', 'Mixed up', '#F59E0B'], ['careless', 'Careless', '#3E8EF7']]
function whyTip(w: { careless: number; unknown: number; mixed: number }) {
  const top = (['unknown', 'mixed', 'careless'] as const).reduce((a, b) => (w[b] > w[a] ? b : a))
  return top === 'unknown' ? 'Most misses are new gaps: a first-pass resource on those topics would pay off.' : top === 'mixed' ? 'Most misses are look-alikes: study confusable pairs side by side.' : 'Most misses are slips: slow down and read the whole question.'
}
