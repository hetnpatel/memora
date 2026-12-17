import { it, expect } from 'vitest'
import { streak, dayKey } from './stats'

it('counts consecutive study days, allowing today to be pending', () => {
  const t = new Date(2026, 11, 16)
  const day = (n: number) => dayKey(new Date(2026, 11, 16 - n))
  expect(streak(new Set([day(0), day(1), day(2)]), t)).toBe(3)
  expect(streak(new Set([day(1), day(2)]), t)).toBe(2)
  expect(streak(new Set([day(2)]), t)).toBe(0)
})
