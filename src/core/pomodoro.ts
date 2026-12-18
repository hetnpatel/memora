import { useEffect, useReducer, useState } from 'react'

export type PomoCfg = { focusMin: number; breakMin: number }
type Stats = { cards: number; correct: number; ms: number; tags: Record<string, [number, number]> }
export type PomoState = { cfg: PomoCfg; phase: 'idle' | 'focus' | 'break'; endsAt: number; block: number; stats: Stats; last?: Stats }
export type PomoAction =
  | { type: 'start' | 'tick' | 'skip'; now: number }
  | { type: 'record' | 'unrecord'; rating: number; ms: number; tags: string[] }

const empty = (): Stats => ({ cards: 0, correct: 0, ms: 0, tags: {} })
export const initPomodoro = (cfg: PomoCfg): PomoState => ({ cfg, phase: 'idle', endsAt: 0, block: 1, stats: empty() })

const focus = (s: PomoState, now: number, block = s.block): PomoState => ({ ...s, phase: 'focus', block, endsAt: now + s.cfg.focusMin * 60_000, stats: empty() })
const brk = (s: PomoState, now: number): PomoState => ({ ...s, phase: 'break', endsAt: now + s.cfg.breakMin * 60_000, last: s.stats })

export function pomodoroReducer(s: PomoState, a: PomoAction): PomoState {
  switch (a.type) {
    case 'start': return focus(s, a.now)
    case 'tick':
      if (s.phase === 'focus' && a.now >= s.endsAt) return brk(s, a.now)
      if (s.phase === 'break' && a.now >= s.endsAt) return { ...s, phase: 'idle', block: s.block + 1 }
      return s
    case 'skip':
      if (s.phase === 'focus') return brk(s, a.now)
      if (s.phase === 'break') return focus(s, a.now, s.block + 1)
      return focus(s, a.now)
    case 'unrecord': {
      const st = s.stats, ok = a.rating > 1 ? 1 : 0, tags = { ...st.tags }
      for (const t of a.tags) { const [c, n] = tags[t] ?? [0, 0]; if (n <= 1) delete tags[t]; else tags[t] = [c - ok, n - 1] }
      return { ...s, stats: { cards: Math.max(0, st.cards - 1), correct: Math.max(0, st.correct - ok), ms: Math.max(0, st.ms - a.ms), tags } }
    }
    case 'record': {
      const st = s.stats, ok = a.rating > 1 ? 1 : 0, tags = { ...st.tags }
      for (const t of a.tags) { const [c, n] = tags[t] ?? [0, 0]; tags[t] = [c + ok, n + 1] }
      return { ...s, stats: { cards: st.cards + 1, correct: st.correct + ok, ms: st.ms + a.ms, tags } }
    }
  }
}

/** Stats for the block in progress, or the one just finished during a break. */
export function blockSummary(s: PomoState) {
  const st = s.phase === 'break' && s.last ? s.last : s.stats
  let weakest: { tag: string; pct: number } | undefined
  for (const [tag, [c, n]] of Object.entries(st.tags)) {
    const pct = Math.round((100 * c) / n)
    if (n >= 2 && (!weakest || pct < weakest.pct)) weakest = { tag, pct }
  }
  return { cards: st.cards, pct: st.cards ? Math.round((100 * st.correct) / st.cards) : 0, avgSec: st.cards ? Math.round(st.ms / st.cards / 100) / 10 : 0, weakest }
}

export function usePomodoro(cfg: PomoCfg) {
  const [s, dispatch] = useReducer(pomodoroReducer, cfg, initPomodoro)
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (s.phase === 'idle') return
    const id = setInterval(() => { const t = Date.now(); setNow(t); dispatch({ type: 'tick', now: t }) }, 500)
    return () => clearInterval(id)
  }, [s.phase])
  return { ...s, dispatch, remainingMs: Math.max(0, s.endsAt - now), summary: blockSummary(s) }
}
