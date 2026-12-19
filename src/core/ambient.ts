export type Ambient = 'off' | 'brown' | 'rain' | 'lofi' | 'lofi-piano' | 'lofi-cafe' | 'lofi-night'

let ctx: AudioContext | undefined
let master: GainNode | undefined
let live: AudioBufferSourceNode[] = []
let timer: ReturnType<typeof setTimeout> | undefined
const cache = new Map<Ambient, AudioBuffer[]>()

/** Generates 8 seconds of looping noise: brown (deep, steady) or rain (brighter, with soft drops). */
/** 16 s lo-fi loop: soft muffled rain, a warm slow chord pad (Fmaj7 → Em7 → Dm7 → Cmaj7) and a little vinyl crackle. */
function* lofi(c: AudioContext): Generator<void, AudioBuffer> {
  const sr = c.sampleRate, len = sr * 16, b = c.createBuffer(2, len, sr)
  const F = [174.6, 220, 261.6, 329.6], E = [164.8, 196, 246.9, 293.7], D = [146.8, 174.6, 220, 261.6], C = [130.8, 164.8, 196, 246.9], A = [110, 164.8, 196, 261.6]
  const progs = [[F, E, D, C], [D, E, F, C], [F, A, D, E], [C, A, F, E]]
  const chords = progs[Math.floor(Math.random() * progs.length)]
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
      if ((i & 8191) === 0) yield
    }
    const fade = sr * 0.05
    for (let i = 0; i < fade; i++) { d[i] *= i / fade; d[len - 1 - i] *= i / fade }
  }
  return b
}

/**
 * Three more 16 s lo-fi beds, built the same way as Lo-fi rain:
 * piano: soft plucked notes over warm chords and light rain; café: chords, distant chatter and the odd cup clink;
 * night: slower, darker chords with soft rain and far-off crickets.
 */
function* lofiMore(c: AudioContext, kind: 'lofi-piano' | 'lofi-cafe' | 'lofi-night'): Generator<void, AudioBuffer> {
  const sr = c.sampleRate, len = sr * 16, b = c.createBuffer(2, len, sr)
  const F = [174.6, 220, 261.6, 329.6], E = [164.8, 196, 246.9, 293.7], D = [146.8, 174.6, 220, 261.6], C = [130.8, 164.8, 196, 246.9], A = [110, 164.8, 196, 261.6]
  const progs = [[F, E, D, C], [D, E, F, C], [F, A, D, E], [C, A, F, E]]
  const chords = progs[Math.floor(Math.random() * progs.length)]
  const night = kind === 'lofi-night', bar = night ? 5.333 : 4, oct = night ? 0.5 : 1
  // piano: one plucked chord tone every half beat, chosen at random, decaying
  const plucks: [number, number][] = []
  if (kind === 'lofi-piano') for (let t = 0.2; t < 16; t += 0.5 + (Math.random() < 0.3 ? 0.25 : 0)) if (Math.random() < 0.75) { const ch = chords[Math.floor(t / bar) % 4]; plucks.push([t, ch[Math.floor(Math.random() * 4)] * (Math.random() < 0.5 ? 2 : 4)]) }
  const clinks = kind === 'lofi-cafe' ? Array.from({ length: 3 + Math.floor(Math.random() * 3) }, () => [Math.random() * 15.5, 2200 + Math.random() * 1400] as [number, number]) : []
  for (let chn = 0; chn < 2; chn++) {
    const d = b.getChannelData(chn), det = chn ? 1.003 : 0.997
    let lp = 0, lp2 = 0, crack = 0, m1 = 0, m2 = 0
    for (let i = 0; i < len; i++) {
      const t = i / sr, tb = t % bar, ch = chords[Math.floor(t / bar) % 4]
      const env = Math.min(1, tb / 1.4) * Math.min(1, (bar - tb) / 1)
      const wob = 1 + 0.0025 * Math.sin(2 * Math.PI * 0.35 * t)
      let pad = 0
      for (const f of ch) pad += Math.sin(2 * Math.PI * f * oct * det * wob * t)
      let v = pad * env * (kind === 'lofi-piano' ? 0.014 : 0.026)
      const w = Math.random() * 2 - 1
      lp = 0.97 * lp + 0.03 * w; lp2 = 0.9 * lp2 + 0.1 * lp
      if (kind !== 'lofi-cafe') v += lp2 * (night ? 0.8 : 0.55)
      if (kind === 'lofi-piano') for (const [t0, f] of plucks) { const dt = t - t0; if (dt >= 0 && dt < 2.2) v += Math.sin(2 * Math.PI * f * dt) * Math.exp(-dt * 2.6) * 0.06 * (1 + 0.3 * Math.sin(2 * Math.PI * 2 * f * dt)) }
      if (kind === 'lofi-cafe') {
        m1 = 0.995 * m1 + 0.005 * w; m2 = 0.8 * m2 + 0.2 * (w - m1) // band-limited murmur
        v += m2 * 0.11 * (0.6 + 0.4 * Math.sin(2 * Math.PI * 0.23 * t + chn)) + lp2 * 0.25
        for (const [t0, f] of clinks) { const dt = t - t0; if (dt >= 0 && dt < 0.4) v += Math.sin(2 * Math.PI * f * dt) * Math.exp(-dt * 18) * 0.05 }
      }
      if (night) { const pulse = (t * 2.1 + chn * 0.3) % 1; if (pulse < 0.18) v += Math.sin(2 * Math.PI * 4600 * t) * Math.sin(Math.PI * pulse / 0.18) * 0.006 * (0.5 + 0.5 * Math.sin(2 * Math.PI * 0.07 * t)) }
      if (Math.random() < 0.00002) crack = 0.25 + Math.random() * 0.3
      crack *= 0.985
      d[i] = v + w * crack * 0.07
      if ((i & 8191) === 0) yield
    }
    const fade = sr * 0.05
    for (let i = 0; i < fade; i++) { d[i] *= i / fade; d[len - 1 - i] *= i / fade }
  }
  return b
}

function* make(c: AudioContext, kind: Ambient): Generator<void, AudioBuffer> {
  if (kind === 'lofi') return yield* lofi(c)
  if (kind === 'lofi-piano' || kind === 'lofi-cafe' || kind === 'lofi-night') return yield* lofiMore(c, kind)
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
  s.playbackRate.value = kind.startsWith('lofi') ? 0.99 + Math.random() * 0.02 : 0.96 + Math.random() * 0.08
  const off = Math.random() * b.duration * 0.35, dur = (b.duration - off) / s.playbackRate.value
  const X = 2, lvl = 0.8 + Math.random() * 0.35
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
