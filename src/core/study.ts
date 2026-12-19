import { db, type CardRow, type RevRow } from './db'
import { topicOf } from './insights'

const D = 86_400_000
export type CustomOpts = { decks?: string[]; topics?: string[]; flagged?: boolean; missedDays?: number; limit?: number }

/** Pure filter, so a screen can load cards once and re-filter instantly on every tap. */
export function filterCustom(rows: CardRow[], o: CustomOpts, missed?: Set<string>): string[] {
  const inDeck = (c: CardRow) => !o.decks?.length || o.decks.some((d) => c.deck === d || c.deck.startsWith(d + '::'))
  return rows.filter((c) => c.due !== -1 && inDeck(c) && (!o.flagged || !!c.flagged) && (!o.missedDays || !!missed?.has(c.key)) && (!o.topics?.length || o.topics.includes(topicOf(c.tags))))
    .sort((a, b) => (a.due || Infinity) - (b.due || Infinity) || a.newPos - b.newPos).slice(0, o.limit ?? 200).map((c) => c.key)
}
export const missedSince = async (days: number) => new Set((await db.revlog.where('ts').above(Date.now() - days * D).filter((r) => r.rating === 1).toArray()).map((r) => r.cardKey))

/** Cards matching every chosen filter (suspended cards excluded), most overdue first. */
export async function customKeys(o: CustomOpts): Promise<string[]> {
  return filterCustom(await db.cards.toArray(), o, o.missedDays ? await missedSince(o.missedDays) : undefined)
}

/**
 * Weak spots: cards you tagged "Confused it" recently, grouped by topic (then deck) so look-alike
 * facts come up side by side and you can compare them. Suspended cards are left out.
 */
export async function weakSpotKeys(days = 30, limit = 60): Promise<string[]> {
  const since = Date.now() - days * D
  const keys = new Set((await db.revlog.where('ts').above(since).filter((r) => r.why === 'mixed').toArray()).map((r) => r.cardKey))
  const rows = ((await db.cards.bulkGet([...keys])).filter(Boolean) as CardRow[]).filter((c) => c.due !== -1)
  return rows.sort((a, b) => topicOf(a.tags).localeCompare(topicOf(b.tags)) || a.deck.localeCompare(b.deck) || a.nid - b.nid).slice(0, limit).map((c) => c.key)
}

export async function listDecks(): Promise<{ deck: string; cards: number }[]> {
  const by = new Map<string, number>()
  await db.cards.each((c) => { if (c.due !== -1) by.set(c.deck, (by.get(c.deck) ?? 0) + 1) })
  return [...by].sort((a, b) => a[0].localeCompare(b[0])).map(([deck, cards]) => ({ deck, cards }))
}

const QUICK_MODEL = 'memora-basic'
/** Creates a basic card in "My cards" that shows up first among new cards. Returns its key. */
export async function addCard(front: string, back: string): Promise<string> {
  if (!(await db.models.get(QUICK_MODEL))) {
    await db.models.put({ id: QUICK_MODEL, name: 'Basic (Memora)', type: 0, css: '', flds: ['Front', 'Back'], tmpls: [{ name: 'Card 1', qfmt: '{{Front}}', afmt: '{{FrontSide}}<hr id=answer>{{Back}}' }] })
  }
  const nid = Date.now()
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>')
  await db.notes.put({ id: nid, mid: QUICK_MODEL, fields: [esc(front), esc(back)], tags: ['Memora'], scope: 'memora' })
  const key = `${nid}:0`
  await db.cards.put({ key, nid, ord: 0, mid: QUICK_MODEL, deck: 'My cards', tags: ['Memora'], due: 0, reps: 0, lapses: 0, newPos: 0 })
  return key
}

export const cardHistory = async (key: string): Promise<RevRow[]> => (await db.revlog.where('cardKey').equals(key).sortBy('ts')).reverse()

/** Topics across all active cards, biggest first. */
export async function listTopics(): Promise<{ topic: string; cards: number }[]> {
  const by = new Map<string, number>()
  await db.cards.each((c) => { if (c.due !== -1) { const t = topicOf(c.tags); by.set(t, (by.get(t) ?? 0) + 1) } })
  return [...by].sort((a, b) => b[1] - a[1]).map(([topic, cards]) => ({ topic, cards }))
}

/** A random practice set: reviewed cards when there are enough, else any active cards. */
export async function examKeys(n: number): Promise<string[]> {
  const all = await db.cards.filter((c) => c.due !== -1).toArray()
  const reviewed = all.filter((c) => c.fsrs)
  const pool = (reviewed.length >= n ? reviewed : all).map((c) => c.key)
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]] }
  return pool.slice(0, n)
}

/** Top-level decks (subdecks rolled up), for managing what is on this device. */
export async function listRootDecks(): Promise<{ deck: string; cards: number }[]> {
  const by = new Map<string, number>()
  await db.cards.each((c) => { const root = c.deck.split('::')[0]; by.set(root, (by.get(root) ?? 0) + 1) })
  return [...by].sort((a, b) => a[0].localeCompare(b[0])).map(([deck, cards]) => ({ deck, cards }))
}

/**
 * Removes a deck and all its subdecks from this device: its cards, their review history,
 * notes no other card uses, and images no remaining note needs. Returns how many cards were removed.
 */
export async function deleteDeck(root: string): Promise<number> {
  const inDeck = (d: string) => d === root || d.startsWith(root + '::')
  const gone = await db.cards.filter((c) => inDeck(c.deck)).toArray()
  if (!gone.length) return 0
  const keys = gone.map((c) => c.key), nids = [...new Set(gone.map((c) => c.nid))]
  await db.transaction('rw', db.cards, db.revlog, db.notes, async () => {
    for (let i = 0; i < keys.length; i += 2000) {
      const part = keys.slice(i, i + 2000)
      await db.cards.bulkDelete(part)
      await db.revlog.where('cardKey').anyOf(part).delete()
    }
    const still = new Set((await db.cards.where('nid').anyOf(nids).toArray()).map((c) => c.nid))
    await db.notes.bulkDelete(nids.filter((n) => !still.has(n)))
  })
  // images live under "<import scope>/<name>": drop a scope's images once no note from it remains
  const scopes = new Set<string>()
  await db.notes.each((n) => { if ((n as { scope?: string }).scope) scopes.add((n as { scope?: string }).scope!) })
  const orphan = new Set<string>()
  await db.media.each((m) => { const s = m.name.includes('/') ? m.name.slice(0, m.name.indexOf('/')) : ''; if (s && !scopes.has(s)) orphan.add(m.name) })
  if (orphan.size) await db.media.bulkDelete([...orphan])
  return keys.length
}
