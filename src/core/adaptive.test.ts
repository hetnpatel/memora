import { it, expect } from 'vitest'
import { shouldSuggestBreak, breakPrompt, PROMPTS } from './adaptive'

it('suggests an early break only after 10 minutes and a dip in accuracy', () => {
  const dip = [3, 1, 1, 3, 1, 3, 1, 1, 3, 1, 3, 1] // 5 of 12 correct
  expect(shouldSuggestBreak(dip, 11 * 60_000)).toBe(true)
  expect(shouldSuggestBreak(dip, 6 * 60_000)).toBe(false)
  expect(shouldSuggestBreak([3, 3, 3, 3, 3, 3, 3, 3, 3, 1, 1, 1], 15 * 60_000)).toBe(false) // 75%
  expect(shouldSuggestBreak([1, 1, 1], 15 * 60_000)).toBe(false) // too few answers to judge
})

it('rotates break prompts by block', () => {
  expect(breakPrompt(1)).toBe(PROMPTS[0])
  expect(breakPrompt(2)).toBe(PROMPTS[1])
  expect(breakPrompt(PROMPTS.length + 1)).toBe(PROMPTS[0])
})
