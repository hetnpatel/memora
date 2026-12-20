import { it, expect } from 'vitest'
import { SearchIndex, editDistance } from './search'

const idx = () => {
  const s = new SearchIndex()
  s.add(1, 'Furosemide acts on the thick ascending limb of the loop of Henle')
  s.add(2, 'Hydrochlorothiazide acts on the distal convoluted tubule')
  s.add(3, 'ACE inhibitor cough is caused by increased bradykinin')
  s.add(4, 'Spironolactone blocks aldosterone in the collecting duct')
  return s
}

it('finds notes by word prefixes, every word required, best matches first', () => {
  const s = idx()
  expect(s.query('furo')).toEqual([1])
  expect(s.query('acts on')).toEqual(expect.arrayContaining([1, 2]))
  expect(s.query('acts tubule')).toEqual([2])
  expect(s.query('zzz')).toEqual([])
})

it('corrects typos to the closest indexed words', () => {
  const s = idx()
  expect(s.correct('furosmide')).toBe('furosemide')
  expect(s.correct('bradykinen cough')).toBe('bradykinin cough')
  expect(s.correct('qqqqqq')).toBeUndefined()
})

it('updates a note in place', () => {
  const s = idx()
  s.add(3, 'Angioedema is a rare side effect')
  expect(s.query('bradykinin')).toEqual([])
  expect(s.query('angioedema')).toEqual([3])
})

it('measures edit distance with swaps counted once', () => {
  expect(editDistance('renal', 'renal')).toBe(0)
  expect(editDistance('renla', 'renal')).toBe(1)
  expect(editDistance('cardio', 'cardiac')).toBe(2)
})
