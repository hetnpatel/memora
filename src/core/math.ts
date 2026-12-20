type Katex = typeof import('katex').default
let katexP: Promise<Katex> | undefined, loaded = false
const loadKatex = () => katexP ??= import('./katex').then((m) => { loaded = true; return m.default })
/** Whether the math renderer has been downloaded yet (it loads on the first card with math). */
export const mathLoaded = () => loaded

/** Turns HTML entities and line breaks that card editors insert back into plain TeX. */
const toTex = (s: string) => s.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '')
  .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')

// Anki's delimiters: \[..\] and $$..$$ (display), \(..\) (inline), and the old [$]..[/$] / [$$]..[/$$] tags.
// A single $ is not treated as math, so prices like $5 stay text.
const RX = /\\\[([\s\S]+?)\\\]|\$\$([\s\S]+?)\$\$|\[\$\$\]([\s\S]+?)\[\/\$\$\]|\\\(([\s\S]+?)\\\)|\[\$\]([\s\S]+?)\[\/\$\]/g

/**
 * Renders math and chemistry in card HTML as MathML, which every current browser draws natively
 * (no extra fonts or styles, works offline and inside the locked-down card frame).
 * \href, \url and other commands that could load or link anything are refused (trust: false).
 */
/**
 * Isotope notation inside \ce{...} (mass number on top, atomic number below, both before the element:
 * \ce{^{14}_{6}C}, \ce{^A_ZX}). mhchem positions these with a spacing unit browsers' MathML ignores, so the
 * numbers land on the letter. Written as $^{A}_{Z}$ inside \ce they render cleanly, so rewrite them.
 */
const SCRIPT = String.raw`(?:\{([^{}]{1,12})\}|([0-9A-Za-z+-]))`
const PRE_SUP_SUB = new RegExp(String.raw`(^|[\s(+{~>=])\^${SCRIPT}_${SCRIPT}`, 'g')
const PRE_SUB_SUP = new RegExp(String.raw`(^|[\s(+{~>=])_${SCRIPT}\^${SCRIPT}`, 'g')
export function fixIsotopes(tex: string): string {
  if (!tex.includes('\\ce')) return tex
  let out = '', i = 0
  for (;;) {
    const k = tex.indexOf('\\ce{', i)
    if (k < 0) return out + tex.slice(i)
    let depth = 0, j = k + 3
    for (; j < tex.length; j++) { if (tex[j] === '{') depth++; else if (tex[j] === '}' && --depth === 0) break }
    if (j >= tex.length) return out + tex.slice(i)
    const body = tex.slice(k + 4, j)
      .replace(PRE_SUP_SUB, (_, pre, a1, a2, z1, z2) => `${pre}$^{${a1 ?? a2}}_{${z1 ?? z2}}$`)
      .replace(PRE_SUB_SUP, (_, pre, z1, z2, a1, a2) => `${pre}$^{${a1 ?? a2}}_{${z1 ?? z2}}$`)
    out += tex.slice(i, k) + '\\ce{' + body + '}'
    i = j + 1
  }
}

/**
 * Plain HTML isotopes from Anki's editor (<sup>14</sup><sub>6</sub>C): stack the two numbers on the left
 * of the element instead of letting them sit diagonally.
 */
export function stackIsotopes(html: string): string {
  return html
    .replace(/<sup>\s*([^<]{1,6}?)\s*<\/sup>\s*<sub>\s*([^<]{1,6}?)\s*<\/sub>(?=\s*(?:<[^>]+>)*[A-Z])/g, '<span class="iso"><span>$1</span><span>$2</span></span>')
    .replace(/<sub>\s*([^<]{1,6}?)\s*<\/sub>\s*<sup>\s*([^<]{1,6}?)\s*<\/sup>(?=\s*(?:<[^>]+>)*[A-Z])/g, '<span class="iso"><span>$2</span><span>$1</span></span>')
}

export async function renderMath(html: string): Promise<string> {
  if (!/\\\(|\\\[|\$\$|\[\$/.test(html)) return html
  const katex = await loadKatex()
  return html.replace(RX, (whole, d1, d2, d3, i1, i2) => {
    const tex = d1 ?? d2 ?? d3 ?? i1 ?? i2
    try {
      return katex.renderToString(fixIsotopes(toTex(tex)), { displayMode: d1 !== undefined || d2 !== undefined || d3 !== undefined, output: 'mathml', throwOnError: false, strict: 'ignore', trust: false, maxSize: 20, maxExpand: 500 })
    } catch { return whole }
  })
}
