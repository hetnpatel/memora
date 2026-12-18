export type Ambient = 'off' | 'brown' | 'rain'

let ctx: AudioContext | undefined
let src: AudioBufferSourceNode | undefined
let gain: GainNode | undefined
const cache = new Map<Ambient, AudioBuffer>()

/** Generates 8 seconds of looping noise: brown (deep, steady) or rain (brighter, with soft drops). */
function buffer(c: AudioContext, kind: Ambient): AudioBuffer {
  const hit = cache.get(kind)
  if (hit) return hit
  const len = c.sampleRate * 8, b = c.createBuffer(2, len, c.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch)
    let last = 0, b0 = 0, b1 = 0, b2 = 0, drop = 0
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1
      if (kind === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.2 }
      else {
        b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 0.35
        if (Math.random() < 0.00007) drop = 0.4 + Math.random() * 0.35 // ~3 soft drops a second
        drop *= 0.9993
        last = 0.92 * last + 0.08 * w // smooth the drops so they patter instead of crackle
        d[i] = (b0 + b1 + b2) * 0.055 + last * drop * 0.9
      }
    }
    const fade = c.sampleRate * 0.05 // soften the loop seam
    for (let i = 0; i < fade; i++) { d[i] *= i / fade; d[len - 1 - i] *= i / fade }
  }
  cache.set(kind, b)
  return b
}

export function playAmbient(kind: Ambient) {
  stopAmbient()
  if (kind === 'off' || typeof AudioContext === 'undefined') return
  ctx ??= new AudioContext()
  ctx.resume().catch(() => undefined)
  src = ctx.createBufferSource()
  src.buffer = buffer(ctx, kind)
  src.loop = true
  gain = ctx.createGain()
  gain.gain.setValueAtTime(0, ctx.currentTime)
  gain.gain.linearRampToValueAtTime(kind === 'rain' ? 0.4 : 0.5, ctx.currentTime + 1.5)
  src.connect(gain).connect(ctx.destination)
  src.start()
}

export function stopAmbient() {
  if (!src || !gain || !ctx) return
  const s = src
  gain.gain.cancelScheduledValues(ctx.currentTime)
  gain.gain.setValueAtTime(gain.gain.value, ctx.currentTime)
  gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.6)
  setTimeout(() => { try { s.stop() } catch { /* already stopped */ } }, 700)
  src = undefined
}
