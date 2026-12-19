import 'fake-indexeddb/auto'
import { it, expect, beforeEach } from 'vitest'
import { db, dayKey, kvSet, type CardRow, type RevRow } from './db'
import { rebuildStates } from './scheduler'
import { topicOf, forecast, heatmap, mastery, weeklyTrend, recall, leeches, timeSinks, plan, pace, cramKeys, unlockUWorld } from './insights'

const NOW = new Date(2026, 11, 17, 12)
const D = 86_400_000
const card = (key: string, tags: string[], extra: Partial<CardRow> = {}): CardRow =>
  ({ key, nid: Number(key.split(':')[0]), ord: 0, mid: 'm', deck: 'D', tags, due: 0, reps: 0, lapses: 0, newPos: 0, ...extra })
let id = 1
const rev = (cardKey: string, rating: 1 | 2 | 3 | 4, daysAgo: number, ms = 8000): RevRow =>
  ({ id: id++, cardKey, rating, ts: NOW.getTime() - daysAgo * D, ms, source: 'app', synced: 0 })

beforeEach(async () => { await db.delete(); await db.open() })

it('finds a readable topic from AnKing and plain tags', () => {
  expect(topicOf(['#AK_Step1_v12::#B&B::01_Biochem', '#AK_Step1_v12::^Systems::Renal'])).toBe('Renal')
  expect(topicOf(['Pharm', 'Step1'])).toBe('Pharm')
  expect(topicOf(['402586', 'Cardio'])).toBe('Cardio')
  expect(topicOf(['402586', 'Deck::1234::Renal_Physiology'])).toBe('Renal Physiology')
  expect(topicOf(['402586'])).toBe('Untagged')
  expect(topicOf(['marked', 'leech', 'Pharm'])).toBe('Pharm')
  expect(topicOf(['#AK_Step2_v12::03_Cardio_Vascular'])).toBe('Cardio Vascular')
  expect(topicOf([])).toBe('Untagged')
})

it('forecasts reviews per day, folding overdue cards into today', async () => {
  await db.cards.bulkPut([card('1:0', [], { due: NOW.getTime() - 3 * D }), card('2:0', [], { due: NOW.getTime() + 1000 }), card('3:0', [], { due: NOW.getTime() + 2 * D }), card('4:0', [], { due: -1 })])
  expect((await forecast(NOW, 4)).map((d) => d.count)).toEqual([2, 0, 1, 0])
})

it('builds a heatmap from per-day counts', async () => {
  await kvSet(`day:${dayKey(NOW)}`, 30)
  await kvSet(`ankiday:${dayKey(NOW.getTime() - D)}`, 5)
  const h = await heatmap(NOW, 2)
  expect(h).toHaveLength(14)
  expect(h[13]).toMatchObject({ day: dayKey(NOW), count: 30 })
  expect(h[12].count).toBe(5)
})

it('scores mastery per topic from recent reviews', async () => {
  await db.cards.bulkPut([card('1:0', ['Renal']), card('2:0', ['Renal']), card('3:0', ['Pharm'])])
  await db.revlog.bulkPut([rev('1:0', 3, 1), rev('1:0', 1, 2), rev('2:0', 3, 3), rev('2:0', 3, 4), rev('2:0', 1, 5), rev('3:0', 3, 1), rev('1:0', 3, 90)])
  const m = await mastery(NOW)
  expect(m.find((t) => t.topic === 'Renal')).toMatchObject({ reviews: 5, pct: 60, cards: 2 })
  expect(m.find((t) => t.topic === 'Pharm')).toMatchObject({ reviews: 1, pct: undefined })
  expect(m[0].topic).toBe('Renal') // scored topics first, weakest first
})

it('tracks weekly retention', async () => {
  await db.cards.put(card('1:0', ['Renal']))
  await db.revlog.bulkPut([rev('1:0', 3, 1), rev('1:0', 1, 2), rev('1:0', 3, 8)])
  const t = await weeklyTrend(NOW, 2)
  expect(t.map((w) => w.pct)).toEqual([100, 50])
})

it('finds leeches and time sinks', async () => {
  await db.cards.bulkPut([card('1:0', [], { lapses: 5, due: 5 }), card('2:0', [], { lapses: 1, due: 5 }), card('3:0', [], { lapses: 4, due: -1 })])
  await db.revlog.bulkPut([rev('2:0', 3, 1, 40_000), rev('2:0', 3, 2, 35_000), rev('1:0', 3, 1, 50_000)])
  expect(await leeches()).toEqual(['1:0'])
  expect(await timeSinks(NOW)).toEqual(['2:0'])
})

it('estimates the daily plan and exam pace', () => {
  expect(plan({ due: 182, newLeft: 40, avgReviewSec: 10, avgNewSec: 30, focusMin: 25 })).toEqual({ minutes: 51, blocks: 3 })
  const p = pace({ newRemaining: 600, newPerDay: 20, examDate: '2027-01-10', now: NOW })
  expect(p.finish).toBe('2027-01-16')
  expect(p.behind).toBe(true)
  expect(p.neededPerDay).toBe(25)
  expect(pace({ newRemaining: 0, newPerDay: 20, examDate: '', now: NOW }).behind).toBe(false)
})

it('picks the weakest reviewed cards for cram mode', async () => {
  await db.cards.bulkPut([card('1:0', []), card('2:0', []), card('3:0', [])])
  await db.revlog.bulkPut([rev('1:0', 3, 40), rev('2:0', 3, 2), rev('2:0', 3, 1)])
  await rebuildStates()
  expect(await cramKeys(NOW, 5)).toEqual(['1:0', '2:0'])
})

it('unlocks cards for missed UWorld questions', async () => {
  await db.cards.bulkPut([
    card('1:0', ['#AK_Step1_v12::#UWorld::Step::1234'], { suspended: true, due: -1 }),
    card('2:0', ['#AK_Step1_v12::#UWorld::Step::12345'], { suspended: true, due: -1 }),
    card('3:0', ['#AK_Step1_v12::#UWorld::Step::999']),
  ])
  const keys = await unlockUWorld('1234, 999')
  expect(keys.sort()).toEqual(['1:0', '3:0'])
  expect(await db.cards.get('1:0')).toMatchObject({ suspended: false, due: 0 })
  expect((await db.cards.get('2:0'))!.suspended).toBe(true)
})

it('sums up recall this month against the month before', async () => {
  await db.revlog.bulkAdd([rev('1:0', 3, 2), rev('1:0', 3, 5), rev('1:0', 1, 9), rev('1:0', 4, 20), rev('2:0', 1, 40), rev('2:0', 3, 45)])
  expect(await recall(NOW)).toEqual({ pct: 75, reviews: 4, prev: 50 })
  await db.revlog.clear()
  expect(await recall(NOW)).toEqual({ pct: undefined, reviews: 0, prev: undefined })
})
