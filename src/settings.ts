import { useEffect, useState } from 'react'

export type Mode = 'glance' | 'classic' | 'audio'
export type Palette = 'citrus' | 'sage' | 'ocean'
export type Settings = { theme: 'light' | 'dark'; palette: Palette; ambient: 'off' | 'brown' | 'rain'; focusMin: number; breakMin: number; newPerDay: number; mode: Mode; examDate: string }
const DEFAULTS: Settings = { theme: 'light', palette: 'citrus', ambient: 'off', focusMin: 25, breakMin: 5, newPerDay: 20, mode: 'glance', examDate: '' }

export function loadSettings(): Settings {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem('settings') ?? '{}') } } catch { return DEFAULTS }
}

export function useSettings(): [Settings, (p: Partial<Settings>) => void] {
  const [s, setS] = useState(loadSettings)
  useEffect(() => { document.documentElement.dataset.theme = s.theme; document.documentElement.dataset.palette = s.palette }, [s.theme, s.palette])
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
export const go = (to: string) => { location.hash = to }
