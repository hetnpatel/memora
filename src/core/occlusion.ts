import { db } from './db'

/** A hidden region on the picture, in percent of its width and height. */
export type Mask = { x: number; y: number; w: number; h: number }
export const IO_MODEL = 'memora-io'
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/**
 * Image occlusion: one note per picture, one card per hidden label ("hide all, guess one").
 * The picture is kept on this device with the deck's other images. Returns the new card keys.
 */
export async function createOcclusion(image: Blob, masks: Mask[], header = '', deck = 'My cards::Image occlusion'): Promise<string[]> {
  if (!masks.length) throw new Error('Draw at least one box over a label')
  if (!(await db.models.get(IO_MODEL))) {
    await db.models.put({ id: IO_MODEL, name: 'Image occlusion (Memora)', type: 0, css: '', flds: ['Image', 'Masks', 'Header'], tmpls: [{ name: 'Occlusion', qfmt: '{{Image}}', afmt: '{{Image}}' }] })
  }
  const nid = Date.now(), name = `io-${nid}.${image.type === 'image/png' ? 'png' : 'jpg'}`
  const clamp = (v: number) => Math.round(Math.min(100, Math.max(0, v)) * 100) / 100
  const clean = masks.map((m) => ({ x: clamp(m.x), y: clamp(m.y), w: clamp(m.w), h: clamp(m.h) })).filter((m) => m.w > 0.5 && m.h > 0.5)
  await db.transaction('rw', db.notes, db.cards, db.media, async () => {
    await db.media.put({ name: `memora/${name}`, blob: image })
    await db.notes.put({ id: nid, mid: IO_MODEL, fields: [`<img src="${name}">`, JSON.stringify(clean), esc(header)], tags: ['Memora', 'Image_occlusion'], scope: 'memora' })
    await db.cards.bulkPut(clean.map((_, i) => ({ key: `${nid}:${i}`, nid, ord: i, mid: IO_MODEL, deck, tags: ['Memora', 'Image_occlusion'], due: 0, reps: 0, lapses: 0, newPos: 0 })))
  })
  return clean.map((_, i) => `${nid}:${i}`)
}

/**
 * The card face: every label is covered; the one being asked shows a "?" (question)
 * or is uncovered with an outline (answer). All styles are inline, so the card frame needs nothing else.
 */
export function renderOcclusion(fields: string[], ord: number, side: 'q' | 'a', url: (n: string) => string | undefined): string {
  const name = /src="([^"]+)"/.exec(fields[0] ?? '')?.[1] ?? ''
  let masks: Mask[] = []
  try { masks = JSON.parse(fields[1] || '[]') } catch { /* bad data: show the picture alone */ }
  const src = url(name)
  const header = fields[2] ? `<p style="margin:0 0 12px;font-weight:500">${fields[2]}</p>` : ''
  const boxes = masks.map((m, i) => {
    const pos = `position:absolute;left:${m.x}%;top:${m.y}%;width:${m.w}%;height:${m.h}%;box-sizing:border-box;border-radius:6px;`
    if (i !== ord) return `<div style="${pos}background:#C9CDD6;border:1px solid #AEB3BF"></div>`
    return side === 'q'
      ? `<div style="${pos}background:#FF9F1C;border:2px solid #C66A0A;display:flex;align-items:center;justify-content:center;font-weight:700;color:#3b1d00;font-size:clamp(12px,2.2vw,20px)">?</div>`
      : `<div style="${pos}border:3px solid #FF9F1C;box-shadow:0 0 0 3px rgba(255,159,28,.25)"></div>`
  }).join('')
  const img = src ? `<img src="${src}" alt="" style="display:block;max-width:100%;max-height:60vh;width:auto;height:auto;border-radius:10px">` : '<p>Image not in this deck</p>'
  // the frame shrinks to the picture, so box percentages line up at any size
  return `${header}<div class="io-occ" style="position:relative;display:inline-block;max-width:100%;line-height:0">${img}${boxes}</div>`
}
