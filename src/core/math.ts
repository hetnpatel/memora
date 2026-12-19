import katex from 'katex'
import 'katex/contrib/mhchem' // \ce{...} and \pu{...} for chemistry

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
export function renderMath(html: string): string {
  if (!/\\\(|\\\[|\$\$|\[\$/.test(html)) return html
  return html.replace(RX, (whole, d1, d2, d3, i1, i2) => {
    const tex = d1 ?? d2 ?? d3 ?? i1 ?? i2
    try {
      return katex.renderToString(toTex(tex), { displayMode: d1 !== undefined || d2 !== undefined || d3 !== undefined, output: 'mathml', throwOnError: false, strict: 'ignore', trust: false, maxSize: 20, maxExpand: 500 })
    } catch { return whole }
  })
}
