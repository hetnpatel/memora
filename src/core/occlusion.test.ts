import 'fake-indexeddb/auto'
import { it, expect, beforeEach } from 'vitest'
import { db } from './db'
import { createOcclusion, renderOcclusion } from './occlusion'
import { loadCard } from './cardview'

beforeEach(async () => { await db.delete(); await db.open() })

it('makes one card per hidden label and keeps the picture', async () => {
  const keys = await createOcclusion(new Blob(['x'], { type: 'image/png' }), [{ x: 10, y: 10, w: 20, h: 8 }, { x: 50, y: 60, w: 15, h: 6 }, { x: 1, y: 1, w: 0.1, h: 5 }], 'Brachial plexus')
  expect(keys).toHaveLength(2) // the sliver of a box is dropped
  expect(await db.cards.count()).toBe(2)
  expect(await db.media.count()).toBe(1)
  await expect(createOcclusion(new Blob(['x']), [])).rejects.toThrow()
})

it('covers every label, asks one, and uncovers it on the answer', () => {
  const f = ['<img src="io-1.png">', JSON.stringify([{ x: 1, y: 2, w: 3, h: 4 }, { x: 5, y: 6, w: 7, h: 8 }]), 'Heart']
  const q = renderOcclusion(f, 1, 'q', () => 'blob:pic')
  expect(q).toContain('blob:pic')
  expect(q.match(/position:absolute/g)).toHaveLength(2)
  expect(q).toContain('>?<')
  const a = renderOcclusion(f, 1, 'a', () => 'blob:pic')
  expect(a).not.toContain('>?<')
  expect(a).toContain('border:3px solid')
})

it('shows your own note under the answer', async () => {
  const [k] = await createOcclusion(new Blob(['x'], { type: 'image/png' }), [{ x: 10, y: 10, w: 20, h: 8 }])
  await db.cards.update(k, { myNote: 'C5–C6 <roots>' })
  const v = await loadCard((await db.cards.get(k))!)
  expect(v.a).toContain('Your note')
  expect(v.a).toContain('&lt;roots&gt;')
  expect(v.q).not.toContain('Your note')
})
