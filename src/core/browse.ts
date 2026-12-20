import { db, type CardRow } from './db'
import { stateOf } from './scheduler'
import { stripHtml } from './render'

export type Hit = { key: string; nid: number; front: string; deck: string; status: 'new' | 'review' | 'suspended'; flagged: boolean }
const front = (fields: string[]) => stripHtml(fields[0] ?? '').replace(/\{\{c\d+::([^}]*?)(::[^}]*)?\}\}/g, '$1').slice(0, 120)
const hit = (c: CardRow, fields: string[]): Hit => ({
  key: c.key, nid: c.nid, front: front(fields), deck: c.deck, flagged: !!c.flagged,
  status: c.suspended ? 'suspended' : c.fsrs ? 'review' : 'new',
})

/** Lower-cased plain text per note, built once per session and kept current on edits. */
let textCache: Map<number, string> | undefined
async function noteText(): Promise<Map<number, string>> {
  if (textCache && textCache.size !== (await db.notes.count())) textCache = undefined // a deck was imported or a card added
  if (!textCache) { const m = new Map<number, string>(); await db.notes.each((n) => m.set(n.id, n.fields.map((f) => stripHtml(f).toLowerCase()).join('\n'))); textCache = m }
  return textCache
}

/** Text search over note fields, `tag:x` over tags, `deck:x` over decks (case-insensitive), or one of the words
 * flagged, suspended, is:new, is:due, is:leech. */
export async function searchCards(query: string, limit = 50): Promise<Hit[]> {
  const q = query.trim().toLowerCase()
  if (!q) return []
  let cards: CardRow[]
  if (q === 'flagged') cards = await db.cards.filter((c) => !!c.flagged).limit(limit).toArray()
  else if (q === 'suspended') cards = await db.cards.filter((c) => !!c.suspended).limit(limit).toArray()
  else if (q === 'is:new') cards = await db.cards.filter((c) => !c.fsrs && c.due !== -1).limit(limit).toArray()
  else if (q === 'is:due') { const now = Date.now(); cards = await db.cards.filter((c) => !!c.fsrs && c.due !== -1 && c.due <= now).limit(limit).toArray() }
  else if (q === 'is:leech') cards = await db.cards.filter((c) => c.lapses >= 4 && c.due !== -1).limit(limit).toArray()
  else if (q.startsWith('deck:')) { const d = q.slice(5); cards = await db.cards.filter((c) => c.deck.toLowerCase().startsWith(d)).limit(limit).toArray() }
  else if (q.startsWith('tag:')) { const t = q.slice(4); cards = await db.cards.filter((c) => c.tags.some((x) => x.toLowerCase().includes(t))).limit(limit).toArray() }
  else {
    const nids: number[] = []
    for (const [id, text] of await noteText()) { if (text.includes(q)) { nids.push(id); if (nids.length >= limit) break } }
    cards = await db.cards.where('nid').anyOf(nids).toArray()
  }
  const notes = new Map((await db.notes.bulkGet([...new Set(cards.map((c) => c.nid))])).filter(Boolean).map((n) => [n!.id, n!.fields]))
  return cards.slice(0, limit).sort((a, b) => a.nid - b.nid || a.ord - b.ord).map((c) => hit(c, notes.get(c.nid) ?? []))
}

export async function setSuspended(key: string, on: boolean): Promise<void> {
  const c = await db.cards.get(key)
  if (!c) return
  await db.cards.put({ ...c, suspended: on, due: on ? -1 : c.fsrs ? stateOf(c).due.getTime() : 0 })
}
export async function toggleFlag(key: string): Promise<void> {
  const c = await db.cards.get(key)
  if (c) await db.cards.put({ ...c, flagged: !c.flagged })
}
/** Edits stay on this device; re-importing the deck from Anki replaces them. */
export async function updateNote(nid: number, fields: string[]) {
  await db.notes.update(nid, { fields })
  textCache?.set(nid, fields.map((f) => stripHtml(f).toLowerCase()).join('\n'))
}

/** Flagged cards waiting in the inbox, oldest note first, with their fields to edit. */
export async function flaggedInbox(): Promise<{ card: CardRow; names: string[]; fields: string[] }[]> {
  const cards = (await db.cards.filter((c) => !!c.flagged).toArray()).sort((a, b) => a.nid - b.nid || a.ord - b.ord)
  const notes = new Map((await db.notes.bulkGet([...new Set(cards.map((c) => c.nid))])).filter(Boolean).map((n) => [n!.id, n!]))
  const models = new Map((await db.models.bulkGet([...new Set(cards.map((c) => c.mid))])).filter(Boolean).map((m) => [m!.id, m!]))
  return cards.flatMap((card) => { const n = notes.get(card.nid); if (!n) return []; return [{ card, fields: [...n.fields], names: models.get(card.mid)?.flds ?? n.fields.map((_, i) => `Field ${i + 1}`) }] })
}
/** Saves edits from the inbox and clears the flag. An empty note removes it. */
export async function resolveFlag(key: string, o: { fields?: { nid: number; values: string[] }; note?: string; suspend?: boolean }) {
  if (o.fields) await updateNote(o.fields.nid, o.fields.values)
  const c = await db.cards.get(key)
  if (!c) return
  const myNote = o.note?.trim() ? o.note.trim().slice(0, 2000) : undefined
  await db.cards.put({ ...c, flagged: false, myNote, ...(o.suspend ? { suspended: true, due: -1 } : {}) })
}

/** Counts for the Browse overview, in one pass over the cards. */
export async function browseCounts(): Promise<{ total: number; fresh: number; due: number; flagged: number; suspended: number; leech: number }> {
  const now = Date.now(), n = { total: 0, fresh: 0, due: 0, flagged: 0, suspended: 0, leech: 0 }
  await db.cards.each((c) => {
    n.total++
    if (c.flagged) n.flagged++
    if (c.due === -1) { n.suspended++; return }
    if (!c.fsrs) n.fresh++; else if (c.due <= now) n.due++
    if (c.lapses >= 4) n.leech++
  })
  return n
}

/** The newest notes' cards, for Browse before you type anything. */
export async function recentCards(limit = 12): Promise<Hit[]> {
  const notes = await db.notes.orderBy('id').reverse().limit(limit).toArray()
  const cards = await db.cards.where('nid').anyOf(notes.map((n) => n.id)).toArray()
  const byNote = new Map(notes.map((n) => [n.id, n.fields]))
  return cards.sort((a, b) => b.nid - a.nid || a.ord - b.ord).slice(0, limit).map((c) => hit(c, byNote.get(c.nid) ?? []))
}

/** One change applied to many cards in a single transaction (Browse's select mode). Returns how many changed. */
export async function bulkUpdate(keys: string[], o: { suspend?: boolean; flag?: boolean; deck?: string }): Promise<number> {
  const deck = o.deck?.trim().replace(/\s*::\s*/g, '::')
  if (o.deck !== undefined && !deck) throw new Error('Type a deck name')
  return db.transaction('rw', db.cards, async () => {
    const rows = (await db.cards.bulkGet(keys)).filter(Boolean) as CardRow[]
    await db.cards.bulkPut(rows.map((c) => ({
      ...c,
      ...(o.flag !== undefined ? { flagged: o.flag } : {}),
      ...(deck ? { deck: deck.slice(0, 200) } : {}),
      ...(o.suspend === true ? { suspended: true, due: -1 } : o.suspend === false ? { suspended: false, due: c.fsrs ? stateOf(c).due.getTime() : 0 } : {}),
    })))
    return rows.length
  })
}
