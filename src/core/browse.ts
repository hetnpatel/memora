import { db, type CardRow } from './db'
import { stateOf } from './scheduler'
import { stripHtml } from './render'

export type Hit = { key: string; nid: number; front: string; deck: string; status: 'new' | 'review' | 'suspended'; flagged: boolean }
const front = (fields: string[]) => stripHtml(fields[0] ?? '').replace(/\{\{c\d+::([^}]*?)(::[^}]*)?\}\}/g, '$1').slice(0, 120)
const hit = (c: CardRow, fields: string[]): Hit => ({
  key: c.key, nid: c.nid, front: front(fields), deck: c.deck, flagged: !!c.flagged,
  status: c.suspended ? 'suspended' : c.fsrs ? 'review' : 'new',
})

/** Text search over note fields, or `tag:x` over tags (case-insensitive). The word "suspended" lists suspended cards. */
export async function searchCards(query: string, limit = 50): Promise<Hit[]> {
  const q = query.trim().toLowerCase()
  if (!q) return []
  let cards: CardRow[]
  if (q === 'suspended') cards = await db.cards.filter((c) => !!c.suspended).limit(limit).toArray()
  else if (q.startsWith('tag:')) { const t = q.slice(4); cards = await db.cards.filter((c) => c.tags.some((x) => x.toLowerCase().includes(t))).limit(limit).toArray() }
  else {
    const nids = await db.notes.filter((n) => n.fields.some((f) => stripHtml(f).toLowerCase().includes(q))).limit(limit).primaryKeys()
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
export const updateNote = (nid: number, fields: string[]) => db.notes.update(nid, { fields })
