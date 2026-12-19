import { it, expect } from 'vitest'
import { renderCard, stripHtml } from './render'
import type { Model, Note } from './anki'

const basic: Model = { name: 'B', type: 0, css: '', flds: ['Front', 'Back', 'Extra'], tmpls: [{ name: 'c', qfmt: '{{Front}}{{#Extra}}<i>{{Extra}}</i>{{/Extra}}{{^Extra}}none{{/Extra}}', afmt: '{{FrontSide}}<hr id=answer>{{Back}} {{type:Back}}' }] }
const cloze: Model = { name: 'C', type: 1, css: '', flds: ['Text', 'Extra'], tmpls: [{ name: 'c', qfmt: '{{cloze:Text}}', afmt: '{{cloze:Text}}<br>{{Extra}}' }] }
const media = (n: string) => (n === 'a.png' ? 'blob:a' : undefined)
const bn: Note = { id: 1, mid: 'b', fields: ['Q', 'A <img src="a.png">', ''], tags: [] }
const cn: Note = { id: 2, mid: 'c', fields: ['{{c1::Na+}} and {{c2::glucose::sugar}} go', '<img src="b.png">'], tags: [] }

it('substitutes fields and sections', () => {
  expect(renderCard(basic, bn, 0, 'q', media)).toBe('Qnone')
  expect(renderCard(basic, { ...bn, fields: ['Q', 'A', 'x'] }, 0, 'q', media)).toBe('Q<i>x</i>')
})
it('renders FrontSide, media, and drops type fields', () => {
  const a = renderCard(basic, bn, 0, 'a', media)
  expect(a).toContain('Qnone<hr id=answer>A <img src="blob:a">')
  expect(a).not.toContain('type:')
})
it('hides only the active cloze', () => {
  expect(renderCard(cloze, cn, 0, 'q', media)).toBe('<span class="cloze-q">[...]</span> and glucose go')
  expect(renderCard(cloze, cn, 1, 'q', media)).toBe('Na+ and <span class="cloze-q">[sugar]</span> go')
  expect(renderCard(cloze, cn, 1, 'a', media)).toContain('Na+ and <span class="cloze">glucose</span> go')
})
it('marks missing media', () => {
  expect(renderCard(cloze, cn, 0, 'a', media)).toContain('<span class="missing-media">Image not in this deck: b.png</span>')
})
it('drops missing template art, outside links and printed tags', () => {
  const m = { ...cloze, tmpls: [{ ...cloze.tmpls[0], afmt: '{{cloze:Text}}<img src="_logo.png"><a href="https://app.ankihub.net/x">View Note on AnkiHub</a><div class="tags">{{Tags}}</div>' }] }
  const out = renderCard(m, { ...cn, tags: ['#AK_MCAT_v2::Kaplan'] }, 0, 'a', media)
  expect(out).not.toContain('_logo.png')
  expect(out).not.toContain('AnkiHub')
  expect(out).not.toContain('AK_MCAT')
})
it('strips html for speech', () => {
  expect(stripHtml('<b>Na+</b>&nbsp;and <span class="cloze-q">[...]</span>')).toBe('Na+ and blank')
})
import { answerOnly } from './render'
it('extracts just the answer part of the back side', () => {
  expect(answerOnly('Q', 'Q<hr id=answer>A')).toBe('A')
  expect(answerOnly('Q', 'Q<hr>A')).toBe('A')
  expect(answerOnly('Na+ [...]', 'Na+ <b>x</b>')).toBe('Na+ <b>x</b>')
})

it('survives media names that are not valid URI escapes', () => {
  const n: Note = { id: 3, mid: 'b', fields: ['<img src="50%.png">', '', ''], tags: [] }
  expect(renderCard(basic, n, 0, 'q', (x) => (x === '50%.png' ? 'blob:p' : undefined))).toContain('src="blob:p"')
})

const io: Model = { name: 'Image Occlusion', type: 1, css: '', flds: ['Occlusion', 'Image', 'Header', 'Back Extra', 'Comments'], tmpls: [{ name: 'IO', qfmt: '{{cloze:Occlusion}}', afmt: '{{cloze:Occlusion}}' }] }
const ion = (occl: string): Note => ({ id: 9, mid: 'io', fields: [occl, '<img src="a.png">', 'Brachial plexus', 'Roots, trunks, divisions', ''], tags: [] })

it('draws image occlusion masks: active hidden on the front, revealed on the back', () => {
  const n = ion('{{c1::image-occlusion:rect:left=.1:top=.2:width=.3:height=.1:oi=1}}{{c2::image-occlusion:ellipse:left=.5:top=.5:width=.2:height=.2:oi=1}}')
  const q = renderCard(io, n, 0, 'q', media)
  expect(q).toContain('<img src="blob:a">')
  expect(q).toContain('Brachial plexus')
  expect(q).toMatch(/<rect class="io-active" x="0.1" y="0.2" width="0.3" height="0.1"/)
  expect(q).toMatch(/<ellipse class="io-other" cx="0.6" cy="0.6" rx="0.1" ry="0.1"/) // hide all, guess one
  const a = renderCard(io, n, 0, 'a', media)
  expect(a).toMatch(/<rect class="io-revealed"/)
  expect(a).toContain('Roots, trunks, divisions')
})

it('hides only the active shape when the note says guess one', () => {
  const n = ion('{{c1::image-occlusion:rect:left=.1:top=.2:width=.3:height=.1}}{{c2::image-occlusion:polygon:points=0.1,0.1 0.2,0.1 0.2,0.2}}')
  expect(renderCard(io, n, 0, 'q', media)).not.toContain('io-other')
  expect(renderCard(io, n, 1, 'q', media)).toMatch(/<polygon class="io-active" points="0.1,0.1 0.2,0.1 0.2,0.2"/)
})
