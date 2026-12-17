type Rec = { lang: string; continuous: boolean; interimResults: boolean; start(): void; abort(): void; onresult: ((e: any) => void) | null; onerror: (() => void) | null; onend: (() => void) | null }
const Recognition = (): (new () => Rec) | undefined =>
  typeof window === 'undefined' ? undefined : ((window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition)

export const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window
export const canListen = () => !!Recognition()

export function speak(text: string, rate = 1): Promise<void> {
  if (!canSpeak() || !text) return Promise.resolve()
  speechSynthesis.cancel()
  return new Promise((done) => {
    const u = new SpeechSynthesisUtterance(text)
    u.rate = rate
    u.onend = () => done()
    u.onerror = () => done()
    speechSynthesis.speak(u)
  })
}

export function stopSpeech() { if (canSpeak()) speechSynthesis.cancel() }

let current: Rec | undefined
/** Listens once; resolves with the first of `words` heard, or null on silence/error. */
export function listen(words: string[]): Promise<string | null> {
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
    r.onerror = () => done(null)
    r.onend = () => done(said)
    r.start()
  })
}
export function stopListening() { current?.abort() }
