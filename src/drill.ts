import { go } from './settings'

/** Starts a review session over a specific set of cards (topic, leeches, cram, UWorld…). */
export function startDrill(keys: string[], label: string, min?: number) {
  try { sessionStorage.setItem('drill', JSON.stringify(keys)) } catch { /* storage blocked */ }
  go(`/review?drill=1&label=${encodeURIComponent(label)}${min ? `&min=${min}` : ''}`)
}
export function drillKeys(): string[] {
  try { return JSON.parse(sessionStorage.getItem('drill') ?? '[]') } catch { return [] }
}
