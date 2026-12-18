import 'fake-indexeddb/auto'
import { it, expect, beforeEach } from 'vitest'
import { db, importPackage } from './db'
import { readAnkiPackage } from './anki'
import { buildApkg } from './fixture'
import { bumpNewToday, newDoneToday } from './stats'
import { configureScheduler } from './scheduler'
import { dayKey, todayStats } from './stats'
import { exportProgress, importProgress } from './backup'
import { buildQueue, grade, previewIntervals, rebuildStates, stateFromLog, undoLast, fmtInterval } from './scheduler'

beforeEach(async () => {
  await db.delete(); await db.open()
  await importPackage(await readAnkiPackage(await buildApkg()))
  await rebuildStates()
})

it('replays imported history into a scheduled card', async () => {
  const c = await db.cards.get('1:0')
  expect(c!.fsrs).toBeTruthy()
  expect(c!.reps).toBe(2)
  const revs = await db.revlog.where('cardKey').equals('1:0').sortBy('ts')
  expect(stateFromLog(revs).due.getTime()).toBe(c!.due)
})

it('queues due reviews first, then new cards up to the limit', async () => {
  const q = await buildQueue(new Date(2030, 0, 1), { newLimit: 1 })
  expect(q.map((x) => x.key)).toEqual(['1:0', '2:1']) // new cards follow Anki's new position, suspended excluded
  expect((await buildQueue(new Date(2030, 0, 1), { newLimit: 9 })).map((x) => x.key)).toEqual(['1:0', '2:1', '2:0'])
  expect((await buildQueue(new Date(2030, 0, 1), { newLimit: 5, tag: 'Step1' })).map((x) => x.key)).toEqual(['1:0'])
})

it('grading a new card Good schedules it in the future and logs it', async () => {
  const now = new Date()
  const r = await grade('2:0', 3, 4000, now)
  expect(r.due).toBeGreaterThan(now.getTime())
  const log = await db.revlog.where('cardKey').equals('2:0').toArray()
  expect(log).toHaveLength(1)
  expect(log[0]).toMatchObject({ rating: 3, ms: 4000, source: 'app', synced: 0 })
  expect(await newDoneToday(now)).toBe(0)
  await bumpNewToday(now)
  await undoLast()
  expect(await newDoneToday(now)).toBe(0) // undoing a first review gives the new card back
  expect((await db.cards.get('2:0'))!.fsrs).toBeUndefined()
  expect(await db.revlog.where('cardKey').equals('2:0').count()).toBe(0)
})

it('previews four intervals that grow with the rating', async () => {
  const p = await previewIntervals('2:0', new Date())
  expect(Object.keys(p)).toEqual(['1', '2', '3', '4'])
  expect(p[1]).toMatch(/m$/)
})

it('formats intervals', () => {
  expect(fmtInterval(60_000)).toBe('1m')
  expect(fmtInterval(3 * 86_400_000)).toBe('3d')
  expect(fmtInterval(60 * 86_400_000)).toBe('2mo')
})

it('rebuilding everything matches rebuilding one card', async () => {
  const one = (await db.cards.get('1:0'))!.due
  await db.cards.update('1:0', { due: 0, fsrs: undefined })
  await rebuildStates()
  expect((await db.cards.get('1:0'))!.due).toBe(one)
})

it('uses Anki FSRS settings: higher desired retention means sooner reviews', async () => {
  configureScheduler({ retention: 0.8 })
  await rebuildStates(['1:0'])
  const relaxed = (await db.cards.get('1:0'))!.due
  configureScheduler({ retention: 0.97 })
  await rebuildStates(['1:0'])
  expect((await db.cards.get('1:0'))!.due).toBeLessThan(relaxed)
  configureScheduler({})
})

it('keeps per-day review counts for Today and the streak', async () => {
  const now = new Date()
  await grade('2:0', 3, 1000, now)
  await grade('2:1', 3, 1000, now)
  expect((await todayStats(20, now)).doneToday).toBe(2)
  await undoLast()
  expect((await todayStats(20, now)).doneToday).toBe(1)
  expect((await todayStats(20, now)).streak).toBe(1)
  expect(dayKey(now)).toMatch(/^\d{4}-\d{2}-\d{2}$/)
})

it('backs up and restores progress', async () => {
  await grade('2:0', 3, 1000, new Date())
  const json = await exportProgress()
  await db.revlog.clear()
  const r = await importProgress(json)
  expect(r.reviews).toBe(3)
  expect((await db.cards.get('2:0'))!.fsrs).toBeTruthy()
})
