import 'fake-indexeddb/auto'
import { it, expect } from 'vitest'
import { db, importPackage, kvGet } from './db'
import { readAnkiPackage } from './anki'
import { buildApkg } from './fixture'

it('imports once, maps history to card keys, and is idempotent', async () => {
  const pkg = await readAnkiPackage(await buildApkg())
  const r1 = await importPackage(pkg)
  expect(r1).toEqual({ cards: 4, revs: 2 })
  await importPackage(pkg)
  expect(await db.cards.count()).toBe(4)
  expect((await db.cards.get('3:0'))?.due).toBe(-1) // suspended never queues
  expect((await db.revlog.toArray()).every((r) => r.synced === 1)).toBe(true) // imported history is not uploaded
  expect(await db.revlog.count()).toBe(2)
  const revs = await db.revlog.where('cardKey').equals('1:0').toArray()
  expect(revs.map((r) => r.rating)).toEqual([3, 3])
  expect(revs[0].source).toBe('anki')
  expect((await db.cards.get('2:1'))?.deck).toBe('Step 1::Renal')
  expect((await db.media.get('1/a.png'))?.blob.size).toBe(3) // media is kept per deck
  expect((await db.notes.get(2))?.scope).toBe('1')
  expect(await kvGet('fsrsParams', null)).toMatchObject({ retention: 0.85 })
  expect(await kvGet('ankiday:2023-11-14', 0)).toBe(1) // imported history counts toward the streak
})

it('writes a big deck in study-ready batches: each batch has its notes, cards and history together', async () => {
  await db.delete(); await db.open()
  const pkg = await readAnkiPackage(await buildApkg())
  const seen: { keys: string[]; cardsInDb: number; notesOk: boolean; revsOk: boolean }[] = []
  let ready = 0
  await importPackage(pkg, undefined, {
    batchCards: 1,
    onReady: () => { ready++ },
    onBatch: async (keys) => {
      const rows = await db.cards.bulkGet(keys)
      const notes = await db.notes.bulkGet(rows.map((r) => r!.nid))
      seen.push({ keys, cardsInDb: rows.filter(Boolean).length, notesOk: notes.every(Boolean), revsOk: keys.includes('1:0') ? (await db.revlog.where('cardKey').equals('1:0').count()) === 2 : true })
    },
  })
  expect(seen.length).toBeGreaterThan(1)
  expect(seen.every((s) => s.cardsInDb === s.keys.length && s.notesOk && s.revsOk)).toBe(true)
  expect(seen.flatMap((s) => s.keys).sort()).toEqual((await db.cards.toCollection().primaryKeys()).sort())
  expect(ready).toBe(1)
})
