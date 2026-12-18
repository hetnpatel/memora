import 'fake-indexeddb/auto'
import { it, expect, beforeEach } from 'vitest'
import { db, importPackage, kvGet, dayKey } from './db'
import { readAnkiPackage } from './anki'
import { buildApkg } from './fixture'
import { rebuildStates, grade, undoRev } from './scheduler'
import { todayStats } from './stats'

beforeEach(async () => {
  await db.delete(); await db.open()
  await importPackage(await readAnkiPackage(await buildApkg()))
  await rebuildStates()
})

it('keeps a load-balanced due date when the card is rescheduled from history', async () => {
  const { id } = await grade('1:0', 3, 1000, new Date())
  const row = (await db.cards.get('1:0'))!
  const shifted = row.due + 86_400_000
  await db.cards.update('1:0', { due: shifted, dueShift: 86_400_000 + (row.dueShift ?? 0), shiftFor: id })
  await rebuildStates(['1:0'])
  expect((await db.cards.get('1:0'))!.due).toBe(shifted)
})

it('counts only true reviews toward the daily review limit, and undo takes them back', async () => {
  const now = new Date()
  const a = await grade('2:0', 3, 1000, now) // new card: not a review
  expect(await kvGet(`rev:${dayKey(now)}`, 0)).toBe(0)
  await db.cards.update('1:0', { due: now.getTime() - 1000 })
  const b = await grade('1:0', 3, 1000, now) // a reviewed card: counts
  expect(await kvGet(`rev:${dayKey(now)}`, 0)).toBe(1)
  expect((await todayStats(20, now)).reviewsDoneToday).toBe(1)
  await undoRev(b.id)
  expect(await kvGet(`rev:${dayKey(now)}`, 0)).toBe(0)
  await undoRev(a.id)
  expect(await db.revlog.where('cardKey').equals('2:0').count()).toBe(0)
})

it('undoes the exact review it is given, not just the newest one', async () => {
  const now = new Date()
  const a = await grade('2:0', 3, 1000, now)
  await grade('2:1', 3, 1000, new Date(now.getTime() + 1000))
  await undoRev(a.id)
  expect(await db.revlog.where('cardKey').equals('2:0').count()).toBe(0)
  expect(await db.revlog.where('cardKey').equals('2:1').count()).toBe(1)
})

it('Today counts respect the study deck and the review cap', async () => {
  const later = new Date(2030, 0, 1)
  expect((await todayStats(20, later, { deck: 'Nope' })).due).toBe(0)
  expect((await todayStats(20, later, { deck: 'Nope' })).newLeft).toBe(0)
  expect((await todayStats(20, later, { deck: 'Step 1' })).due).toBe(1)
  expect((await todayStats(20, later, { reviewLimit: 1, reviewsDone: 1 })).due).toBe(0)
})
