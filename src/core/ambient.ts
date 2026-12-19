import { renderLofi } from './lofiSynth'
export type Ambient = 'off' | 'brown' | 'rain' | 'lofi' | 'lofi-keys'

let ctx: AudioContext | undefined
let master: GainNode | undefined
let live: AudioBufferSourceNode[] = []
let timer: ReturnType<typeof setTimeout> | undefined
const cache = new Map<Ambient, AudioBuffer[]>()

/** Generates 8 seconds of looping noise: brown (deep, steady) or rain (brighter, with soft drops). */
function* make(c: AudioContext, kind: Ambient): Generator<void, AudioBuffer> {
  if (kind === 'lofi' || kind === 'lofi-keys') {
    const [L, R] = yield* renderLofi(kind === 'lofi' ? 'beats' : 'keys', c.sampleRate, kind === 'lofi' ? 8 : 6)
    const buf = c.createBuffer(2, L.length, c.sampleRate)
    buf.copyToChannel(L as Float32Array<ArrayBuffer>, 0); buf.copyToChannel(R as Float32Array<ArrayBuffer>, 1)
    return buf
  }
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
      if ((i & 16383) === 0) yield
    }
    const fade = c.sampleRate * 0.05 // soften the loop seam
    for (let i = 0; i < fade; i++) { d[i] *= i / fade; d[len - 1 - i] *= i / fade }
  }
  return b
}

/** Builds a take a slice at a time, handing the thread back between slices so taps and swipes stay smooth. */
async function build(c: AudioContext, kind: Ambient): Promise<AudioBuffer> {
  const g = make(c, kind)
  for (;;) {
    const t0 = performance.now()
    let r = g.next()
    while (!r.done && performance.now() - t0 < 8) r = g.next()
    if (r.done) return r.value
    await new Promise((res) => setTimeout(res, 0))
  }
}

let gen = 0
const building = new Set<Ambient>()
/** Keeps up to three takes of each sound, made in the background. */
function grow(c: AudioContext, kind: Ambient) {
  const v = cache.get(kind) ?? []
  cache.set(kind, v)
  if (v.length >= 3 || building.has(kind)) return
  building.add(kind)
  build(c, kind).then((b) => { v.push(b) }).finally(() => building.delete(kind))
}

/**
 * Plays the sound as overlapping takes instead of one fixed loop: each pass picks a take, starts at a random point,
 * shifts speed and level slightly, and crossfades into the next, so it never repeats exactly.
 */
function schedule(kind: Ambient, at: number, my: number) {
  if (!ctx || !master || my !== gen) return
  const c = ctx, v = cache.get(kind)!, b = v[Math.floor(Math.random() * v.length)], s = c.createBufferSource(), g = c.createGain()
  s.buffer = b
  const music = kind.startsWith('lofi')
  s.playbackRate.value = music ? 1 : 0.96 + Math.random() * 0.08
  const off = music ? 0 : Math.random() * b.duration * 0.35, dur = (b.duration - off) / s.playbackRate.value
  const X = music ? 0.06 : 2, lvl = music ? 1 : 0.8 + Math.random() * 0.35
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(lvl, at + X)
  g.gain.setValueAtTime(lvl, at + dur - X); g.gain.linearRampToValueAtTime(0, at + dur)
  s.connect(g).connect(master)
  s.start(at, off); s.stop(at + dur + 0.05)
  live.push(s); s.onended = () => { live = live.filter((x) => x !== s) }
  grow(c, kind)
  const next = at + dur - X
  timer = setTimeout(() => schedule(kind, next, my), Math.max(0, (next - c.currentTime - 4) * 1000))
}

export function playAmbient(kind: Ambient) {
  stopAmbient()
  if (kind === 'off' || typeof AudioContext === 'undefined') return
  ctx ??= new AudioContext()
  ctx.resume().catch(() => undefined)
  const c = ctx, my = gen
  master = c.createGain()
  master.gain.setValueAtTime(0, c.currentTime)
  master.connect(c.destination)
  const v = cache.get(kind)
  const ready = v?.length ? Promise.resolve() : build(c, kind).then((b) => { cache.set(kind, [...(cache.get(kind) ?? []), b]) })
  ready.then(() => {
    if (my !== gen || !master) return
    master.gain.setValueAtTime(0, c.currentTime)
    master.gain.linearRampToValueAtTime(kind === 'rain' ? 0.4 : kind.startsWith('lofi') ? 0.55 : 0.5, c.currentTime + 2.5)
    schedule(kind, c.currentTime + 0.05, my)
  })
}

export function stopAmbient() {
  gen++
  clearTimeout(timer); timer = undefined
  if (!master || !ctx) return
  const m = master, srcs = live
  m.gain.cancelScheduledValues(ctx.currentTime)
  m.gain.setValueAtTime(m.gain.value, ctx.currentTime)
  m.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.6)
  setTimeout(() => { srcs.forEach((x) => { try { x.stop() } catch { /* already stopped */ } }); m.disconnect() }, 700)
  live = []; master = undefined
}
