import 'fake-indexeddb/auto'
import { it, expect, beforeEach } from 'vitest'
import { db, importPackage, dayKey } from './db'
import { readAnkiPackage } from './anki'
import { buildApkg } from './fixture'
import { rebuildStates, buildQueue, grade, balancedDue } from './scheduler'
import { loadCard } from './cardview'
import { customKeys, addCard, cardHistory, listDecks, listRootDecks, deleteDeck, weakSpotKeys } from './study'

beforeEach(async () => {
  await db.delete(); await db.open()
  await importPackage(await readAnkiPackage(await buildApkg()))
  await rebuildStates()
})
const LATER = new Date(2030, 0, 1)

it('buries sibling cards: one card per note in a session', async () => {
  const q = await buildQueue(LATER, { newLimit: 9, burySiblings: true })
  expect(q.map((c) => c.key)).toEqual(['1:0', '2:1']) // 2:0 is a sibling of 2:1
  const all = await buildQueue(LATER, { newLimit: 9 })
  expect(all).toHaveLength(3)
})

it('buries siblings of cards already reviewed today', async () => {
  await grade('2:1', 3, 1000, new Date())
  const q = await buildQueue(new Date(), { newLimit: 9, burySiblings: true })
  expect(q.map((c) => c.key)).not.toContain('2:0')
})

it('caps reviews per day', async () => {
  const q = await buildQueue(LATER, { newLimit: 0, reviewLimit: 0, reviewsDoneToday: 0 })
  expect(q).toEqual([])
  expect(await buildQueue(LATER, { newLimit: 0, reviewLimit: 5, reviewsDoneToday: 4 })).toHaveLength(1)
})

it('can quiz basic cards in reverse on alternate reviews', async () => {
  const c = (await db.cards.get('1:0'))! // reps = 2 → front first
  expect((await loadCard(c, { reverse: true })).q).toContain('What is the PCT?')
  expect((await loadCard({ ...c, reps: 3 }, { reverse: true })).q).toContain('Proximal tubule')
  expect((await loadCard({ ...c, reps: 3 }, { reverse: false })).q).toContain('What is the PCT?')
})

it('builds custom study sets from decks, flags and recent misses', async () => {
  await db.cards.update('2:0', { flagged: true })
  expect(await customKeys({ flagged: true })).toEqual(['2:0'])
  await grade('2:1', 1, 1000, new Date())
  expect(await customKeys({ missedDays: 7 })).toEqual(['2:1'])
  expect((await customKeys({ decks: ['Step 1::Renal'] })).length).toBe(3)
  expect(await listDecks()).toEqual([{ deck: 'Step 1::Renal', cards: 3 }])
})

it('adds a quick card as a new basic card', async () => {
  const key = await addCard('What does ADH act on?', 'Collecting duct V2 receptors')
  const c = (await db.cards.get(key))!
  expect(c).toMatchObject({ deck: 'My cards', due: 0 })
  expect((await loadCard(c)).q).toContain('What does ADH act on?')
})

it('lists a card’s review history, newest first', async () => {
  const h = await cardHistory('1:0')
  expect(h.map((r) => r.rating)).toEqual([3, 3])
  expect(h[0].ts).toBeGreaterThan(h[1].ts)
})

it('balances review load by moving a due date to the lightest nearby day', async () => {
  const now = new Date(2026, 11, 17, 12)
  const D = 86_400_000
  const target = new Date(now.getTime() + 20 * D)
  await db.cards.bulkPut(Array.from({ length: 30 }, (_, i) => ({ key: `9${i}:0`, nid: 900 + i, ord: 0, mid: 'm', deck: 'D', tags: [], due: target.getTime(), reps: 1, lapses: 0, newPos: 0 })))
  const d = await balancedDue(target, now)
  expect(dayKey(d)).not.toBe(dayKey(target))
  expect(Math.abs(d.getTime() - target.getTime())).toBeLessThanOrEqual(2 * D + 1)
  expect(await balancedDue(new Date(now.getTime() + D), now)).toEqual(new Date(now.getTime() + D)) // short intervals stay put
})

it('removes a whole deck with its history, notes and images, and keeps other decks', async () => {
  await addCard('Mine', 'Kept')
  const roots = await listRootDecks()
  const imported = roots.find((r) => r.deck !== 'My cards')!
  const revsBefore = await db.revlog.count()
  const removed = await deleteDeck(imported.deck)
  expect(removed).toBe(imported.cards)
  expect((await listRootDecks()).map((r) => r.deck)).toEqual(['My cards'])
  expect(await db.cards.count()).toBe(1)
  expect(await db.notes.count()).toBe(1)
  expect(await db.revlog.count()).toBeLessThanOrEqual(revsBefore)
  const keep = (await db.cards.toArray())[0].key
  expect((await db.revlog.toArray()).every((r) => r.cardKey === keep)).toBe(true)
  expect(await db.media.count()).toBe(0)
})

it('builds a weak-spot block from cards you mixed up, grouped by topic, newest misses only', async () => {
  const keys = (await db.cards.toArray()).map((c) => c.key)
  const now = Date.now()
  await db.revlog.bulkAdd([
    { id: 9001, cardKey: keys[0], rating: 1, ts: now - 1000, ms: 1, source: 'app', synced: 0, why: 'mixed' },
    { id: 9002, cardKey: keys[1], rating: 1, ts: now - 2000, ms: 1, source: 'app', synced: 0, why: 'unknown' },
    { id: 9003, cardKey: keys[2], rating: 1, ts: now - 90 * 86_400_000, ms: 1, source: 'app', synced: 0, why: 'mixed' },
  ])
  expect(await weakSpotKeys(30)).toEqual([keys[0]])
  await db.cards.update(keys[0], { due: -1 }) // suspended cards are left out
  expect(await weakSpotKeys(30)).toEqual([])
})
