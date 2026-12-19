/**
 * Nature and noise beds, built from filtered noise with slow, natural movement (no tones, so nothing eerie).
 *  rain-window: soft rain on glass, close droplets ticking
 *  rain-steady: fuller, even downpour with gutter drips
 *  rain-storm:  heavy rain with slow, distant thunder rolls
 *  brown-deep:  classic deep brown noise
 *  brown-soft:  brown noise with a little air on top, gently breathing
 *  snow-hush:   heavy snowfall: muffled hush and soft, slow wind
 *  snow-fire:   snowstorm outside, crackling fire inside
 * Generators, so long renders can hand the thread back between chunks.
 */
export type NatureKind = 'rain-window' | 'rain-steady' | 'rain-storm' | 'brown-deep' | 'brown-soft' | 'snow-hush' | 'snow-fire'

function rng(seed: number) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

export function* renderNature(kind: NatureKind, sr: number, seconds = 20, seed = Math.floor(Math.random() * 1e9)): Generator<void, [Float32Array, Float32Array]> {
  const R = rng(seed), len = Math.ceil(seconds * sr)
  const out: [Float32Array, Float32Array] = [new Float32Array(len), new Float32Array(len)]
  // slow random movement (0..1) for gusts, swells and rain intensity
  const knots = Array.from({ length: Math.ceil(seconds / 2) + 2 }, () => R())
  const drift = (t: number, period = 2) => { const x = t / period, i = Math.floor(x), f = x - i, a = knots[i % knots.length], b = knots[(i + 1) % knots.length]; return a + (b - a) * (f * f * (3 - 2 * f)) }
  // scheduled events: thunder, fire pops, gutter drips
  const thunder = kind === 'rain-storm' ? [3 + R() * 4, 11 + R() * 5].filter((t) => t < seconds - 4) : []
  for (let ch = 0; ch < 2; ch++) {
    const d = out[ch]
    let splash = 0, b = 0, p0 = 0, p1 = 0, p2 = 0, lp1 = 0, lp2 = 0, lp3 = 0, hp = 0, drop = 0, dropF = 0, crack = 0, crackLp = 0, rumble = 0, rumbleLp = 0, wind = 0, wind2 = 0
    for (let i = 0; i < len; i++) {
      const t = i / sr, w = R() * 2 - 1
      b = (b + 0.02 * w) / 1.02 // brown
      p0 = 0.99886 * p0 + w * 0.0555179; p1 = 0.99332 * p1 + w * 0.0750759; p2 = 0.969 * p2 + w * 0.153852 // pink-ish
      const pink = (p0 + p1 + p2 + w * 0.5362) * 0.2
      lp1 += 0.08 * (w - lp1); lp2 += 0.25 * (lp1 - lp2); lp3 += 0.02 * (w - lp3)
      let v = 0
      if (kind.startsWith('rain')) {
        const heavy = kind === 'rain-storm' ? 1.3 : kind === 'rain-steady' ? 1 : 0.65
        const inten = 0.75 + 0.25 * drift(t + ch * 0.7, 3)
        hp = w - lp1; splash += 0.38 * (hp - splash) // splash band ~1–5 kHz, where real rain lives (no hiss above)
        v = (lp2 * 0.55 + splash * 0.16 * heavy + pink * 0.18) * heavy * inten
        // individual drops: short, damped, slightly pitched ticks (window = closer, more of them)
        const rate = kind === 'rain-window' ? 0.0011 : 0.0005
        if (R() < rate) { drop = 0.25 + R() * 0.35; dropF = 900 + R() * 2600 }
        drop *= 0.986
        v += Math.sin(2 * Math.PI * dropF * t) * drop * 0.05 * (kind === 'rain-window' ? 1.4 : 0.8)
        if (kind === 'rain-storm') {
          for (const t0 of thunder) { const dt = t - t0; if (dt > 0 && dt < 6) { rumble = (Math.min(1, dt / 0.6) * Math.exp(-dt / 1.8)) * (0.7 + 0.3 * Math.sin(dt * 5.1)) } }
          rumbleLp += 0.004 * (b * 6 - rumbleLp)
          v += rumbleLp * rumble * 1.6
          rumble *= 0.99995
        }
      } else if (kind.startsWith('brown')) {
        v = kind === 'brown-deep' ? b * 3.4 : (b * 2.6 + pink * 0.35) * (0.85 + 0.15 * drift(t, 4))
      } else {
        // snow: muffled hush (very soft high noise, heavily filtered) + slow wind gusts
        const gust = drift(t + ch * 1.3, kind === 'snow-fire' ? 2.5 : 4)
        wind += (0.006 + 0.01 * gust) * (w - wind); wind2 += 0.05 * (wind - wind2)
        v = wind2 * (kind === 'snow-fire' ? 4.5 : 2.8) * (0.35 + 0.65 * gust) + lp3 * 0.6 + pink * 0.05
        if (kind === 'snow-fire') {
          // fire: low warm roar + random crackles and pops
          v += b * 1.2
          if (R() < 0.0009) crack = 0.3 + R() * 0.7
          crack *= 0.93
          crackLp += 0.5 * (w * crack - crackLp)
          v += crackLp * 0.35
        }
      }
      d[i] = v
      if ((i & 8191) === 0) yield
    }
  }
  // level to about -6 dBFS, soft-limit, short fades for crossfading
  let peak = 0
  for (const d of out) for (let i = 0; i < len; i++) { peak = Math.max(peak, Math.abs(d[i])); if ((i & 65535) === 0) yield }
  const g = 0.5 / Math.max(peak, 1e-6), fade = Math.floor(sr * 0.3)
  for (const d of out) for (let i = 0; i < len; i++) { const f = Math.min(1, i / fade, (len - 1 - i) / fade); d[i] = Math.tanh(d[i] * g * 1.2) / 1.2 * f; if ((i & 16383) === 0) yield }
  return out
}
