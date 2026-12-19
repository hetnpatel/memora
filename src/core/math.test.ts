import { describe, expect, it } from 'vitest'
import { renderMath } from './math'

describe('renderMath', () => {
  it('renders inline and display math as MathML', () => {
    const out = renderMath('Energy: \\(E = mc^2\\) and \\[\\frac{a}{b}\\]')
    expect(out).toContain('<math')
    expect(out).toContain('display="block"')
    expect(out).toContain('Energy:')
  })
  it('renders chemistry with \\ce', () => {
    expect(renderMath('\\(\\ce{2H2 + O2 -> 2H2O}\\)')).toContain('<math')
  })
  it('decodes entities and ignores single dollars', () => {
    expect(renderMath('\\(a &lt; b\\)')).toContain('&lt;')
    expect(renderMath('Costs $5 and $10')).toBe('Costs $5 and $10')
  })
  it('refuses links inside math', () => {
    expect(renderMath('\\(\\href{https://evil.example}{x}\\)')).not.toContain('evil.example"')
  })
})
