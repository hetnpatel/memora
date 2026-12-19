import { it, expect } from 'vitest'
import { streak, streakInfo, dayKey } from './stats'

it('counts consecutive study days, allowing today to be pending', () => {
  const t = new Date(2026, 11, 16)
  const day = (n: number) => dayKey(new Date(2026, 11, 16 - n))
  expect(day(0)).toBe('2026-12-16')
  expect(streak(new Set([day(0), day(1), day(2)]), t)).toBe(3)
  expect(streak(new Set([day(1), day(2)]), t)).toBe(2)
  // one missed day a week is forgiven (a streak freeze) as long as the day before it was studied
  expect(streak(new Set([day(2)]), t)).toBe(1)
  expect(streak(new Set([day(0), day(2), day(3)]), t)).toBe(3)
  expect(streak(new Set([day(3)]), t)).toBe(0)
  // a second gap within the same 7 days ends the streak
  expect(streak(new Set([day(0), day(2), day(4), day(5)]), t)).toBe(2)
  // gaps a week apart are each forgiven
  expect(streak(new Set([day(0), day(2), day(3), day(4), day(5), day(6), day(7), day(8), day(10)]), t)).toBe(9)
  expect(streakInfo(new Set([day(0), day(2)]), t).frozen).toEqual([day(1)])
})
