import { it, expect } from 'vitest'
import { pomodoroReducer, initPomodoro, blockSummary } from './pomodoro'

const cfg = { focusMin: 25, breakMin: 5 }
const T = 1_000_000

it('runs focus → break → idle with the right lengths', () => {
  let s = pomodoroReducer(initPomodoro(cfg), { type: 'start', now: T })
  expect(s.phase).toBe('focus')
  expect(s.endsAt).toBe(T + 25 * 60_000)
  s = pomodoroReducer(s, { type: 'tick', now: T + 25 * 60_000 })
  expect(s.phase).toBe('break')
  expect(s.endsAt).toBe(T + 30 * 60_000)
  s = pomodoroReducer(s, { type: 'tick', now: T + 30 * 60_000 })
  expect(s.phase).toBe('idle')
  expect(s.block).toBe(2)
})

it('summarises the block and names the weakest tag', () => {
  let s = pomodoroReducer(initPomodoro(cfg), { type: 'start', now: T })
  for (const [r, tags] of [[3, ['Renal']], [1, ['Renal']], [1, ['Renal']], [3, ['Pharm']], [4, ['Pharm']]] as const)
    s = pomodoroReducer(s, { type: 'record', rating: r, ms: 6000, tags: [...tags] })
  expect(blockSummary(s)).toEqual({ cards: 5, pct: 60, avgSec: 6, weakest: { tag: 'Renal', pct: 33 } })
})

it('skip ends focus early and starts the next block from a break', () => {
  let s = pomodoroReducer(initPomodoro(cfg), { type: 'start', now: T })
  s = pomodoroReducer(s, { type: 'skip', now: T + 1000 })
  expect(s.phase).toBe('break')
  s = pomodoroReducer(s, { type: 'skip', now: T + 2000 })
  expect(s.phase).toBe('focus')
  expect(s.block).toBe(2)
  expect(blockSummary(s).cards).toBe(0)
})
