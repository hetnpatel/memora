import { loadSettings } from '../settings'

let ctx: AudioContext | undefined
/** Tiny synthesized sound cues; silent unless "Sound cues" is on. */
export function cue(kind: 'flip' | 'chime') {
  if (!loadSettings().sounds || typeof AudioContext === 'undefined') return
  try {
    ctx ??= new AudioContext()
    const t = ctx.currentTime, g = ctx.createGain(), o = ctx.createOscillator()
    o.connect(g).connect(ctx.destination)
    if (kind === 'flip') {
      o.type = 'triangle'; o.frequency.setValueAtTime(900, t); o.frequency.exponentialRampToValueAtTime(500, t + 0.05)
      g.gain.setValueAtTime(0.05, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07); o.start(t); o.stop(t + 0.08)
    } else {
      o.type = 'sine'; o.frequency.setValueAtTime(880, t); o.frequency.setValueAtTime(1320, t + 0.18)
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9); o.start(t); o.stop(t + 0.95)
    }
  } catch { /* audio unavailable */ }
}
