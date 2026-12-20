import { useEffect, useRef, useState } from 'react'
import geistUrl from '@fontsource-variable/geist/files/geist-latin-wght-normal.woff2?url'

// The card runs in a sandbox that can't see the app's fonts, so Geist is handed to it as a data URL (made once).
let geistData = ''
const geistReady = fetch(geistUrl).then((r) => r.blob()).then((b) => new Promise<string>((res) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result)); fr.readAsDataURL(b) })).then((d) => { geistData = d }).catch(() => undefined)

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
const FACES = {
  clean: { family: "'Geist',system-ui,sans-serif", lh: 1.4, fitLh: 1.3, ls: 'normal' },
  reading: { family: "'Iowan Old Style','Charter','Palatino Linotype','Book Antiqua',Georgia,serif", lh: 1.55, fitLh: 1.45, ls: '.003em' },
  compact: { family: "'Geist',system-ui,sans-serif", lh: 1.28, fitLh: 1.2, ls: '-.006em' },
}

export default function CardFrame({ html, css, fontSize = cardSize(), onAccent = false, fit = false }: { html: string; css: string; fontSize?: number; onAccent?: boolean; fit?: boolean }) {
  const ref = useRef<HTMLIFrameElement>(null)
  const [h, setH] = useState(40)
  const [, setFontTick] = useState(0)
  useEffect(() => { if (!geistData) geistReady.then(() => setFontTick(1)) }, [])
  // rebuild when the deck's typeface preset changes
  useEffect(() => { const on = () => setFontTick((t) => t + 1); addEventListener('memora:cardscale', on); return () => removeEventListener('memora:cardscale', on) }, [])
  const face = FACES[document.documentElement.dataset.cardFace as keyof typeof FACES] ?? FACES.clean
  const skin = document.documentElement.dataset.cardSkin
  const dark = document.documentElement.dataset.theme === 'dark' || skin === 'slate'
  const color = onAccent ? '#111' : skin === 'slate' ? '#EEE9DF' : skin === 'paper' ? '#2B2620' : cssVar('--text') || '#111'
  // solid card color behind tables, so a sticky header stays readable over scrolled rows
  const cardBg = skin === 'slate' ? '#262A32' : skin === 'paper' ? '#F8F1E5' : skin === 'tint' ? `color-mix(in srgb, ${cssVar('--accent') || '#FF9F1C'} 13%, ${cssVar('--card') || '#fff'})` : cssVar('--card') || '#fff'
  const doc = `<!doctype html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src blob: data:; media-src blob:; style-src 'unsafe-inline'; font-src data:">
<meta name="color-scheme" content="${dark ? 'dark' : 'light'}">
${geistData ? `<style>@font-face{font-family:'Geist';src:url(${geistData}) format('woff2');font-weight:100 900;font-display:block}</style>` : ''}<style>:root{color-scheme:${dark ? 'dark' : 'light'}}html,body{margin:0;background:transparent;overflow:hidden;font-family:'Geist',system-ui,sans-serif;line-height:1.4;font-feature-settings:'case','calt','cv11';hyphens:auto;text-wrap:pretty;-webkit-font-smoothing:antialiased}sub,sup{line-height:0}
img{max-width:100%;height:auto;border-radius:12px}.cloze-q{border-bottom:2px dashed currentColor;padding:0 4px}.missing-media{font-size:12px;opacity:.6}
.io{position:relative;display:inline-block;max-width:100%;line-height:0}.io img{display:block;border-radius:10px}.io-mask{position:absolute;inset:0;width:100%;height:100%}
.io-active{fill:${cssVar('--accent')};stroke:#111;stroke-width:.004}.io-other{fill:${dark ? '#3A3F48' : '#D6D8DC'};stroke:#111;stroke-width:.003}.io-revealed{fill:none;stroke:${cssVar('--accent')};stroke-width:.008}
.io-header{font-weight:600;margin-bottom:8px}.io-extra{margin-top:10px;font-size:.85em;opacity:.85}</style>
<style>${css.replace(/<\/style/gi, '')}</style>
${fit ? '<style>html,body{height:100%}body{display:flex;align-items:center;justify-content:center}.fit{max-width:100%;max-height:100%;text-align:center;line-height:1.3}.fit img{max-height:55vh;width:auto}.fit hr{width:60%;margin:.6em auto;opacity:.3}.fit hr~*,.fit #answer~*,.fit #extra,.fit .extra{font-size:.7em;line-height:1.45}.fit *{position:static!important}html.over,html.over body{height:auto}html.over body{display:block}html.over .fit{max-height:none;padding:2px 0 12px}</style>' : ''}
<style>.card{background:transparent!important;color:${color}!important;font-family:${face.family}!important;font-size:${fit ? 'var(--fs,32px)' : fontSize + 'px'}!important;margin:0!important;padding:0!important;line-height:${face.lh}!important;letter-spacing:${face.ls}}
.fit{line-height:${face.fitLh}!important}
.fit .io-occ{position:relative!important}.fit .io-occ>div{position:absolute!important}
/* Normalize deck styling that fights Memora's layout: pixel line heights that overlap once text is enlarged,
   fixed heights, floats, pinned elements and narrow or left-aligned blocks that pull text off center.
   Image occlusion (Memora's and the Anki add-on's) keeps its own positioning. */
body :not(sub):not(sup):not(.iso):not(.iso *):not(.io-occ):not(.io-occ *):not(.io):not(.io *){line-height:inherit!important}
body :is(div,p,span,section,article,font,b,i,u,strong,em,a,li,blockquote):not(.io-occ):not(.io-occ *):not(.io):not(.io *){height:auto!important;max-height:none!important;min-height:0!important;float:none!important;position:static!important}
body :is(div,p,section,article,blockquote):not(.io-occ):not(.io-occ *):not(.io):not(.io *){width:auto!important;max-width:100%!important;margin-left:0!important;margin-right:0!important;text-align:center!important}
body :is(ul,ol){display:inline-block;text-align:left!important;margin:.35em auto!important;padding-left:1.25em!important}
body li{text-align:left!important}
/* tables: framed, zebra rows, tinted header that sticks while a long card scrolls */
body table{border-collapse:separate!important;border-spacing:0!important;margin:.7em auto!important;font-size:.82em!important;line-height:1.38!important;border:1px solid color-mix(in srgb, currentColor 16%, transparent)!important;border-radius:12px;max-width:100%;background:${cardBg}}
body th,body td{padding:.5em .85em!important;border:0!important;border-bottom:1px solid color-mix(in srgb, currentColor 10%, transparent)!important;vertical-align:middle;text-align:center}
body tr:last-child>td,body tr:last-child>th{border-bottom:0!important}
body th,body thead td,body table:not(:has(thead)) tr:first-child>td:is(:has(b,strong)){position:sticky!important;top:0;z-index:2;font-weight:600;background:color-mix(in srgb, ${cssVar('--accent') || '#FF9F1C'} 20%, ${cardBg})!important}
body tbody tr:nth-child(even)>td,body table:not(:has(tbody)) tr:nth-child(even)>td{background:color-mix(in srgb, currentColor 5%, ${cardBg})!important}
body tr:first-child>:first-child{border-top-left-radius:11px}body tr:first-child>:last-child{border-top-right-radius:11px}
body tr:last-child>:first-child{border-bottom-left-radius:11px}body tr:last-child>:last-child{border-bottom-right-radius:11px}
body table{margin-left:auto!important;margin-right:auto!important}
.fit :not(sub):not(sup):not(table):not(math):not(math *):not(.iso):not(.iso *):not(.io-occ):not(.io-occ *):not(.io):not(.io *){font-size:1em!important}
.iso{display:inline-flex!important;flex-direction:column;align-items:flex-end;vertical-align:.72em;font-size:.6em!important;line-height:1.08!important;margin-right:.08em}.iso>span{display:block!important;line-height:1.08!important}
.fit :is(h1,h2,h3){font-size:1.2em!important}
.fit hr~*,.fit #answer~*,.fit #extra,.fit .extra,.fit hr~* *,.fit #extra *,.fit .extra *{font-size:.7em!important}
.fit hr~* *,.fit #extra *,.fit .extra *{font-size:1em!important}
.fit hr~*,.fit #extra,.fit .extra{line-height:1.45!important}
hr,hr#answer{border:0!important;height:2px!important;opacity:1!important;background:linear-gradient(90deg,transparent,${cssVar('--accent') || '#FF9F1C'},transparent)!important;border-radius:2px;transform-origin:50% 50%;animation:hr-in .7s cubic-bezier(.2,.8,.2,1) both}
@keyframes hr-in{from{transform:scaleX(0);opacity:0}to{transform:scaleX(1);opacity:1}}@media (prefers-reduced-motion:reduce){hr{animation:none}}
.cloze:not(.cloze-a){background:${onAccent ? 'rgba(255,255,255,.85)' : `color-mix(in srgb, ${cssVar('--accent')} 30%, transparent)`}!important;color:${onAccent ? '#111' : color}!important;box-shadow:inset 0 -2px 0 ${cssVar('--accent')};border-radius:6px;padding:0 4px;font-weight:600;-webkit-box-decoration-break:clone;box-decoration-break:clone}.cloze *{color:inherit!important;background:transparent!important}
.cloze-a{color:${color}!important;font-weight:600;border-radius:6px;padding:0 4px;-webkit-box-decoration-break:clone;box-decoration-break:clone;background-color:transparent!important;background-image:linear-gradient(90deg,color-mix(in srgb, ${cssVar('--accent') || '#FF9F1C'} 38%, transparent),color-mix(in srgb, ${cssVar('--accent') || '#FF9F1C'} 26%, transparent))!important;background-repeat:no-repeat!important;background-position:0 0;background-size:0% 100%;box-shadow:inset 0 -2px 0 ${cssVar('--accent') || '#FF9F1C'};animation:sweep .75s cubic-bezier(.2,.8,.2,1) .3s forwards}
@keyframes sweep{to{background-size:100% 100%}}@media (prefers-reduced-motion:reduce){.cloze-a{animation:none;background-size:100% 100%}}</style>
</head><body class="card${dark ? ' nightMode night_mode' : ''}">${fit ? `<div class="fit">${html}</div>` : html}</body></html>`

  useEffect(() => {
    const f = ref.current
    if (!f) return
    let ro: ResizeObserver | undefined
    const measure = () => { const b = f.contentDocument?.documentElement; if (b) setH(b.scrollHeight) }
    // Binary-search the largest font size whose text still fits inside the frame.
    // Fit: the largest text that fits the card, times the deck's size setting. If even small text won't fit,
    // the card switches to a scrollable layout instead of cutting the passage off.
    const refit = () => {
      const d = f.contentDocument, box = d?.querySelector('.fit') as HTMLElement | null, wrap = f.parentElement
      if (!d || !box || !wrap || !wrap.clientHeight) return
      const H = wrap.clientHeight, W = wrap.clientWidth, root = d.documentElement
      root.classList.remove('over'); f.style.height = '100%'
      const k = Number(getComputedStyle(document.documentElement).getPropertyValue('--card-scale')) || 1
      const fits = (px: number) => { root.style.setProperty('--fs', px + 'px'); return box.scrollHeight <= H && box.scrollWidth <= W + 1 }
      let lo = 14, hi = maxFit()
      while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (fits(mid)) lo = mid; else hi = mid }
      const size = Math.max(12, Math.round(lo * k))
      if (!fits(size)) { root.classList.add('over'); f.style.height = `${root.scrollHeight}px` }
    }
    const onLoad = () => {
      if (fit) {
        refit()
        ro = new ResizeObserver(refit); if (f.parentElement) ro.observe(f.parentElement)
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

  const frame = <iframe ref={ref} title="Card" sandbox="allow-same-origin" srcDoc={doc} style={{ width: '100%', height: fit ? '100%' : h, border: 0, display: 'block', pointerEvents: 'none', background: 'transparent', colorScheme: dark ? 'dark' : 'light' }} />
  return fit ? <div className="fitbox" style={{ flex: 1, minHeight: 0, minWidth: 0, width: '100%', overflowY: 'auto', overscrollBehavior: 'contain' }}>{frame}</div> : frame
}
