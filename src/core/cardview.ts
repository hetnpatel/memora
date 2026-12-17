import { db, type CardRow } from './db'
import { renderCard, safeDecode, typeField } from './render'

const urls = new Map<string, string>()
const NAMES = /(?:src=["']?([^"' >]+))|(?:\[sound:([^\]]+)\])/g

export type CardView = { key: string; q: string; a: string; css: string; typeAnswer?: string; tags: string[]; isNew: boolean }

const clean = (h: string) => h.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/\son\w+=("[^"]*"|'[^']*'|[^\s>]+)/gi, '')

/** Loads a card's note/model, resolves its media to object URLs, and renders both sides. */
export async function loadCard(c: CardRow): Promise<CardView> {
  const [note, model] = await Promise.all([db.notes.get(c.nid), db.models.get(c.mid)])
  if (!note || !model) return { key: c.key, q: '<p>Card data missing</p>', a: '', css: '', tags: c.tags, isNew: !c.fsrs }
  const names = new Set<string>()
  for (const fld of note.fields) for (const m of fld.matchAll(NAMES)) names.add(safeDecode(m[1] ?? m[2]))
  const missing = [...names].filter((n) => !urls.has(n))
  for (const row of await db.media.bulkGet(missing)) if (row) urls.set(row.name, URL.createObjectURL(row.blob))
  const url = (n: string) => urls.get(n)
  const tf = typeField(model, c.ord)
  const typeAnswer = tf ? note.fields[model.flds.indexOf(tf)]?.replace(/<[^>]*>/g, '').trim() : undefined
  return { key: c.key, q: clean(renderCard(model, note, c.ord, 'q', url)), a: clean(renderCard(model, note, c.ord, 'a', url)), css: model.css, typeAnswer, tags: c.tags, isNew: !c.fsrs }
}
