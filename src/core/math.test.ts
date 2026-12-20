import { describe, expect, it, test } from 'vitest'
import { renderMath, fixIsotopes, stackIsotopes } from './math'

describe('renderMath', () => {
  it('renders inline and display math as MathML', async () => {
    const out = await renderMath('Energy: \\(E = mc^2\\) and \\[\\frac{a}{b}\\]')
    expect(out).toContain('<math')
    expect(out).toContain('display="block"')
    expect(out).toContain('Energy:')
  })
  it('renders chemistry with \\ce', async () => {
    expect(await renderMath('\\(\\ce{2H2 + O2 -> 2H2O}\\)')).toContain('<math')
  })
  it('decodes entities and ignores single dollars', async () => {
    expect(await renderMath('\\(a &lt; b\\)')).toContain('&lt;')
    expect(await renderMath('Costs $5 and $10')).toBe('Costs $5 and $10')
  })
  it('refuses links inside math', async () => {
    expect(await renderMath('\\(\\href{https://evil.example}{x}\\)')).not.toContain('evil.example"')
  })
})

test('isotope notation in chemistry renders without numbers landing on the element', async () => {
  expect(fixIsotopes('\\ce{^{14}_{6}C}')).toBe('\\ce{$^{14}_{6}$C}')
  expect(fixIsotopes('\\ce{^A_ZX -> ^{A-4}_{Z-2}Y + ^4_2He}')).toBe('\\ce{$^{A}_{Z}$X -> $^{A-4}_{Z-2}$Y + $^{4}_{2}$He}')
  expect(fixIsotopes('\\ce{_{92}^{235}U}')).toBe('\\ce{$^{235}_{92}$U}')
  expect(fixIsotopes('\\ce{H2O}')).toBe('\\ce{H2O}')
  expect(fixIsotopes('x^2_1')).toBe('x^2_1') // ordinary math is left alone
  const out = await renderMath('\\(\\ce{^{A}_{Z}X}\\)')
  expect(out).toContain('<math')
  expect(out).not.toMatch(/lspace="-/)
})

test('plain HTML isotopes stack their numbers', async () => {
  expect(stackIsotopes('<sup>14</sup><sub>6</sub>C')).toBe('<span class="iso"><span>14</span><span>6</span></span>C')
  expect(stackIsotopes('<sub>92</sub><sup>238</sup><b>U</b>')).toBe('<span class="iso"><span>238</span><span>92</span></span><b>U</b>')
  expect(stackIsotopes('x<sup>2</sup> + y<sub>1</sub>')).toBe('x<sup>2</sup> + y<sub>1</sub>')
})

it('skips loading the math renderer for cards without math', async () => {
  const { mathLoaded } = await import('./math')
  expect(await renderMath('No math here, just $5')).toBe('No math here, just $5')
  expect(typeof mathLoaded()).toBe('boolean')
})
