import { loadSettings } from '../settings'

type Rec = { lang: string; continuous: boolean; interimResults: boolean; start(): void; abort(): void; onresult: ((e: any) => void) | null; onerror: ((e: any) => void) | null; onend: (() => void) | null }
const Recognition = (): (new () => Rec) | undefined =>
  typeof window === 'undefined' ? undefined : ((window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition)

export const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window
export const canListen = () => !!Recognition()

/** Uses the voice and speed chosen in Settings (falls back to the device default). */
export function speak(text: string, opts: { voice?: string; rate?: number } = {}): Promise<void> {
  if (!canSpeak() || !text) return Promise.resolve()
  speechSynthesis.cancel()
  const s = loadSettings()
  const name = opts.voice ?? s.voice
  return new Promise((done) => {
    const u = new SpeechSynthesisUtterance(text)
    const v = name ? speechSynthesis.getVoices().find((x) => x.name === name) : undefined
    if (v) { u.voice = v; u.lang = v.lang }
    u.rate = opts.rate ?? s.voiceRate ?? 1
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
