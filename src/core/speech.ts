import { loadSettings } from '../settings'

type Rec = { lang: string; continuous: boolean; interimResults: boolean; start(): void; abort(): void; onresult: ((e: any) => void) | null; onerror: ((e: any) => void) | null; onend: (() => void) | null }
const Recognition = (): (new () => Rec) | undefined =>
  typeof window === 'undefined' ? undefined : ((window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition)

export const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window
export const canListen = () => !!Recognition()

/** Higher = more natural-sounding. Neural/"Natural"/Premium/Enhanced/Siri voices and cloud voices beat basic ones. */
export function naturalness(v: SpeechSynthesisVoice): number {
  const n = v.name
  let s = 0
  if (/natural|neural|wavenet|journey|studio/i.test(n)) s += 6
  if (/premium/i.test(n)) s += 5
  if (/enhanced|siri/i.test(n)) s += 4
  if (/google/i.test(n)) s += 3
  if (!v.localService) s += 2
  if (/compact|espeak|robot|novelty|whisper|bad news|bells|boing|bubbles|cellos|zarvox|trinoids|albert|jester|organ|superstar|wobble/i.test(n)) s -= 8
  return s
}
export const isNatural = (v: SpeechSynthesisVoice) => naturalness(v) >= 4
export const englishVoices = () => (typeof speechSynthesis === 'undefined' ? [] : speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith('en')))

/** Uses the voice, speed and pitch chosen in Settings; with no choice, the most natural English voice on the device. */
export function speak(text: string, opts: { voice?: string; rate?: number } = {}): Promise<void> {
  if (!canSpeak() || !text) return Promise.resolve()
  speechSynthesis.cancel()
  const s = loadSettings()
  const name = opts.voice ?? s.voice
  return new Promise((done) => {
    const u = new SpeechSynthesisUtterance(text)
    const v = name ? speechSynthesis.getVoices().find((x) => x.name === name) : [...englishVoices()].sort((a, b) => naturalness(b) - naturalness(a))[0]
    if (v) { u.voice = v; u.lang = v.lang }
    u.rate = opts.rate ?? s.voiceRate ?? 1
    u.pitch = s.voicePitch ?? 1
    u.onend = () => done()
    u.onerror = () => done()
    speechSynthesis.speak(u)
  })
}

export function stopSpeech() { if (canSpeak()) speechSynthesis.cancel() }

let current: Rec | undefined
/** Listens once; resolves with the first of `words` heard, null on silence, or 'denied' when the microphone is blocked. */
export function listen(words: string[]): Promise<string | null | 'denied'> {
  const R = Recognition()
  if (!R) return Promise.resolve(null)
  current?.abort()
  return new Promise((done) => {
    const r = new R()
    current = r
    r.lang = 'en-US'; r.continuous = false; r.interimResults = false
    let said: string | null = null
    r.onresult = (e) => {
      const t = String(e.results[0][0].transcript).toLowerCase()
      said = words.find((w) => t.includes(w)) ?? null
    }
    r.onerror = (e: any) => done(e?.error === 'not-allowed' || e?.error === 'service-not-allowed' ? 'denied' : null)
    r.onend = () => done(said)
    r.start()
  })
}
export function stopListening() { current?.abort() }
