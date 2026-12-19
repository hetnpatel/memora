import { useEffect, useRef, useState } from 'react'

const cssVar = (n: string) => getComputedStyle(document.documentElement).getPropertyValue(n).trim()

/**
 * Shows card HTML in a sandboxed iframe: no scripts or event handlers can run (no allow-scripts),
 * and the deck's own CSS applies without touching the app's styles. Height follows the content.
 */
/** Comfortable reading size for the screen: 22 px on phones up to 32 px on laptops. */
export const cardSize = () => (typeof innerWidth === 'undefined' ? 22 : innerWidth >= 1200 ? 32 : innerWidth >= 900 ? 29 : innerWidth >= 700 ? 26 : 22)

/** Largest text size tried when a card fits its text to the space it has. */
const maxFit = () => (typeof innerWidth === 'undefined' ? 40 : innerWidth >= 900 ? 60 : innerWidth >= 600 ? 50 : 42)

/**
 * fit: the frame fills its parent, text is centered both ways and sized as large as fits (refits on resize and image load).
 */
export default function CardFrame({ html, css, fontSize = cardSize(), onAccent = false, fit = false }: { html: string; css: string; fontSize?: number; onAccent?: boolean; fit?: boolean }) {
  const ref = useRef<HTMLIFrameElement>(null)
  const [h, setH] = useState(40)
  const dark = document.documentElement.dataset.theme === 'dark'
  const color = onAccent ? '#111' : cssVar('--text') || '#111'
  const doc = `<!doctype html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src blob: data:; media-src blob:; style-src 'unsafe-inline'; font-src data:">
<meta name="color-scheme" content="${dark ? 'dark' : 'light'}">
<style>:root{color-scheme:${dark ? 'dark' : 'light'}}html,body{margin:0;background:transparent;overflow:hidden;font-family:Inter,system-ui,sans-serif;line-height:1.4;font-feature-settings:'case','calt','cv11';hyphens:auto;text-wrap:pretty;-webkit-font-smoothing:antialiased}sub,sup{line-height:0}
img{max-width:100%;height:auto;border-radius:12px}.cloze-q{border-bottom:2px dashed currentColor;padding:0 4px}.missing-media{font-size:12px;opacity:.6}
.io{position:relative;display:inline-block;max-width:100%;line-height:0}.io img{display:block;border-radius:10px}.io-mask{position:absolute;inset:0;width:100%;height:100%}
.io-active{fill:${cssVar('--accent')};stroke:#111;stroke-width:.004}.io-other{fill:${dark ? '#3A3F48' : '#D6D8DC'};stroke:#111;stroke-width:.003}.io-revealed{fill:none;stroke:${cssVar('--accent')};stroke-width:.008}
.io-header{font-weight:600;margin-bottom:8px}.io-extra{margin-top:10px;font-size:.85em;opacity:.85}</style>
<style>${css.replace(/<\/style/gi, '')}</style>
${fit ? '<style>html,body{height:100%}body{display:flex;align-items:center;justify-content:center}.fit{max-width:100%;max-height:100%;text-align:center;line-height:1.3}.fit img{max-height:55vh;width:auto}.fit hr{width:60%;margin:.6em auto;opacity:.3}</style>' : ''}
<style>.card{background:transparent!important;color:${color}!important;font-size:${fit ? 'var(--fs,32px)' : fontSize + 'px'}!important;margin:0!important;padding:0!important}
.cloze{background:${onAccent ? '#fff' : cssVar('--accent')}!important;color:#111!important;border-radius:6px;padding:0 6px;font-weight:inherit}</style>
</head><body class="card${dark ? ' nightMode night_mode' : ''}">${fit ? `<div class="fit">${html}</div>` : html}</body></html>`

  useEffect(() => {
    const f = ref.current
    if (!f) return
    let ro: ResizeObserver | undefined
    const measure = () => { const b = f.contentDocument?.documentElement; if (b) setH(b.scrollHeight) }
    // Binary-search the largest font size whose text still fits inside the frame.
    const refit = () => {
      const d = f.contentDocument, box = d?.querySelector('.fit') as HTMLElement | null
      if (!d || !box || !f.clientHeight) return
      const k = Number(getComputedStyle(document.documentElement).getPropertyValue('--card-scale')) || 1
      let lo = Math.round(12 * Math.min(1, k)), hi = Math.max(lo + 2, Math.round(maxFit() * k))
      const fits = (px: number) => { d.documentElement.style.setProperty('--fs', px + 'px'); return box.scrollHeight <= f.clientHeight && box.scrollWidth <= f.clientWidth + 1 }
      while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (fits(mid)) lo = mid; else hi = mid }
      d.documentElement.style.setProperty('--fs', lo + 'px')
    }
    const onLoad = () => {
      if (fit) {
        refit()
        ro = new ResizeObserver(refit); ro.observe(f)
        addEventListener('memora:cardscale', refit)
        f.contentDocument?.querySelectorAll('img').forEach((im) => im.addEventListener('load', refit))
        return
      }
      measure()
      const body = f.contentDocument?.body
      if (body) { ro = new ResizeObserver(measure); ro.observe(body) }
    }
    f.addEventListener('load', onLoad)
    return () => { f.removeEventListener('load', onLoad); ro?.disconnect(); removeEventListener('memora:cardscale', refit) }
  }, [doc, fit])

  return <iframe ref={ref} title="Card" sandbox="allow-same-origin" srcDoc={doc} style={{ width: '100%', height: fit ? '100%' : h, border: 0, display: 'block', pointerEvents: 'none', background: 'transparent', colorScheme: dark ? 'dark' : 'light' }} />
}
