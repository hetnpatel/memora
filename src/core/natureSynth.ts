/**
 * Nature and noise beds, synthesized (no samples to download).
 *  rain-storm:  real-sounding rain made of thousands of small drop impacts and close "plip" drops, with
 *               random, occasional thunder (none, one or two rolls per take; some close, some far)
 *  brown-deep:  classic deep brown noise
 *  brown-soft:  brown noise with a little air on top, gently breathing
 *  snow-fire:   soft snowfall and gentle wind outside, a crackling fireplace inside, and now and then
 *               faint sleigh bells in the distance
 *  snow-calm:   the same without the bells
 * Levels are set by loudness of the bed (not by peaks), so takes with and without thunder match.
 * Generators, so long renders can hand the thread back between chunks.
 */
export type NatureKind = 'rain-storm' | 'brown-deep' | 'brown-soft' | 'snow-fire' | 'snow-calm'

function rng(seed: number) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
const TAU = Math.PI * 2
/** one-pole low-pass coefficient for a cutoff in Hz */
const lpk = (fc: number, sr: number) => 1 - Math.exp(-TAU * fc / sr)

export function* renderNature(kind: NatureKind, sr: number, seconds = 30, seed = Math.floor(Math.random() * 1e9)): Generator<void, [Float32Array, Float32Array]> {
  const R = rng(seed), len = Math.ceil(seconds * sr)
  const out: [Float32Array, Float32Array] = [new Float32Array(len), new Float32Array(len)]
  const knots = Array.from({ length: Math.ceil(seconds * 4) + 4 }, () => R())
  /** smooth random movement 0..1 */
  const drift = (t: number, period: number, off = 0) => { const x = t / period + off * 7.3, i = Math.floor(x), f = x - i, a = knots[i % knots.length], b = knots[(i + 1) % knots.length]; return a + (b - a) * (f * f * (3 - 2 * f)) }

  // ---------- the bed (per channel, independent noise = wide, natural stereo) ----------
  for (let ch = 0; ch < 2; ch++) {
    const d = out[ch]
    let b = 0, p0 = 0, p1 = 0, p2 = 0
    // rain state
    let env = 0, h1 = 0, h1x = 0, h2 = 0, h2x = 0, lo = 0, lo2 = 0, body = 0, bodyHp = 0
    const plip: { f: number; a: number; tau: number; age: number; ph: number }[] = []
    const envK = Math.exp(-1 / (sr * 0.0035)), hpA = Math.exp(-TAU * 330 / sr), loK = lpk(4800, sr), bodyK = lpk(1100, sr), bodyHk = lpk(240, sr)
    // snow state
    let svLow = 0, svBand = 0, hush = 0, hushHp = 0
    const hushK = lpk(2600, sr), hushHk = lpk(700, sr)
    for (let i = 0; i < len; i++) {
      const t = i / sr, w = R() * 2 - 1
      let v = 0
      if (kind === 'rain-storm') {
        const inten = 0.72 + 0.28 * drift(t, 5, ch * 0.3)
        // thousands of tiny impacts a second: sparse impulses with a 3.5 ms tail, mostly small, a few big
        if (R() < (2600 * inten) / sr) { const a = R(); env += a * a * a }
        env *= envK
        const grain = w * env * 2.2 + w * 0.05 // impacts + a light, even wash
        // keep it in the band where rain lives (~330 Hz – 5 kHz): two high-pass stages, one low-pass
        h1 = hpA * (h1 + grain - h1x); h1x = grain
        h2 = hpA * (h2 + h1 - h2x); h2x = h1
        lo += loK * (h2 - lo); lo2 += loK * (lo - lo2)
        // a little roof/pavement body, high-passed so it never turns into brown noise
        body += bodyK * (w - body); bodyHp += bodyHk * (body - bodyHp)
        v = (lo2 * 0.8 + lo * 0.2) * inten + (body - bodyHp) * 0.16 * inten
        // close drops: short rising "plip" (the bubble a drop makes), several can overlap
        if (R() < 9 / sr && plip.length < 8) plip.push({ f: 1300 + R() * 2600, a: 0.04 + R() * R() * 0.16, tau: 0.004 + R() * 0.008, age: 0, ph: 0 })
        for (let k = plip.length - 1; k >= 0; k--) {
          const p = plip[k]; p.age += 1 / sr; p.ph += TAU * p.f * (1 + p.age * 45) / sr
          v += Math.sin(p.ph) * p.a * Math.exp(-p.age / p.tau)
          if (p.age > p.tau * 7) plip.splice(k, 1)
        }
      } else if (kind === 'brown-deep' || kind === 'brown-soft') {
        b = (b + 0.02 * w) / 1.02
        p0 = 0.99886 * p0 + w * 0.0555179; p1 = 0.99332 * p1 + w * 0.0750759; p2 = 0.969 * p2 + w * 0.153852
        const pink = (p0 + p1 + p2 + w * 0.5362) * 0.2
        v = kind === 'brown-deep' ? b * 3.4 : (b * 2.6 + pink * 0.35) * (0.85 + 0.15 * drift(t, 4))
      } else {
        // soft wind outside: band-pass noise whose center slowly wanders (a gentle "whoo"), quiet and muffled
        const gust = drift(t, 4.5, ch * 0.2)
        const fc = 230 + 420 * gust, f = 2 * Math.sin(Math.PI * fc / sr)
        svLow += f * svBand; const high = w - svLow - 0.55 * svBand; svBand += f * high
        // falling snow: a faint, steady airy hush
        hush += hushK * (w - hush); hushHp += hushHk * (hush - hushHp)
        v = svBand * (0.05 + 0.11 * gust * gust) + (hush - hushHp) * 0.05
      }
      d[i] = v
      if ((i & 8191) === 0) yield
    }
  }

  // ---------- level the bed by loudness, so every take sits at the same level ----------
  let sum = 0
  for (const d of out) for (let i = 0; i < len; i++) { sum += d[i] * d[i]; if ((i & 65535) === 0) yield }
  const bedRms = kind.startsWith('snow') ? 0.06 : kind === 'rain-storm' ? 0.13 : 0.16
  const g = bedRms / Math.max(Math.sqrt(sum / (len * 2)), 1e-9)
  for (const d of out) for (let i = 0; i < len; i++) { d[i] *= g; if ((i & 65535) === 0) yield }

  // ---------- events, rendered once and placed in the stereo field ----------
  const mono = new Float32Array(len)
  const place = (pan: number, gain: number) => { const gl = gain * Math.sqrt(0.5 - pan / 2), gr = gain * Math.sqrt(0.5 + pan / 2); for (let i = 0; i < len; i++) { out[0][i] += mono[i] * gl; out[1][i] += mono[i] * gr; mono[i] = 0 } }

  if (kind === 'rain-storm') {
    // intermittent thunder: often none, sometimes one, now and then two
    const roll = R(), n = roll < 0.3 ? 0 : roll < 0.82 ? 1 : 2
    const starts: number[] = []
    for (let k = 0; k < n; k++) { const t0 = 1.5 + R() * Math.max(1, seconds - 12); if (starts.every((s) => Math.abs(s - t0) > 8)) starts.push(t0) }
    for (const t0 of starts) {
      const far = R(), i0 = Math.floor(t0 * sr), dur = Math.floor((7 + far * 3) * sr)
      // a rumble made of several rolls; distant thunder starts softer and slower
      const rolls: { at: number; a: number; atk: number; tau: number }[] = []
      let at = 0
      for (let k = 0, m = 3 + Math.floor(R() * 4); k < m; k++) { rolls.push({ at, a: (k === 0 ? 1 : 0.35 + R() * 0.65) * (1 - k * 0.08), atk: 0.04 + far * 0.35 + R() * 0.15, tau: 0.7 + R() * 1.4 + far * 0.8 }); at += 0.25 + R() * 1.1 }
      const close = far < 0.4
      let b = 0, l1 = 0, l2 = 0, c1 = 0, c2 = 0, cx = 0
      const k1 = lpk(70 + (1 - far) * 110, sr), ck = lpk(2600, sr), chp = Math.exp(-TAU * 150 / sr)
      const cracks = close ? Array.from({ length: 2 + Math.floor(R() * 4) }, () => ({ at: R() * 0.35, a: 0.4 + R() * 0.6 })) : []
      for (let j = 0; j < dur && i0 + j < len; j++) {
        const t = j / sr, w = R() * 2 - 1
        b = (b + 0.02 * w) / 1.02; l1 += k1 * (b - l1); l2 += k1 * (l1 - l2)
        let e = 0
        for (const r of rolls) { const dt = t - r.at; if (dt > 0) e += r.a * Math.min(1, dt / r.atk) * Math.exp(-dt / r.tau) }
        let v = l2 * e * 26 * (0.75 + 0.25 * Math.sin(t * 7.7 + Math.sin(t * 2.3) * 2))
        if (close) {
          let ce = 0
          for (const c of cracks) { const dt = t - c.at; if (dt > 0) ce += c.a * Math.min(1, dt / 0.004) * Math.exp(-dt / 0.12) }
          c1 += ck * (w - c1); c2 = chp * (c2 + c1 - cx); cx = c1
          v += c2 * ce * 1.6
        }
        mono[i0 + j] += v * (1 - far * 0.45)
        if ((j & 8191) === 0) yield
      }
    }
    if (starts.length) place(R() * 0.6 - 0.3, 1)
  }

  if (kind.startsWith('snow')) {
    // the fireplace: a soft warm roar, clusters of tiny crackles, and the odd louder pop
    let roar = 0, roarHp = 0, ce = 0, c1 = 0, c1x = 0, c2 = 0
    const roarK = lpk(480, sr), roarH = lpk(90, sr), ceK = Math.exp(-1 / (sr * 0.0009)), cHp = Math.exp(-TAU * 1100 / sr), cLp = lpk(7000, sr)
    const pops: { f: number; a: number; age: number; ph: number }[] = []
    for (let i = 0; i < len; i++) {
      const t = i / sr, w = R() * 2 - 1
      const flick = 0.55 + 0.45 * drift(t, 0.45, 3)
      roar += roarK * (w - roar); roarHp += roarH * (roar - roarHp)
      let v = (roar - roarHp) * 0.55 * flick
      // crackles come in bursts: a fast-wandering rate between a few and a couple hundred per second
      const burst = drift(t, 0.6, 5), rate = 6 + 220 * burst * burst * burst
      if (R() < rate / sr) { const a = R(); ce += 0.2 + a * a * a * a * 1.6 }
      ce *= ceK
      const cr = w * ce
      c1 = cHp * (c1 + cr - c1x); c1x = cr; c2 += cLp * (c1 - c2)
      v += c2 * 0.5
      if (R() < 0.35 / sr) pops.push({ f: 160 + R() * 280, a: 0.25 + R() * 0.35, age: 0, ph: 0 })
      for (let k = pops.length - 1; k >= 0; k--) {
        const p = pops[k]; p.age += 1 / sr; p.ph += TAU * p.f / sr
        v += (Math.sin(p.ph) * Math.exp(-p.age / 0.022) + w * Math.exp(-p.age / 0.0025)) * p.a
        if (p.age > 0.15) pops.splice(k, 1)
      }
      mono[i] = v
      if ((i & 8191) === 0) yield
    }
    // set the fire's level from its own loudness, a bit left of center, close
    let fs = 0
    for (let i = 0; i < len; i++) { fs += mono[i] * mono[i]; if ((i & 65535) === 0) yield }
    place(-0.18, 0.075 / Math.max(Math.sqrt(fs / len), 1e-9))

    // faint sleigh bells far away, on some takes
    if (kind === 'snow-fire' && R() < 0.6) {
      const t0 = 3 + R() * Math.max(1, seconds - 10), span = 3.2 + R() * 1.5, i0 = Math.floor(t0 * sr)
      const bells = Array.from({ length: 4 }, () => 2600 + R() * 1800)
      const parts = [1, 2.32, 4.25, 6.63], pa = [1, 0.5, 0.28, 0.14]
      const hits: { at: number; a: number; bell: number }[] = []
      for (let at = 0; at < span; at += 0.12 + (hits.length % 2 ? 0.05 : 0) + R() * 0.02) hits.push({ at, a: 0.5 + R() * 0.5, bell: Math.floor(R() * 4) })
      const dur = Math.floor((span + 0.6) * sr)
      for (let j = 0; j < dur && i0 + j < len; j++) {
        const t = j / sr
        const swell = Math.sin(Math.PI * Math.min(1, t / (span + 0.4))) // drifts in and away
        let v = 0
        for (const h of hits) {
          const dt = t - h.at
          if (dt < 0 || dt > 0.45) continue
          const f = bells[h.bell], e = h.a * Math.exp(-dt / 0.11)
          for (let p = 0; p < 4; p++) v += Math.sin(TAU * f * parts[p] * dt) * pa[p] * e
        }
        mono[i0 + j] = v * swell
        if ((j & 8191) === 0) yield
      }
      // distance: soften the top and add a little room
      let s = 0
      const k = lpk(3200, sr), d1 = Math.floor(sr * 0.037), d2 = Math.floor(sr * 0.061)
      for (let i = i0; i < Math.min(len, i0 + dur + sr); i++) { s += k * (mono[i] - s); mono[i] = s + (i - d1 >= 0 ? mono[i - d1] * 0.32 : 0) + (i - d2 >= 0 ? mono[i - d2] * 0.2 : 0); if ((i & 8191) === 0) yield }
      place(0.35, 0.06)
    }
  }

  // ---------- soft-limit and short fades for crossfading ----------
  const fade = Math.floor(sr * 0.3)
  for (const d of out) for (let i = 0; i < len; i++) { const f = Math.min(1, i / fade, (len - 1 - i) / fade); d[i] = Math.tanh(d[i] * 1.15) / 1.15 * f; if ((i & 16383) === 0) yield }
  return out
}
