import { useEffect, useRef, useState } from 'react'
import { Info } from 'lucide-react'
import { listDecks } from '../core/study'
import { DEFAULTS, go, type Mode, type Palette, type Settings } from '../settings'
import Stepper from '../ui/Stepper'
import OfflinePanel from './OfflinePanel'
import DecksPanel from './DecksPanel'

/** Width that fits the chosen option, so the arrow sits right after the text. */
const fit = (label: string) => `calc(${label.length * 0.6}em + 50px)`

const PALETTES: [Palette, string, string, string][] = [['citrus', 'Citrus', '#FF9F1C', '#22304F'], ['sage', 'Sage', '#A8D5A2', '#9C4F3A'], ['ocean', 'Ocean', '#6EC3DE', '#A9472A'], ['midnight', 'Midnight', '#8D9BFF', '#6B4E16'], ['sakura', 'Sakura', '#F4A3B8', '#5B3A2E'], ['clay', 'Clay', '#DB8A62', '#1F5257']]
const toggle = (label: string, on: boolean, set: (v: boolean) => void, hint?: string) => (
  <label className="row" style={{ justifyContent: 'space-between', gap: 12 }}>
    <span>{label}{hint && <span className="muted" style={{ display: 'block', fontSize: 13 }}>{hint}</span>}</span>
    <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} />
  </label>
)
import { IX } from '../ui/Icons'
import SyncPanel from './SyncPanel'
import FsrsPanel from './FsrsPanel'
import ReminderPanel from './ReminderPanel'
import VoicePanel from './VoicePanel'
import BuddiesPanel from './BuddiesPanel'

const num = (label: string, value: number, min: number, max: number, set: (n: number) => void) => <Stepper label={label} value={value} min={min} max={max} set={set} />

export default function SettingsScreen({ settings: s, update }: { settings: Settings; update: (p: Partial<Settings>) => void }) {
  const [decks, setDecks] = useState<{ deck: string; cards: number }[]>([])
  useEffect(() => { listDecks().then(setDecks) }, [])
  // Tapping your name in the menu opens Settings with the name ready to edit
  const [name, setName] = useState(s.name)
  const nameBox = useRef<HTMLInputElement>(null)
  useEffect(() => { if (location.hash.includes('edit=name')) { nameBox.current?.focus(); nameBox.current?.select(); nameBox.current?.scrollIntoView({ block: 'center' }) } }, [])
  return (
    <main className="page settings-page">
      <header className="row" style={{ justifyContent: 'space-between' }}>
        <h1 style={{ margin: 0, fontSize: 30, fontWeight: 400 }}>Settings</h1>
        <span className="row" style={{ gap: 8 }}>
          <button className="pill btn-soft icon-pill" aria-label="Quick start guide" title="Quick start guide" onClick={() => go('/guide')}><Info size={19} strokeWidth={1.9} /></button>
          <button className="pill btn-soft nav-close" aria-label="Close" onClick={() => go('/')}><IX /></button>
        </span>
      </header>
      <section className="card profile" id="profile">
        <span className="avatar profile-avatar" aria-hidden="true">{(name || '?').charAt(0).toUpperCase()}</span>
        <label className="profile-name">
          <span className="muted" style={{ fontSize: 13 }}>Your name</span>
          <input ref={nameBox} value={name} maxLength={40} placeholder="Add your name" autoComplete="given-name"
            onChange={(e) => setName(e.target.value)} onBlur={() => update({ name: name.trim().replace(/\s+/g, ' ') })}
            onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} />
        </label>
      </section>
      <div className="settings-cols">
      <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="row" style={{ gap: 10 }}>
          <button className="btn btn-soft" style={{ flex: 1, background: 'var(--soft)' }} onClick={() => go('/import')}>Import a deck</button>
        </div>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <span id="theme-l">Appearance</span>
          <span className="seg" role="radiogroup" aria-labelledby="theme-l">
            {([['system', 'Auto'], ['light', 'Light'], ['dark', 'Dark']] as const).map(([v, l]) => <button key={v} role="radio" aria-checked={s.theme === v} onClick={() => update({ theme: v })}>{l}</button>)}
          </span>
        </div>
        <fieldset style={{ border: 0, padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <legend style={{ padding: 0, marginBottom: 8 }}>Color palette</legend>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0,1fr))', gap: 8 }}>
            {PALETTES.map(([id, label, hex, comp]) => (
              <label key={id} className="pill palette-opt" style={{ justifyContent: 'flex-start', cursor: 'pointer', background: s.palette === id ? 'var(--primary)' : 'var(--soft)', color: s.palette === id ? 'var(--on-primary)' : 'var(--text)' }}>
                <input type="radio" name="palette" value={id} checked={s.palette === id} onChange={() => update({ palette: id })} style={{ position: 'absolute', opacity: 0, width: 1, height: 1 }} />
                <span aria-hidden="true" className="swatch" style={{ background: `linear-gradient(135deg, ${hex} 50%, ${comp} 50%)` }} />{label}
              </label>
            ))}
          </div>
        </fieldset>
        {toggle('Mix topics', s.mixTopics, (v) => update({ mixTopics: v }), 'Avoids long runs of one subject in a session')}
        <Stepper label="Daily goal (min)" value={s.goalMin} min={10} max={300} step={5} set={(n) => update({ goalMin: n })} />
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
          <select value={s.ambient} onChange={(e) => update({ ambient: e.target.value as Settings['ambient'] })} className="select" style={{ width: fit({ off: 'Off', brown: 'Brown noise', rain: 'Rainstorm', lofi: 'Lo-fi beats', piano: 'Ambient piano', fireside: 'Fireside lo-fi' }[s.ambient]) }}>
            <option value="off">Off</option><option value="brown">Brown noise</option><option value="rain">Rainstorm</option><option value="lofi">Lo-fi beats</option><option value="piano">Ambient piano</option><option value="fireside">Fireside lo-fi</option>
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
      <DecksPanel settings={s} update={update} />
      <OfflinePanel />
      <ResetButton onReset={() => update({ ...DEFAULTS, deck: s.deck, examDate: s.examDate })} />
      <SyncPanel />
      <BuddiesPanel />
      </div>
    </main>
  )
}

/** Two-step reset so a stray tap can't wipe your preferences. Your cards and progress are untouched. */
function ResetButton({ onReset }: { onReset: () => void }) {
  const [sure, setSure] = useState(false)
  useEffect(() => { if (!sure) return; const t = setTimeout(() => setSure(false), 4000); return () => clearTimeout(t) }, [sure])
  return (
    <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <button className="btn btn-sm" style={{ background: sure ? 'var(--accent)' : 'var(--soft)', color: sure ? '#111' : 'var(--text)' }} onClick={() => { if (sure) { onReset(); setSure(false) } else setSure(true) }}>
        {sure ? 'Tap again to reset settings' : 'Reset settings to default'}
      </button>
      <p className="muted" style={{ margin: 0, fontSize: 13, textAlign: 'center' }}>Only preferences reset. Your decks and progress stay.</p>
    </section>
  )
}
