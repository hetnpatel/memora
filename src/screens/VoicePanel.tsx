import { useEffect, useState } from 'react'
import { canSpeak, speak } from '../core/speech'
import type { Settings } from '../settings'

const ACCENTS: Record<string, string> = {
  'en-US': 'American', 'en-GB': 'British', 'en-AU': 'Australian', 'en-IN': 'Indian', 'en-IE': 'Irish',
  'en-ZA': 'South African', 'en-CA': 'Canadian', 'en-NZ': 'New Zealand', 'en-SG': 'Singaporean', 'en-NG': 'Nigerian',
}
const accentOf = (lang: string) => ACCENTS[lang.replace('_', '-')] ?? new Intl.DisplayNames(undefined, { type: 'language' }).of(lang.replace('_', '-')) ?? lang
const field = { padding: '10px 12px', borderRadius: 14, border: '1px solid var(--line)', background: 'var(--soft)' }

/** Voice, accent and speed for Hands-free mode. The list depends on the voices installed on this device. */
export default function VoicePanel({ settings: s, update }: { settings: Settings; update: (p: Partial<Settings>) => void }) {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([])
  useEffect(() => {
    if (!canSpeak()) return
    const load = () => setVoices(speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith('en')))
    load(); speechSynthesis.addEventListener('voiceschanged', load)
    return () => speechSynthesis.removeEventListener('voiceschanged', load)
  }, [])
  const current = voices.find((v) => v.name === s.voice)
  const [accent, setAccent] = useState('')
  const lang = accent || current?.lang.replace('_', '-') || ''
  const accents = [...new Set(voices.map((v) => v.lang.replace('_', '-')))].sort((a, b) => accentOf(a).localeCompare(accentOf(b)))
  const shown = voices.filter((v) => !lang || v.lang.replace('_', '-') === lang)

  if (!canSpeak()) return null
  return (
    <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <h2 style={{ margin: 0, fontSize: 18, fontWeight: 500 }}>Reading voice</h2>
      {voices.length === 0 ? <p className="muted" style={{ margin: 0, fontSize: 14 }}>No English voices found on this device yet.</p> : (
        <>
          <label className="row" style={{ justifyContent: 'space-between' }}>
            <span>Accent</span>
            <select className="select" value={lang} onChange={(e) => { setAccent(e.target.value); const first = voices.find((v) => v.lang.replace('_', '-') === e.target.value); if (first) update({ voice: first.name }) }} style={{ maxWidth: '60%' }}>
              <option value="">Any</option>
              {accents.map((a) => <option key={a} value={a}>{accentOf(a)}</option>)}
            </select>
          </label>
          <label className="row" style={{ justifyContent: 'space-between' }}>
            <span>Voice</span>
            <select className="select" value={s.voice} onChange={(e) => update({ voice: e.target.value })} style={{ maxWidth: '60%' }}>
              <option value="">Device default</option>
              {shown.map((v) => <option key={v.name} value={v.name}>{v.name.replace(/^(Microsoft|Google|Apple)\s/, '').replace(/\s*\(.*\)$/, '')}{v.localService ? '' : ' (online)'}</option>)}
            </select>
          </label>
          <label className="row" style={{ justifyContent: 'space-between', gap: 12 }}>
            <span>Speed</span>
            <span className="row" style={{ gap: 10, flex: 1, justifyContent: 'flex-end' }}>
              <input type="range" min={0.7} max={1.4} step={0.05} value={s.voiceRate} onChange={(e) => update({ voiceRate: Number(e.target.value) })} style={{ flex: 1, maxWidth: 180, accentColor: 'var(--accent)' }} aria-label="Reading speed" />
              <span style={{ ...field, padding: '6px 10px', fontVariantNumeric: 'tabular-nums', minWidth: 56, textAlign: 'center' }}>{s.voiceRate.toFixed(2)}×</span>
            </span>
          </label>
          <button className="btn btn-soft" style={{ background: 'var(--soft)' }} onClick={() => speak('Loop diuretics inhibit the sodium potassium chloride cotransporter in the thick ascending limb.')}>Preview voice</button>
          <p className="muted" style={{ margin: 0, fontSize: 13 }}>Voices come from your device. On iPhone, download higher-quality voices in Settings › Accessibility › Spoken Content › Voices.</p>
        </>
      )}
    </section>
  )
}
