/** Text size per deck (1 = automatic fit), so decks with long passages can sit smaller. */
const KEY = 'cardScale'
const read = (): Record<string, number> => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}') } catch { return {} } }
export const scaleFor = (deck: string) => read()[deck] ?? 1
export function setScale(deck: string, v: number) {
  const m = read()
  if (v === 1) delete m[deck]; else m[deck] = v
  try { localStorage.setItem(KEY, JSON.stringify(m)) } catch { /* storage blocked */ }
}

/** Typeface preset per deck: clean (Geist), reading (a serif for long passages) or compact (dense cards). */
export type Face = 'clean' | 'reading' | 'compact'
const FACE_KEY = 'cardFace'
const readFaces = (): Record<string, Face> => { try { return JSON.parse(localStorage.getItem(FACE_KEY) ?? '{}') } catch { return {} } }
export const faceFor = (deck: string): Face => readFaces()[deck] ?? 'clean'
export function setFace(deck: string, f: Face) {
  const m = readFaces()
  if (f === 'clean') delete m[deck]; else m[deck] = f
  try { localStorage.setItem(FACE_KEY, JSON.stringify(m)) } catch { /* storage blocked */ }
}
