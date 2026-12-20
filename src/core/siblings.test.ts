import { it, expect } from 'vitest'
import { spaceSiblings } from './scheduler'

const ids = (r: { nid: number }[]) => r.map((x) => x.nid)
const adj = (r: { nid: number }[], prev?: number) => r.some((x, i) => x.nid === (i ? r[i - 1].nid : prev))

it('never puts cards from the same note back to back when it can avoid it', () => {
  const q = [1, 1, 1, 2, 2, 3, 4].map((nid, i) => ({ nid, i }))
  const out = spaceSiblings(q, (r) => r.nid)
  expect(out).toHaveLength(7)
  expect(adj(out)).toBe(false)
  expect(out[0].i).toBe(0) // the first card stays first
})

it('respects the card just studied', () => {
  const out = spaceSiblings([{ nid: 5 }, { nid: 6 }], (r) => r.nid, 5)
  expect(ids(out)).toEqual([6, 5])
})

it('leaves a queue of only siblings alone and keeps order otherwise', () => {
  expect(ids(spaceSiblings([{ nid: 1 }, { nid: 1 }], (r) => r.nid))).toEqual([1, 1])
  expect(ids(spaceSiblings([{ nid: 1 }, { nid: 2 }, { nid: 3 }], (r) => r.nid))).toEqual([1, 2, 3])
})
