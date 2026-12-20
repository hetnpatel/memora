import 'fake-indexeddb/auto'
import { it, expect, beforeEach } from 'vitest'
import { db, importPackage } from './db'
import { readAnkiPackage } from './anki'
import { buildApkg } from './fixture'
import { rebuildStates } from './scheduler'
import { searchCards, setSuspended, toggleFlag, updateNote, bulkUpdate } from './browse'
import { pendingCount } from './syncstatus'

beforeEach(async () => {
  await db.delete(); await db.open()
  await importPackage(await readAnkiPackage(await buildApkg()))
  await rebuildStates()
})

it('finds cards by text and by tag', async () => {
  const r = await searchCards('pct')
  expect(r.map((x) => x.key)).toEqual(['1:0'])
  expect(r[0]).toMatchObject({ front: 'What is the PCT?', deck: 'Step 1::Renal', status: 'review' })
  expect((await searchCards('tag:step1')).map((x) => x.key)).toEqual(['1:0'])
  expect((await searchCards('glucose')).map((x) => x.key).sort()).toEqual(['2:0', '2:1'])
  expect((await searchCards('suspended')).map((x) => x.status)).toEqual(['suspended'])
})

it('suspends, unsuspends, flags and edits', async () => {
  await setSuspended('2:0', true)
  expect((await db.cards.get('2:0'))).toMatchObject({ suspended: true, due: -1 })
  await setSuspended('2:0', false)
  expect((await db.cards.get('2:0'))).toMatchObject({ suspended: false, due: 0 })
  await setSuspended('1:0', true); await setSuspended('1:0', false)
  expect((await db.cards.get('1:0'))!.due).toBeGreaterThan(0) // reviewed cards keep their schedule
  await toggleFlag('1:0')
  expect((await db.cards.get('1:0'))!.flagged).toBe(true)
  await updateNote(1, ['What is the proximal tubule?', 'PCT', ''])
  expect((await searchCards('proximal tubule?'))[0].front).toBe('What is the proximal tubule?')
})

it('counts reviews waiting to sync', async () => {
  expect(await pendingCount()).toBe(0) // imported history is never uploaded
  await db.revlog.put({ id: 5, cardKey: '1:0', rating: 3, ts: Date.now(), ms: 1, source: 'app', synced: 0 })
  expect(await pendingCount()).toBe(1)
})

it('suspends, flags and moves many cards at once, and puts them back', async () => {
  const keys = (await db.cards.toArray()).slice(0, 2).map((c) => c.key)
  expect(await bulkUpdate(keys, { suspend: true })).toBe(2)
  expect((await db.cards.bulkGet(keys)).every((c) => c!.suspended && c!.due === -1)).toBe(true)
  await bulkUpdate(keys, { suspend: false })
  expect((await db.cards.bulkGet(keys)).every((c) => !c!.suspended && c!.due !== -1)).toBe(true)
  await bulkUpdate(keys, { flag: true })
  expect((await db.cards.bulkGet(keys)).every((c) => c!.flagged)).toBe(true)
  await bulkUpdate(keys, { deck: '  Step 1::Renal  ' })
  expect((await db.cards.bulkGet(keys)).map((c) => c!.deck)).toEqual(['Step 1::Renal', 'Step 1::Renal'])
  await expect(bulkUpdate(keys, { deck: '   ' })).rejects.toThrow()
})
