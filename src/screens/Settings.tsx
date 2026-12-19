import { useEffect, useState } from 'react'
import { listDecks } from '../core/study'
import { go, type Mode, type Palette, type Settings } from '../settings'

/** Width that fits the chosen option, so the arrow sits right after the text. */
const fit = (label: string) => `calc(${label.length * 0.6}em + 50px)`

const PALETTES: [Palette, string, string][] = [['citrus', 'Citrus', '#FF9F1C'], ['sage', 'Sage', '#A8D5A2'], ['ocean', 'Ocean', '#6EC3DE'], ['midnight', 'Midnight', '#8D9BFF'], ['sakura', 'Sakura', '#F4A3B8'], ['clay', 'Clay', '#DB8A62']]
const toggle = (label: string, on: boolean, set: (v: boolean) => void, hint?: string) => (
  <label className="row" style={{ justifyContent: 'space-between', gap: 12 }}>
    <span>{label}{hint && <span className="muted" style={{ display: 'block', fontSize: 13 }}>{hint}</span>}</span>
    <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} style={{ width: 24, height: 24, flex: 'none', accentColor: 'var(--accent)' }} />
  </label>
)
import { IX } from '../ui/Icons'
import SyncPanel from './SyncPanel'
import FsrsPanel from './FsrsPanel'
import ReminderPanel from './ReminderPanel'
import VoicePanel from './VoicePanel'
import BuddiesPanel from './BuddiesPanel'

const num = (label: string, value: number, min: number, max: number, set: (n: number) => void) => (
  <label className="row" style={{ justifyContent: 'space-between' }}>
    <span>{label}</span>
    <input type="number" min={min} max={max} value={value} onChange={(e) => set(Math.min(max, Math.max(min, Number(e.target.value) || min)))}
      style={{ width: 90, padding: '10px 12px', borderRadius: 14, border: '1px solid var(--line)', background: 'var(--soft)', textAlign: 'right' }} />
  </label>
)

export default function SettingsScreen({ settings: s, update }: { settings: Settings; update: (p: Partial<Settings>) => void }) {
  const [decks, setDecks] = useState<{ deck: string; cards: number }[]>([])
  useEffect(() => { listDecks().then(setDecks) }, [])
  return (
    <main className="page" style={{ maxWidth: 640 }}>
      <header className="row" style={{ justifyContent: 'space-between' }}>
        <h1 style={{ margin: 0, fontSize: 30, fontWeight: 400 }}>Settings</h1>
        <button className="pill btn-soft" aria-label="Close" onClick={() => go('/')}><IX /></button>
      </header>
      <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <button className="btn btn-soft" style={{ background: 'var(--soft)' }} onClick={() => go('/import')}>Import a deck</button>
        <label className="row" style={{ justifyContent: 'space-between' }}>
          <span>Dark mode</span>
          <input type="checkbox" checked={s.theme === 'dark'} onChange={(e) => update({ theme: e.target.checked ? 'dark' : 'light' })} style={{ width: 24, height: 24, accentColor: 'var(--accent)' }} />
        </label>
        <fieldset style={{ border: 0, padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <legend style={{ padding: 0, marginBottom: 8 }}>Color palette</legend>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0,1fr))', gap: 8 }}>
            {PALETTES.map(([id, label, hex]) => (
              <label key={id} className="pill" style={{ flex: 1, justifyContent: 'center', cursor: 'pointer', background: s.palette === id ? 'var(--primary)' : 'var(--soft)', color: s.palette === id ? 'var(--on-primary)' : 'var(--text)' }}>
                <input type="radio" name="palette" value={id} checked={s.palette === id} onChange={() => update({ palette: id })} style={{ position: 'absolute', opacity: 0, width: 1, height: 1 }} />
                <span aria-hidden="true" style={{ width: 16, height: 16, borderRadius: '50%', background: hex }} />{label}
              </label>
            ))}
          </div>
        </fieldset>
        {num('Focus block (min)', s.focusMin, 5, 90, (n) => update({ focusMin: n }))}
        {num('Break (min)', s.breakMin, 1, 30, (n) => update({ breakMin: n }))}
        {num('New cards per day', s.newPerDay, 0, 500, (n) => update({ newPerDay: n }))}
        {num('Review limit per day (0 = none)', s.reviewLimit, 0, 5000, (n) => update({ reviewLimit: n }))}
        <label className="row" style={{ justifyContent: 'space-between' }}>
          <span>Study deck</span>
          <select value={s.deck} onChange={(e) => update({ deck: e.target.value })} className="select" style={{ maxWidth: '55%' }}>
            <option value="">All decks</option>
            {decks.map((d) => <option key={d.deck} value={d.deck}>{d.deck.replaceAll('::', ' › ')} ({d.cards})</option>)}
          </select>
        </label>
        {toggle('Bury related cards', s.bury, (v) => update({ bury: v }), 'One card per note a day, like Anki')}
        {toggle('Reverse basic cards', s.reverse, (v) => update({ reverse: v }), 'Every other review shows the back first')}
        {toggle('Sound cues', s.sounds, (v) => update({ sounds: v }), 'Soft click on flip, chime when a block ends')}
        <label className="row" style={{ justifyContent: 'space-between' }}>
          <span>Review style</span>
          <select value={s.mode} onChange={(e) => update({ mode: e.target.value as Mode })} className="select" style={{ width: fit({ glance: 'Glance', classic: 'Classic', audio: 'Hands-free' }[s.mode]) }}>
            <option value="glance">Glance</option><option value="classic">Classic</option><option value="audio">Hands-free</option>
          </select>
        </label>
        <label className="row" style={{ justifyContent: 'space-between' }}>
          <span>Focus sound</span>
          <select value={s.ambient} onChange={(e) => update({ ambient: e.target.value as Settings['ambient'] })} className="select" style={{ width: fit({ off: 'Off', brown: 'Brown noise', rain: 'Rain' }[s.ambient]) }}>
            <option value="off">Off</option><option value="brown">Brown noise</option><option value="rain">Rain</option>
          </select>
        </label>
        <label className="row" style={{ justifyContent: 'space-between' }}>
          <span>Exam date</span>
          <input type="date" value={s.examDate} onChange={(e) => update({ examDate: e.target.value })} style={{ padding: '10px 12px', borderRadius: 14, border: '1px solid var(--line)', background: 'var(--soft)' }} />
        </label>
      </section>
      <VoicePanel settings={s} update={update} />
      <ReminderPanel />
      <FsrsPanel />
      <SyncPanel />
      <BuddiesPanel />
    </main>
  )
}
