import type { Model, Note } from './anki'

/** decodeURIComponent that leaves names like '50%.png' alone instead of throwing. */
export const safeDecode = (s: string) => { try { return decodeURIComponent(s) } catch { return s } }

const CLOZE = /\{\{c(\d+)::([\s\S]*?)(?:::([\s\S]*?))?\}\}/g

function cloze(text: string, ord: number, side: 'q' | 'a'): string {
  return text.replace(CLOZE, (_, n, body, hint) => {
    if (Number(n) !== ord + 1) return body
    return side === 'q' ? `<span class="cloze-q">[${hint ?? '...'}]</span>` : `<span class="cloze">${body}</span>`
  })
}

function fill(tpl: string, f: Record<string, string>, ord: number, side: 'q' | 'a'): string {
  // sections: {{#X}}..{{/X}} shown when X non-empty; {{^X}}..{{/X}} when empty
  tpl = tpl.replace(/\{\{([#^])([^}]+)\}\}([\s\S]*?)\{\{\/\2\}\}/g, (_, k, name, inner) => {
    const has = (f[name.trim()] ?? '').replace(/<[^>]*>/g, '').trim() !== ''
    return (k === '#') === has ? inner : ''
  })
  return tpl.replace(/\{\{([^}]+)\}\}/g, (_, raw: string) => {
    const parts = raw.trim().split(':')
    const name = parts.pop()!.trim()
    const filters = parts.map((p) => p.trim())
    if (filters.includes('type')) return ''
    let v = f[name] ?? ''
    if (filters.includes('cloze')) v = cloze(v, ord, side)
    if (filters.includes('text')) v = v.replace(/<[^>]*>/g, '')
    return v
  })
}

function media(html: string, url: (n: string) => string | undefined): string {
  html = html.replace(/<img([^>]*?)src=["']?([^"' >]+)["']?([^>]*)>/gi, (m, a, src, b) => {
    if (/^(https?:|data:|blob:)/.test(src)) return m
    const u = url(safeDecode(src))
    return u ? `<img${a}src="${u}"${b}>` : `<span class="missing-media">${src}</span>`
  })
  return html.replace(/\[sound:([^\]]+)\]/g, (_, n) => {
    const u = url(n)
    return u ? `<audio controls src="${u}"></audio>` : ''
  })
}

/** Renders one side of a card to HTML. ord is the card's template index (or cloze number - 1). */
export function renderCard(model: Model, note: Note, ord: number, side: 'q' | 'a', mediaUrl: (n: string) => string | undefined): string {
  const f: Record<string, string> = {}
  model.flds.forEach((n, i) => (f[n] = note.fields[i] ?? ''))
  f.Tags = note.tags.join(' ')
  const t = model.type === 1 ? model.tmpls[0] : model.tmpls[ord] ?? model.tmpls[0]
  const q = fill(t.qfmt, f, ord, 'q')
  const out = side === 'q' ? q : fill(t.afmt, { ...f, FrontSide: q }, ord, 'a')
  return media(out, mediaUrl)
}

/** Whether this card's template asks for a typed answer, and for which field. */
export function typeField(model: Model, ord: number): string | undefined {
  const t = model.type === 1 ? model.tmpls[0] : model.tmpls[ord] ?? model.tmpls[0]
  return /\{\{type:(?:cloze:)?([^}]+)\}\}/.exec(t.qfmt)?.[1]
}

/** Plain text for speech: tags removed, cloze blanks read as "blank". */
export function stripHtml(html: string): string {
  return html
    .replace(/<span class="cloze-q">\[[^\]]*\]<\/span>/g, 'blank')
    .replace(/<(br|hr|div|p)[^>]*>/gi, '. ')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim()
}

/** The back side minus the repeated front: split at Anki's answer divider, else drop a leading copy of the question. */
export function answerOnly(q: string, a: string): string {
  const m = a.split(/<hr id=["']?answer["']?\s*\/?>/i)
  if (m.length > 1) return m.slice(1).join('')
  if (q && a.startsWith(q)) return a.slice(q.length).replace(/^\s*(<br\s*\/?>|<hr\s*\/?>)\s*/i, '')
  return a
}
