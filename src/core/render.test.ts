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
  expect(renderCard(cloze, cn, 0, 'a', media)).toContain('<span class="missing-media">b.png</span>')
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
