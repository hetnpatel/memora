import { useEffect, useState } from 'react'
import { ChartNoAxesColumn, Headphones, Layers, Sparkles, Timer, Upload } from 'lucide-react'
import { go } from '../settings'

const STEPS = [
  { Icon: Sparkles, title: 'Welcome to Memora', points: ['Memora schedules each card right before you would forget it (spaced repetition, FSRS).', 'You study in focused blocks with short breaks (Pomodoro).', 'Everything works offline. Your cards stay on this device.'] },
  { Icon: Upload, title: 'Add your cards', points: ['Import an Anki deck (.apkg or .colpkg), review history included. AnKing works.', 'Or write your own: tap More › Add card, any time.', 'No deck yet? Try the 20-card sample from the Import screen.'] },
  { Icon: Timer, title: 'Start a focus block', points: ['Tap Start for a focus block (25 minutes by default; change it in Settings).', 'Short on time? More › Quick gives 2, 5 or 10-minute sessions.', 'Turn on a lo-fi sound in Settings to settle in.'] },
  { Icon: Layers, title: 'Grade honestly', points: ['See the question, recall the answer, then reveal it.', 'Again if you missed it, Hard if it was a struggle, Good if you knew it, Easy if instant.', 'Laptop: keys 1–4. Classic mode: swipe left for Again, right for Good.', 'After Again, tag why you missed it. Insights uses it.'] },
  { Icon: Headphones, title: 'Study hands-free', points: ['Audio mode reads the question aloud and listens for “answer”, “again” or “good”.', 'Pick a natural voice in Settings › Reading voice.', 'Glance mode is built for a quick look between other tasks.'] },
  { Icon: ChartNoAxesColumn, title: 'Watch it stick', points: ['Today shows your streak, daily goal and what is coming up.', 'Insights maps mastery by topic, red to green. Tap a topic to drill it.', 'Cards you keep missing show up under Needs rescue.'] },
]

/** Quick start: six short steps. Shown once after setup, and any time from Settings or More › Guide. */
export default function Guide() {
  const [i, setI] = useState(0)
  const last = i === STEPS.length - 1, S = STEPS[i]
  const done = () => { try { localStorage.setItem('guideSeen', '1') } catch { /* ignore */ } go('/') }
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'ArrowRight') setI((n) => Math.min(STEPS.length - 1, n + 1)); if (e.key === 'ArrowLeft') setI((n) => Math.max(0, n - 1)); if (e.key === 'Escape') done() }
    addEventListener('keydown', k); return () => removeEventListener('keydown', k)
  }, [])
  return (
    <main className="page guide" aria-labelledby="guide-title">
      <header className="row" style={{ justifyContent: 'space-between' }}>
        <span className="muted" style={{ fontSize: 14 }}>Quick start · {i + 1} of {STEPS.length}</span>
        <button className="btn btn-sm" style={{ background: 'var(--soft)' }} onClick={done}>Skip</button>
      </header>
      <section key={i} className="card guide-card card-enter" aria-live="polite">
        <span className="guide-ico" aria-hidden="true"><S.Icon size={30} strokeWidth={1.8} /></span>
        <h2 id="guide-title">{S.title}</h2>
        <ul>{S.points.map((p) => <li key={p}>{p}</li>)}</ul>
      </section>
      <div className="guide-dots" aria-hidden="true">{STEPS.map((_, n) => <span key={n} className={n === i ? 'on' : ''} />)}</div>
      <div className="row" style={{ gap: 10 }}>
        <button className="btn btn-soft" style={{ flex: 1, background: 'var(--soft)', visibility: i ? 'visible' : 'hidden' }} onClick={() => setI(i - 1)}>Back</button>
        <button className="btn btn-primary" style={{ flex: 2 }} onClick={() => (last ? done() : setI(i + 1))}>{last ? 'Start studying' : 'Next'}</button>
      </div>
    </main>
  )
}
