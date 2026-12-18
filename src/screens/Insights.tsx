import type React from 'react'
import { useEffect, useState } from 'react'
import { cramKeys, forecast, heatmap, leeches, mastery, timeSinks, topicKeys, unlockUWorld, weeklyTrend, type Mastery } from '../core/insights'
import { startDrill } from '../drill'
import { go, type Settings } from '../settings'
import { IX } from '../ui/Icons'
import { topicColor } from '../ui/topic'

type Data = { m: Mastery[]; f: { day: string; count: number }[]; h: { day: string; count: number }[]; t: { weekStart: string; pct?: number }[]; leech: string[]; sinks: string[] }

const tone = (pct?: number): [string, string] =>
  pct === undefined ? ['var(--soft)', 'var(--text)'] : pct >= 85 ? ['var(--primary)', 'var(--on-primary)'] : pct >= 70 ? ['var(--accent)', '#111'] : ['var(--accent-soft)', 'var(--on-soft)']
const H2 = ({ children, note }: { children: string; note?: string }) => (
  <div className="row" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
    <h2 style={{ margin: 0, fontSize: 18, fontWeight: 500 }}>{children}</h2>{note && <span className="muted" style={{ fontSize: 13 }}>{note}</span>}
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
    Promise.all([mastery(now), forecast(now), heatmap(now), weeklyTrend(now), leeches(), timeSinks(now)])
      .then(([m, f, h, t, leech, sinks]) => setD({ m, f, h, t, leech, sinks }))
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
        <button className="pill btn-soft" aria-label="Close" onClick={() => go('/')}><IX /></button>
      </header>
      {!d ? <p className="muted">Crunching your reviews…</p> : (
        <div className="today-grid">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12, viewTransitionName: 'hero' } as React.CSSProperties}>
              <H2 note="Last 60 days · tap to drill">Mastery map</H2>
              {d.m.length === 0 ? <p className="muted" style={{ margin: 0 }}>Review a few cards and your topics will show up here.</p> : (
                <div className="grid2">
                  {d.m.slice(0, 12).map((t) => {
                    const [bg, fg] = tone(t.pct)
                    return (
                      <button key={t.topic} onClick={async () => startDrill(await topicKeys(t.topic, new Date()), t.topic)}
                        style={{ position: 'relative', overflow: 'hidden', background: 'var(--soft)', color: fg, borderRadius: 18, padding: '12px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, textAlign: 'left' }}>
                        <span aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: grown ? `${t.pct ?? 100}%` : 0, background: bg, transition: 'height .9s cubic-bezier(.2,.9,.3,1)' }} />
                        <span style={{ position: 'relative', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: 6 }}><span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: '50%', flex: 'none', background: topicColor(t.topic) }} />{t.topic}</span>
                        <span style={{ position: 'relative', fontVariantNumeric: 'tabular-nums' }}>{t.pct === undefined ? `${t.reviews} rev` : `${t.pct}%`}</span>
                      </button>
                    )
                  })}
                </div>
              )}
            </section>
            <section className="grid2">
              <button className="card" style={{ textAlign: 'left' }} disabled={!d.leech.length} onClick={() => startDrill(d.leech, 'Leeches')}>
                <span className="big" style={{ fontSize: 34 }}>{d.leech.length}</span><p className="muted" style={{ margin: '6px 0 0', fontSize: 14 }}>leeches · rescue</p>
              </button>
              <button className="card" style={{ textAlign: 'left' }} disabled={!d.sinks.length} onClick={() => startDrill(d.sinks, 'Slow cards')}>
                <span className="big" style={{ fontSize: 34 }}>{d.sinks.length}</span><p className="muted" style={{ margin: '6px 0 0', fontSize: 14 }}>slow cards (&gt;30 s)</p>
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
              <H2 note="reviews due">Next 14 days</H2>
              <div role="img" aria-label={`Reviews due: ${d.f.map((x) => x.count).join(', ')}`} style={{ height: 120, display: 'flex', alignItems: 'flex-end', gap: 5 }}>
                {d.f.map((x, i) => <span key={x.day} title={`${x.day}: ${x.count}`} className={i === 0 || !x.count ? '' : 'hatch'} style={{ flex: 1, minHeight: 4, height: `${(100 * x.count) / maxF}%`, borderRadius: '6px 6px 2px 2px', background: i === 0 ? 'var(--primary)' : x.count ? undefined : 'var(--soft)' }} />)}
              </div>
              <div className="row muted" style={{ justifyContent: 'space-between', fontSize: 12 }}><span>Today · {d.f[0].count}</span><span>+7d</span><span>+13d</span></div>
            </section>
            <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <H2 note="15 weeks">Study days</H2>
              <div role="img" aria-label="Reviews per day heatmap" style={{ display: 'grid', gridTemplateColumns: 'repeat(15, minmax(0,1fr))', gridTemplateRows: 'repeat(7, 12px)', gridAutoFlow: 'column', gap: 3 }}>
                {d.h.map((x) => <span key={x.day} title={`${x.day}: ${x.count}`} style={{ borderRadius: 3, background: x.count ? 'var(--accent)' : 'var(--soft)', opacity: x.count ? 0.35 + (0.65 * x.count) / maxH : 1 }} />)}
              </div>
            </section>
            <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <H2 note="weekly, last 8 weeks">Retention</H2>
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
      )}
    </main>
  )
}
