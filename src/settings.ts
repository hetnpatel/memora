import { useEffect, useState } from 'react'

export type Mode = 'glance' | 'classic' | 'audio'
export type Palette = 'citrus' | 'sage' | 'ocean' | 'midnight' | 'sakura' | 'clay'
export type Settings = { theme: 'light' | 'dark' | 'system'; goalMin: number; mixTopics: boolean; navStyle: 'tabs' | 'sheet'; name: string; onboarded: boolean; palette: Palette; ambient: 'off' | 'brown' | 'rain' | 'lofi' | 'piano' | 'fireside'; reverse: boolean; bury: boolean; reviewLimit: number; deck: string; sounds: boolean; voice: string; voiceRate: number; voicePitch: number; focusMin: number; breakMin: number; newPerDay: number; mode: Mode; examDate: string; volume: number; studyFocus: boolean }
export const DEFAULTS: Settings = { theme: 'system', goalMin: 45, mixTopics: true, navStyle: 'sheet', name: '', onboarded: false, palette: 'citrus', ambient: 'off', reverse: false, bury: true, reviewLimit: 0, deck: '', sounds: true, voice: '', voiceRate: 1, voicePitch: 1, focusMin: 25, breakMin: 5, newPerDay: 20, mode: 'glance', examDate: '', volume: 0.8, studyFocus: false }

export function loadSettings(): Settings {
  try {
    const saved = JSON.parse(localStorage.getItem('settings') ?? '{}')
    // Before Auto existed, light was simply the default: move those people to Auto once. A chosen dark stays.
    // retired sounds map to their closest new one
    if (saved.ambient === 'lofi-piano' || (saved.ambient as string) === 'lofi-keys') saved.ambient = 'piano'
    if (saved.ambient === 'snow') saved.ambient = 'off' // Snow & fire was removed
    if (saved.ambient === 'lofi-cafe' || saved.ambient === 'lofi-night') saved.ambient = 'lofi'
    if (!saved.sv) { if (saved.theme === 'light') saved.theme = 'system'; saved.sv = 2; localStorage.setItem('settings', JSON.stringify(saved)) }
    // phones always use Start + More now (the choice was removed from Settings)
    return { ...DEFAULTS, ...saved, navStyle: 'sheet' }
  } catch { return DEFAULTS }
}

export function useSettings(): [Settings, (p: Partial<Settings>) => void] {
  const [s, setS] = useState(loadSettings)
  useEffect(() => {
    const root = document.documentElement, mq = matchMedia('(prefers-color-scheme: dark)')
    const apply = () => { root.dataset.theme = s.theme === 'system' ? (mq.matches ? 'dark' : 'light') : s.theme; root.dataset.palette = s.palette }
    apply()
    if (s.theme !== 'system') return
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [s.theme, s.palette])
  const update = (p: Partial<Settings>) => setS((old) => {
    const n = { ...old, ...p }
    try { localStorage.setItem('settings', JSON.stringify(n)) } catch { /* storage blocked */ }
    window.dispatchEvent(new Event('settings'))
    return n
  })
  useEffect(() => {
    const on = () => setS(loadSettings())
    window.addEventListener('settings', on)
    return () => window.removeEventListener('settings', on)
  }, [])
  return [s, update]
}

export function useRoute(): [string, URLSearchParams] {
  const read = () => location.hash.slice(1) || '/'
  const [h, setH] = useState(read)
  useEffect(() => { const on = () => setH(read()); addEventListener('hashchange', on); return () => removeEventListener('hashchange', on) }, [])
  const [path, q = ''] = h.split('?')
  return [path, new URLSearchParams(q)]
}
export const go = (to: string) => {
  const d = document as Document & { startViewTransition?: (cb: () => Promise<void>) => { ready: Promise<void>; finished: Promise<void>; updateCallbackDone: Promise<void> } }
  if (!d.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) { location.hash = to; return }
  const t = d.startViewTransition(() => new Promise<void>((done) => {
    addEventListener('hashchange', () => requestAnimationFrame(() => done()), { once: true })
    location.hash = to
    setTimeout(done, 300)
  }))
  // a quick second tap skips the first transition; that's expected, not an error
  for (const p of [t.ready, t.finished, t.updateCallbackDone]) p?.catch(() => undefined)
}
