import { describe, expect, it } from 'vitest'
import { interleave } from './scheduler'

describe('interleave', () => {
  it('breaks up runs of the same topic while keeping every card', () => {
    const q = ['a1', 'a2', 'a3', 'b1', 'b2', 'c1']
    const out = interleave(q, (s) => s[0])
    expect(out.slice().sort()).toEqual(q.slice().sort())
    for (let i = 1; i < 4; i++) expect(out[i][0]).not.toBe(out[i - 1][0])
  })
  it('leaves a single-topic queue in order', () => {
    expect(interleave(['a1', 'a2', 'a3'], (s) => s[0])).toEqual(['a1', 'a2', 'a3'])
  })
})
