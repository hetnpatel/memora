/** Text size per deck (1 = automatic fit), so decks with long passages can sit smaller. */
const KEY = 'cardScale'
const read = (): Record<string, number> => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') } catch { return {} } }
export const scaleFor = (deck: string) => read()[deck] ?? 1
export function setScale(deck: string, v: number) {
  const m = read()
  if (v === 1) delete m[deck]; else m[deck] = v
  try { localStorage.setItem(KEY, JSON.stringify(m)) } catch { /* storage blocked */ }
}
