import { IO_MODEL, renderOcclusion } from './occlusion'
import DOMPurify from 'dompurify'
import { renderMath, stackIsotopes } from './math'
import { db, type CardRow } from './db'
import { renderCard, safeDecode, typeField } from './render'

/** Object URLs for card images, capped so long sessions don't hold every image in memory. */
const urls = new Map<string, string>()
const MAX_URLS = 60
function remember(key: string, blob: Blob) {
  urls.set(key, URL.createObjectURL(blob))
  while (urls.size > MAX_URLS) { const [k, u] = urls.entries().next().value!; URL.revokeObjectURL(u); urls.delete(k) }
}
const NAMES = /(?:src=["']?([^"' >]+))|(?:\[sound:([^\]]+)\])/g

export type CardView = { key: string; q: string; a: string; css: string; typeAnswer?: string; tags: string[]; isNew: boolean }

// Deck HTML is untrusted. DOMPurify strips scripts, event handlers, javascript: URLs, forms, frames, meta and base tags;
// links to other sites (http:, javascript: …) are removed; our own blob:/data: media and plain values stay. Rendering still happens in a no-script sandbox.
// Fallback for non-browser contexts (tests): strip scripts and inline handlers.
const basic = (h: string) => h.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/\son\w+=("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
const clean = (h: string) => typeof DOMPurify.sanitize !== 'function' ? basic(h) : DOMPurify.sanitize(h, {
  FORBID_TAGS: ['form', 'input', 'button', 'textarea', 'select', 'iframe', 'frame', 'object', 'embed', 'meta', 'base', 'link', 'style'],
  FORBID_ATTR: ['action', 'formaction', 'srcset', 'ping', 'background'],
  ALLOWED_URI_REGEXP: /^(?:blob:|data:image\/|data:audio\/|#|[^a-z]|[a-z+.\-]+(?:[^a-z+.\-:]|$))/i,
  ADD_ATTR: ['data-io', 'data-ord', 'display', 'displaystyle', 'mathvariant', 'mathsize', 'mathcolor', 'width', 'height', 'depth', 'lspace', 'rspace', 'voffset', 'stretchy', 'fence', 'separator', 'accent', 'accentunder', 'linethickness', 'scriptlevel', 'columnalign', 'rowspacing', 'columnspacing', 'rowlines', 'columnlines', 'frame', 'movablelimits', 'minsize', 'maxsize', 'symmetric', 'largeop', 'form', 'xmlns'],
})

/** Loads a card's note/model, resolves its media to object URLs, and renders both sides. */
export async function loadCard(c: CardRow, opts: { reverse?: boolean } = {}): Promise<CardView> {
  const [note, found] = await Promise.all([db.notes.get(c.nid), db.models.get(c.mid)])
  // Reverse mode: basic cards show the back first on every other review.
  const model = found && opts.reverse && found.type === 0 && found.tmpls.length === 1 && found.flds.length >= 2 && c.reps % 2 === 1 && note?.fields[1]
    ? { ...found, tmpls: [{ name: 'Reverse', qfmt: `{{${found.flds[1]}}}`, afmt: `{{FrontSide}}<hr id=answer>{{${found.flds[0]}}}` }] }
    : found
  if (!note || !model) return { key: c.key, q: '<p>Card data missing</p>', a: '', css: '', tags: c.tags, isNew: !c.fsrs }
  const names = new Set<string>()
  for (const fld of note.fields) for (const m of fld.matchAll(NAMES)) names.add(safeDecode(m[1] ?? m[2]))
  const key = (n: string) => (note.scope ? `${note.scope}/${n}` : n)
  for (const n of names) { const u = urls.get(key(n)); if (u) { urls.delete(key(n)); urls.set(key(n), u) } } // mark as recently used
  const missing = [...names].filter((n) => !urls.has(key(n)))
  const rows = await db.media.bulkGet(missing.map(key))
  for (let i = 0; i < missing.length; i++) {
    const r = rows[i] ?? (note.scope ? await db.media.get(missing[i]) : undefined) // decks imported before media was kept per deck
    if (r) remember(key(missing[i]), r.blob)
  }
  const url = (n: string) => urls.get(key(n))
  const tf = typeField(model, c.ord)
  const typeAnswer = tf ? note.fields[model.flds.indexOf(tf)]?.replace(/<[^>]*>/g, '').trim() : undefined
  // your own note on this card (added from the flag inbox), shown under the answer
  const mine = c.myNote ? `<div class="my-note" style="margin-top:18px;padding:12px 14px;border-radius:12px;background:rgba(255,159,28,.12);font-size:.8em;text-align:left"><b>Your note</b><br>${c.myNote.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>')}</div>` : ''
  if (model.id === IO_MODEL) return { key: c.key, q: clean(renderOcclusion(note.fields, c.ord, 'q', url)), a: clean(renderOcclusion(note.fields, c.ord, 'a', url) + mine), css: '', tags: c.tags, isNew: !c.fsrs }
  const [qm, am] = await Promise.all([renderMath(stackIsotopes(renderCard(model, note, c.ord, 'q', url))), renderMath(stackIsotopes(renderCard(model, note, c.ord, 'a', url).replace(/class="cloze"/g, 'class="cloze cloze-a"')))])
  return { key: c.key, q: clean(qm), a: clean(am + mine), css: model.css, typeAnswer, tags: c.tags, isNew: !c.fsrs }
}
