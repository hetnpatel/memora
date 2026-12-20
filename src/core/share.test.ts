import 'fake-indexeddb/auto'
import { it, expect } from 'vitest'
import { db, importPackage } from './db'
import { readAnkiPackage } from './anki'
import { buildApkg } from './fixture'
import { packDeck, unpackDeck, isSharePath } from './share'

it('packs a deck with its notes, note types and pictures, and unpacks into a package that imports fresh', async () => {
  await db.delete(); await db.open()
  await importPackage(await readAnkiPackage(await buildApkg()))
  const { blob, info } = await packDeck('Step 1')
  expect(info).toMatchObject({ cards: 4, notes: 3, media: 1 })
  const pkg = await unpackDeck(await blob.arrayBuffer())
  expect(pkg.notes).toHaveLength(3)
  expect(pkg.cards).toHaveLength(4)
  expect(pkg.revlog).toEqual([]) // your history and progress are never shared
  expect(Object.values(pkg.decks)).toContain('Step 1::Renal')
  const media = []; for await (const m of pkg.media()) media.push(m)
  expect(media.map(([n, b]) => [n, b.size])).toEqual([['a.png', 3]])
  // a friend's fresh device
  await db.delete(); await db.open()
  await importPackage(pkg)
  expect(await db.cards.count()).toBe(4)
  expect((await db.cards.toArray()).every((c) => !c.fsrs)).toBe(true)
})

it('rejects links that are not a Memora share', () => {
  expect(isSharePath('2b1f8a4e-2c7d-4c55-9b0b-1f6d1c1c1c1c/7c9e6679-7425-40de-944b-e07fc1f90ae7.json.gz')).toBe(true)
  expect(isSharePath('../etc/passwd')).toBe(false)
  expect(isSharePath('https://evil.example/x.json.gz')).toBe(false)
})
