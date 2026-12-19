/**
 * A small lo-fi music engine: real musical parts instead of drones.
 * Electric-piano chords (FM "Rhodes"), round bass, soft swung drums, vinyl texture, a little room reverb.
 * Styles:
 *  - beats: classic lo-fi hip-hop study beat, 72 BPM, ii–V–I–vi, boom-bap drums
 *  - keys:  no drums, slow broken chords over a warm bed with gentle rain
 *  - jazz:  brushed drums, walking bass, jazz comping, a touch faster ("Jazz café")
 *  - guitar: fingerpicked plucked-string guitar over soft brushed drums
 *  - piano:  slow felt piano with long room, no drums ("Ambient piano")
 *  - fireside: mellow keys and soft, distant drums by a crackling fire with a quiet wind outside
 * Written as a generator so a long render can hand the thread back between chunks.
 */
export type LofiStyle = 'beats' | 'keys' | 'jazz' | 'guitar' | 'piano' | 'fireside'

const mtof = (m: number) => 440 * 2 ** ((m - 69) / 12)

function rng(seed: number) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

// [bass, voicing] in MIDI notes
const PROGS: Record<LofiStyle, [number, number[]][][]> = {
  beats: [
    [[38, [53, 57, 60, 64]], [43, [53, 59, 64, 69]], [36, [52, 55, 59, 62]], [45, [55, 60, 64, 71]]], // Dm9 G13 Cmaj9 Am9
    [[41, [52, 57, 60, 64]], [40, [50, 55, 59, 62]], [38, [53, 57, 60, 64]], [43, [53, 59, 62, 65]]], // Fmaj7 Em7 Dm9 G7
  ],
  keys: [
    [[41, [53, 57, 60, 64]], [40, [52, 55, 59, 62]], [38, [50, 53, 57, 60, 64]], [36, [48, 52, 55, 59, 62]]], // Fmaj9 Em7 Dm9 Cmaj9
    [[36, [52, 55, 59, 62]], [45, [52, 55, 60, 64]], [41, [53, 57, 60, 64]], [43, [53, 59, 62, 65]]],
  ],
  guitar: [
    [[40, [52, 55, 59, 62]], [45, [52, 57, 60, 64]], [41, [53, 57, 60, 64]], [43, [55, 59, 62, 65]]], // Em7 Am7 Fmaj7 G7
    [[36, [52, 55, 59, 64]], [43, [50, 55, 59, 62]], [45, [52, 57, 60, 64]], [41, [53, 57, 60, 65]]], // Cmaj7 G Am7 Fmaj7
  ],
  piano: [
    [[36, [55, 59, 62, 64]], [45, [55, 60, 64, 67]], [41, [57, 60, 64, 67]], [43, [55, 59, 62, 69]]], // Cmaj9 Am7 Fmaj7 G6/9
    [[41, [57, 60, 64, 67]], [36, [55, 59, 64, 67]], [38, [57, 60, 64, 65]], [43, [55, 59, 62, 67]]],
  ],
  fireside: [
    [[41, [52, 57, 60, 64]], [40, [50, 55, 59, 62]], [38, [53, 57, 60, 64]], [43, [53, 59, 62, 65]]], // Fmaj7 Em7 Dm9 G7
    [[36, [52, 55, 59, 62]], [45, [52, 55, 60, 64]], [41, [53, 57, 60, 64]], [43, [53, 59, 62, 65]]],
  ],
  jazz: [
    [[38, [53, 57, 60, 64]], [43, [53, 59, 64, 69]], [36, [52, 55, 59, 62]], [33, [55, 60, 63, 67]]], // Dm9 G13 Cmaj9 A7alt-ish
    [[41, [52, 57, 60, 64]], [46, [52, 56, 58, 62]], [45, [55, 60, 64, 67]], [38, [53, 57, 60, 64]]],
  ],
}

export function* renderLofi(style: LofiStyle, sr: number, bars = 8, seed = Math.floor(Math.random() * 1e9)): Generator<void, [Float32Array, Float32Array]> {
  const R = rng(seed)
  const bpm = style === 'jazz' ? 84 : style === 'keys' ? 66 : style === 'guitar' ? 70 : style === 'piano' ? 60 : style === 'fireside' ? 64 : 72
  const beat = 60 / bpm, bar = beat * 4, len = Math.ceil(bar * bars * sr)
  const L = new Float32Array(len), Rt = new Float32Array(len)
  const chordBus = new Float32Array(len), drumBus = new Float32Array(len)
  const prog = PROGS[style][Math.floor(R() * PROGS[style].length)]
  const swing = (b: number) => { const whole = Math.floor(b), frac = b - whole; return whole + (frac >= 0.5 ? 0.5 + (frac - 0.5) * 0.8 + 0.08 : frac * 1.16) } // ~58% swing on 8ths

  // Electric piano: two-operator FM with a short bright attack that mellows, gentle tremolo.
  const jobs: (() => void)[] = []
  const epNow = (t0: number, midi: number, dur: number, vel: number, pan: number) => {
    const f = mtof(midi), n = Math.min(len, Math.floor((t0 + dur + 1.2) * sr)), s0 = Math.floor(t0 * sr)
    for (let i = Math.max(0, s0); i < n; i++) {
      const t = (i - s0) / sr
      const env = (t < 0.006 ? t / 0.006 : Math.exp(-t / 2.2)) * (t > dur ? Math.exp(-(t - dur) / 0.22) : 1)
      const idx = 1.1 * Math.exp(-t / 0.35) + 0.25
      let v = Math.sin(2 * Math.PI * f * t + idx * Math.sin(2 * Math.PI * f * t)) + 0.12 * Math.sin(2 * Math.PI * 4 * f * t) * Math.exp(-t / 0.08)
      v *= env * vel * (1 + 0.05 * Math.sin(2 * Math.PI * 4.2 * t))
      chordBus[i] += v * (1 - pan) * 0.5; L[i] += v * (1 - pan) * 0.18; Rt[i] += v * (1 + pan) * 0.18
    }
  }
  const bassNow = (t0: number, midi: number, dur: number, vel: number) => {
    const f = mtof(midi), s0 = Math.floor(t0 * sr), n = Math.min(len, Math.floor((t0 + dur + 0.3) * sr))
    let ph = 0
    for (let i = Math.max(0, s0); i < n; i++) {
      const t = (i - s0) / sr
      const env = Math.min(1, t / 0.012) * (t > dur ? Math.exp(-(t - dur) / 0.08) : Math.exp(-t / 1.8))
      ph += 2 * Math.PI * f / sr
      const v = (Math.sin(ph) + 0.18 * Math.sin(2 * ph)) * env * vel * 0.34
      L[i] += v; Rt[i] += v
    }
  }
  let lp = 0
  const noise = () => R() * 2 - 1
  const kickNow = (t0: number, vel: number) => {
    const s0 = Math.floor(t0 * sr); let ph = 0
    for (let i = s0; i < Math.min(len, s0 + sr * 0.45); i++) { const t = (i - s0) / sr; ph += 2 * Math.PI * (48 + 75 * Math.exp(-t / 0.035)) / sr; drumBus[i] += Math.sin(ph) * Math.exp(-t / 0.22) * vel * 0.55 }
  }
  const snareNow = (t0: number, vel: number, brush = false) => {
    const s0 = Math.floor(t0 * sr), d = brush ? 0.22 : 0.16
    for (let i = s0; i < Math.min(len, s0 + sr * (d * 4)); i++) {
      const t = (i - s0) / sr, w = noise(); lp = 0.55 * lp + 0.45 * w
      drumBus[i] += ((w - lp) * 0.6 + lp * 0.4) * Math.exp(-t / d) * vel * (brush ? 0.12 : 0.22) + (brush ? 0 : Math.sin(2 * Math.PI * 190 * t) * Math.exp(-t / 0.05) * vel * 0.14)
    }
  }
  const hatNow = (t0: number, vel: number, open = false) => {
    const s0 = Math.floor(t0 * sr), d = open ? 0.18 : 0.035; let p = 0
    for (let i = s0; i < Math.min(len, s0 + sr * d * 5); i++) { const t = (i - s0) / sr, w = noise(); const hp = w - p; p = w; drumBus[i] += hp * Math.exp(-t / d) * vel * 0.06 }
  }

  // Plucked string (Karplus–Strong): a burst of soft noise rings around a tuned loop that slowly loses its highs
  const pluckNow = (t0: number, midi: number, vel: number, pan: number) => {
    const f = mtof(midi), s0 = Math.floor(t0 * sr), n = Math.min(len, s0 + Math.floor(sr * 3.2)), per = sr / f - 0.5 // the averaging filter adds half a sample
    const size = Math.ceil(per) + 2, buf = new Float32Array(size)
    let sm = 0
    for (let k = 0; k < size; k++) { sm = 0.5 * sm + 0.5 * noise(); buf[k] = sm } // soft (thumb, not pick) attack
    let w = 0, prev = 0
    for (let i = Math.max(0, s0); i < n; i++) {
      const t = (i - s0) / sr
      const pos = w - per, i0 = Math.floor(pos), fr = pos - i0
      const a = buf[((i0 % size) + size) % size], b = buf[(((i0 + 1) % size) + size) % size]
      const y = a + (b - a) * fr
      const nx = 0.4985 * (y + prev); prev = y
      buf[w % size] = nx; w++
      const v = y * vel * 0.5 * Math.min(1, t / 0.002)
      chordBus[i] += v * 0.5; L[i] += v * (1 - pan) * 0.5; Rt[i] += v * (1 + pan) * 0.5
    }
  }
  // Felt piano: a few slightly stretched partials, soft hammer, long gentle decay
  const pianoNow = (t0: number, midi: number, dur: number, vel: number, pan: number) => {
    const f = mtof(midi), s0 = Math.floor(t0 * sr), n = Math.min(len, Math.floor((t0 + dur + 2.5) * sr))
    const parts = [1, 2.003, 3.009, 4.02, 5.04], amps = [1, 0.42, 0.18, 0.08, 0.04]
    for (let i = Math.max(0, s0); i < n; i++) {
      const t = (i - s0) / sr
      const env = Math.min(1, t / 0.008) * Math.exp(-t / (midi > 70 ? 1.8 : 3.2)) * (t > dur ? Math.exp(-(t - dur) / 0.6) : 1)
      let v = 0
      for (let p = 0; p < 5; p++) v += Math.sin(2 * Math.PI * f * parts[p] * t) * amps[p] * Math.exp(-t * p * 0.9)
      v *= env * vel * 0.5
      chordBus[i] += v * 0.7; L[i] += v * (1 - pan) * 0.3; Rt[i] += v * (1 + pan) * 0.3
    }
  }
  const pluck = (...a: Parameters<typeof pluckNow>) => { jobs.push(() => pluckNow(...a)) }
  const piano = (...a: Parameters<typeof pianoNow>) => { jobs.push(() => pianoNow(...a)) }
  const ep = (...a: Parameters<typeof epNow>) => { jobs.push(() => epNow(...a)) }
  const bass = (...a: Parameters<typeof bassNow>) => { jobs.push(() => bassNow(...a)) }
  const kick = (...a: Parameters<typeof kickNow>) => { jobs.push(() => kickNow(...a)) }
  const snare = (...a: Parameters<typeof snareNow>) => { jobs.push(() => snareNow(...a)) }
  const hat = (...a: Parameters<typeof hatNow>) => { jobs.push(() => hatNow(...a)) }
  for (let b = 0; b < bars; b++) {
    const [root, voicing] = prog[b % prog.length], t = b * bar
    if (style === 'guitar') {
      // fingerpicked: thumb on the root, fingers rolling through the chord in swung eighths
      const pat = [0, 2, 1, 3, 0, 2, 3, 1]
      pat.forEach((k, e) => pluck(t + swing(e / 2) * beat + R() * 0.012, e % 4 === 0 ? root + 12 : voicing[k], (e % 4 === 0 ? 0.75 : 0.5) + R() * 0.1, e % 4 === 0 ? -0.15 : (k - 1.5) * 0.18))
      bass(t, root, bar * 0.9, 0.45)
      kick(t, 0.6); kick(t + swing(2.5) * beat, 0.45)
      snare(t + beat, 0.55, true); snare(t + 3 * beat, 0.6, true)
      for (let e = 0; e < 8; e++) hat(t + swing(e / 2) * beat, e % 2 ? 0.25 : 0.45)
    } else if (style === 'piano') {
      // slow, spacious: a low root, the chord rolled gently, and a few unhurried top notes
      piano(t, root + 12, bar * 0.95, 0.55, -0.2)
      voicing.forEach((m, k) => piano(t + 0.08 + k * 0.11 + R() * 0.03, m, bar * 0.9 - k * 0.1, 0.32, (k / (voicing.length - 1)) * 0.5 - 0.25))
      const top = voicing.map((m) => m + 12)
      for (let q = 1; q < 4; q++) if (R() < 0.55) piano(t + q * beat + R() * 0.08, top[Math.floor(R() * top.length)], beat * 1.6, 0.22 + R() * 0.08, 0.3)
    } else if (style === 'keys') {
      // slow broken chord: low to high, then a soft top note
      voicing.forEach((m, k) => ep(t + k * beat * 0.5 + R() * 0.02, m, bar - k * beat * 0.5, 0.36 - k * 0.02, k % 2 ? 0.25 : -0.25))
      ep(t + beat * 2.5 + R() * 0.05, voicing[voicing.length - 1] + 12, beat * 1.5, 0.16, 0.3)
      bass(t, root, bar * 0.95, 0.75)
    } else {
      voicing.forEach((m, k) => ep(t + k * 0.012 + R() * 0.01, m, beat * (style === 'jazz' ? 1.4 : 2.6), 0.3 + R() * 0.06, (k / (voicing.length - 1)) * 0.6 - 0.3))
      const re = style === 'jazz' ? [1.5, 2.5 + (R() < 0.5 ? 0.5 : 0), 3.5] : [2.5]
      for (const rb of re) if (R() < 0.8) voicing.forEach((m, k) => ep(t + swing(rb) * beat + k * 0.01, m, beat * 0.9, 0.2 + R() * 0.05, (k / (voicing.length - 1)) * 0.6 - 0.3))
      if (style === 'jazz') {
        const walk = [root, root + 4 + (R() < 0.5 ? -1 : 0), root + 7, root + 9 + (R() < 0.5 ? 1 : -2)]
        walk.forEach((m, q) => bass(t + q * beat, m, beat * 0.9, 0.7))
        for (let q = 0; q < 4; q++) { hat(t + q * beat, 0.9, true); if (q % 2) hat(t + (q + 0.66) * beat, 0.5); if (q % 2) snare(t + q * beat, 0.8, true) }
        for (let q = 0; q < 8; q++) snare(t + q * beat * 0.5, 0.22 + R() * 0.1, true) // brush swirl
        kick(t, 0.45); kick(t + 2 * beat, 0.35)
      } else {
        bass(t, root, beat * 1.8, 0.8); bass(t + swing(2.5) * beat, root, beat * 0.8, 0.6); if (R() < 0.6) bass(t + 3.5 * beat, root + 7, beat * 0.45, 0.5)
        kick(t, 1); kick(t + swing(2.5) * beat, 0.8); if (R() < 0.35) kick(t + swing(1.5) * beat, 0.55)
        snare(t + beat, 0.85); snare(t + 3 * beat, 0.9)
        for (let e = 0; e < 8; e++) hat(t + swing(e / 2) * beat, e % 2 ? 0.45 + R() * 0.15 : 0.8)
      }
    }
  }
  for (const job of jobs) { job(); yield }

  // Room: two short feedback delays on the chords, spread across the stereo field
  const big = style === 'piano', d1 = Math.floor((big ? 0.089 : 0.043) * sr), d2 = Math.floor((big ? 0.131 : 0.067) * sr), tail = new Float32Array(len)
  const f1 = big ? 0.5 : 0.42, f2 = big ? 0.36 : 0.3
  for (let i = 0; i < len; i++) { tail[i] = chordBus[i] + (i >= d1 ? tail[i - d1] * f1 : 0) + (i >= d2 ? tail[i - d2] * f2 : 0); if ((i & 8191) === 0) yield }
  // Texture: vinyl crackle and hiss for all; soft rain for keys
  let crack = 0, rain1 = 0, rain2 = 0, dl = 0, dr = 0, lpL = 0, lpR = 0
  // fireside: soft crackles that gather and settle, and a quiet wind that slowly swells
  const fire = style === 'fireside'
  let fc = 0, fh = 0, fhx = 0, wLow = 0, wBand = 0
  const fcK = Math.exp(-1 / (sr * 0.0009)), fhA = Math.exp(-2 * Math.PI * 1200 / sr), wk = (f: number) => 2 * Math.sin(Math.PI * f / sr)
  const swells = Array.from({ length: 16 }, () => R())
  const swell = (t: number) => { const x = t / 9, i = Math.floor(x), f = x - i, a = swells[i % 16], b = swells[(i + 1) % 16]; return a + (b - a) * (f * f * (3 - 2 * f)) }
  const cut = style === 'keys' ? 0.42 : style === 'piano' ? 0.36 : 0.55 // gentle low-pass for warmth
  let peak = 0
  for (let i = 0; i < len; i++) {
    const w = noise()
    if (R() < 0.00004) crack = 0.2 + R() * 0.25
    crack *= 0.94
    rain1 = 0.985 * rain1 + 0.015 * w; rain2 = 0.85 * rain2 + 0.15 * rain1
    let tex = w * crack * 0.06 + w * 0.004 + (style === 'keys' ? rain2 * 0.4 : 0)
    if (fire) {
      const t = i / sr, sw = swell(t)
      if (R() < (1.5 + 14 * sw * sw) / sr) fc += 0.2 + R() ** 3 * 0.8
      fc *= fcK
      const cr = w * fc; fh = fhA * (fh + cr - fhx); fhx = cr
      const k = wk(300 + 180 * sw); wLow += k * wBand; wBand += k * (w - wLow - 0.2 * wBand)
      tex = w * 0.003 + wBand * (0.01 + 0.012 * sw)
    }
    const crackle = fire ? fh * 0.22 : 0 // added after the warmth filter so the crackles stay crisp
    // drums: soft low-pass, a little lower in the mix
    dl = 0.6 * dl + 0.4 * drumBus[i] * (fire ? 0.55 : 1); dr = dl
    const wet = big ? 0.24 : 0.16
    let l = L[i] + tail[i] * wet + dl * 0.9 + tex, r = Rt[i] + (i > 400 ? tail[i - 400] : 0) * wet + dr * 0.9 + tex
    lpL += cut * (l - lpL); lpR += cut * (r - lpR)
    l = Math.tanh((lpL + crackle) * 1.3) / 1.3; r = Math.tanh((lpR + crackle * 0.8) * 1.3) / 1.3
    L[i] = l; Rt[i] = r
    peak = Math.max(peak, Math.abs(l), Math.abs(r))
    if ((i & 8191) === 0) yield
  }
  // Level to about -4 dBFS, short fades so takes crossfade cleanly
  const g = 0.63 / Math.max(peak, 1e-6), fade = Math.floor(sr * 0.08)
  for (let i = 0; i < len; i++) { const f = Math.min(1, i / fade, (len - 1 - i) / fade); L[i] *= g * f; Rt[i] *= g * f }
  return [L, Rt]
}
