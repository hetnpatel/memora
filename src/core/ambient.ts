export type Ambient = 'off' | 'brown' | 'rain' | 'lofi'

let ctx: AudioContext | undefined
let src: AudioBufferSourceNode | undefined
let gain: GainNode | undefined
const cache = new Map<Ambient, AudioBuffer>()

/** Generates 8 seconds of looping noise: brown (deep, steady) or rain (brighter, with soft drops). */
/** 16 s lo-fi loop: soft muffled rain, a warm slow chord pad (Fmaj7 → Em7 → Dm7 → Cmaj7) and a little vinyl crackle. */
function lofi(c: AudioContext): AudioBuffer {
  const sr = c.sampleRate, len = sr * 16, b = c.createBuffer(2, len, sr)
  const chords = [[174.6, 220, 261.6, 329.6], [164.8, 196, 246.9, 293.7], [146.8, 174.6, 220, 261.6], [130.8, 164.8, 196, 246.9]]
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch)
    let lp = 0, lp2 = 0, crack = 0
    const detune = ch ? 1.003 : 0.997
    for (let i = 0; i < len; i++) {
      const t = i / sr, bar = Math.floor(t / 4) % 4, tb = t % 4
      // pad: soft sines with slow swell, wobble like an old tape
      const env = Math.min(1, tb / 1.2) * Math.min(1, (4 - tb) / 0.8)
      const wob = 1 + 0.0025 * Math.sin(2 * Math.PI * 0.4 * t)
      let pad = 0
      for (const f of chords[bar]) pad += Math.sin(2 * Math.PI * f * detune * wob * t) + 0.25 * Math.sin(4 * Math.PI * f * wob * t)
      // rain: double-lowpassed noise so it sounds behind a window
      const w = Math.random() * 2 - 1
      lp = 0.97 * lp + 0.03 * w; lp2 = 0.9 * lp2 + 0.1 * lp
      if (Math.random() < 0.00002) crack = 0.25 + Math.random() * 0.3
      crack *= 0.985
      d[i] = pad * env * 0.03 + lp2 * 0.9 + w * crack * 0.08
    }
    const fade = sr * 0.05
    for (let i = 0; i < fade; i++) { d[i] *= i / fade; d[len - 1 - i] *= i / fade }
  }
  return b
}

function buffer(c: AudioContext, kind: Ambient): AudioBuffer {
  const hit = cache.get(kind)
  if (hit) return hit
  if (kind === 'lofi') { const l = lofi(c); cache.set(kind, l); return l }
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
  gain.gain.linearRampToValueAtTime(kind === 'rain' ? 0.4 : kind === 'lofi' ? 0.55 : 0.5, ctx.currentTime + 2.5)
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
