import { useEffect, useState } from 'react'
import { canSpeak, isNatural, naturalness, speak } from '../core/speech'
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
  const [naturalOnly, setNaturalOnly] = useState(false)
  const shown = voices.filter((v) => (!lang || v.lang.replace('_', '-') === lang) && (!naturalOnly || isNatural(v))).sort((a, b) => naturalness(b) - naturalness(a) || a.name.localeCompare(b.name))
  const natural = shown.filter(isNatural), other = shown.filter((v) => !isNatural(v))
  const label = (v: SpeechSynthesisVoice) => `${v.name.replace(/^(Microsoft|Google|Apple)\s/, '').replace(/\s*\(.*\)$/, '').replace(/\s+Online$/, '')} · ${accentOf(v.lang)}`
  const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent
  const tip = /iPhone|iPad/.test(ua) ? 'For the most natural voices: Settings › Accessibility › Spoken Content › Voices › English, then download an “Enhanced” or “Premium” voice.'
    : /Mac/.test(ua) ? 'For the most natural voices: System Settings › Accessibility › Spoken Content › System voice › Manage Voices, then download a “Premium” voice. Safari shows the most.'
    : /Android/.test(ua) ? 'For more natural voices: Settings › Accessibility › Text-to-speech › Google, then install high-quality English voices.'
    : /Edg\//.test(ua) ? 'Microsoft Edge includes “Online (Natural)” voices: they are the top of the list.'
    : /Windows/.test(ua) ? 'Tip: open Memora in Microsoft Edge for its free “Online (Natural)” voices, the most lifelike on Windows.'
    : 'Voices come from your device and browser. Chrome adds Google voices; Edge adds Natural voices.'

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
              <option value="">Most natural available</option>
              {natural.length > 0 && <optgroup label="Most natural">{natural.map((v) => <option key={v.name} value={v.name}>{label(v)}</option>)}</optgroup>}
              {other.length > 0 && <optgroup label="Other voices">{other.map((v) => <option key={v.name} value={v.name}>{label(v)}</option>)}</optgroup>}
            </select>
          </label>
          <label className="row" style={{ justifyContent: 'space-between', gap: 12 }}>
            <span>Speed</span>
            <span className="row" style={{ gap: 10, flex: 1, justifyContent: 'flex-end' }}>
              <input type="range" min={0.7} max={1.4} step={0.05} value={s.voiceRate} onChange={(e) => update({ voiceRate: Number(e.target.value) })} style={{ flex: 1, maxWidth: 180, accentColor: 'var(--accent)' }} aria-label="Reading speed" />
              <span style={{ ...field, padding: '6px 10px', fontVariantNumeric: 'tabular-nums', minWidth: 56, textAlign: 'center' }}>{s.voiceRate.toFixed(2)}×</span>
            </span>
          </label>
          <label className="row" style={{ justifyContent: 'space-between' }}>
            <span>Natural voices only <span className="muted" style={{ fontSize: 13 }}>({voices.filter(isNatural).length} on this device)</span></span>
            <input type="checkbox" checked={naturalOnly} onChange={(e) => setNaturalOnly(e.target.checked)} />
          </label>
          <label className="row" style={{ justifyContent: 'space-between', gap: 12 }}>
            <span>Pitch</span>
            <span className="row" style={{ gap: 10, flex: 1, justifyContent: 'flex-end' }}>
              <input type="range" min={0.8} max={1.2} step={0.05} value={s.voicePitch} onChange={(e) => update({ voicePitch: Number(e.target.value) })} style={{ flex: 1, maxWidth: 180, accentColor: 'var(--accent)' }} aria-label="Voice pitch" />
              <span style={{ ...field, padding: '6px 10px', fontVariantNumeric: 'tabular-nums', minWidth: 56, textAlign: 'center' }}>{s.voicePitch.toFixed(2)}</span>
            </span>
          </label>
          <button className="btn btn-soft" style={{ background: 'var(--soft)' }} onClick={() => speak('Loop diuretics inhibit the sodium potassium chloride cotransporter in the thick ascending limb.')}>Preview voice</button>
          <p className="muted" style={{ margin: 0, fontSize: 13, lineHeight: 1.5 }}>{tip}</p>
        </>
      )}
    </section>
  )
}
