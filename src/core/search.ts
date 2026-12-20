/** Word index for Browse: each word points at the notes that contain it, so a search touches only the
 *  words it names instead of every note. Stays instant past 30,000 cards, and corrects typos. */

export const tokenize = (text: string): string[] =>
  text.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1 || /\d/.test(w))

/** Edits needed to turn a into b (insert, delete, change, or swap two neighbours). Stops early past `max`. */
export function editDistance(a: string, b: string, max = Infinity): number {
  if (Math.abs(a.length - b.length) > max) return max + 1
  let p2: number[] = [], p1 = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    let best = i
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      let v = Math.min(p1[j] + 1, cur[j - 1] + 1, p1[j - 1] + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, p2[j - 2] + 1)
      cur[j] = v; if (v < best) best = v
    }
    if (best > max) return max + 1
    p2 = p1; p1 = cur
  }
  return p1[b.length]
}

export class SearchIndex {
  private post = new Map<string, Set<number>>()
  private byNote = new Map<number, string[]>()
  private vocab: string[] | undefined

  get size() { return this.byNote.size }
  has(id: number) { return this.byNote.has(id) }

  /** Adds or replaces a note's text. */
  add(id: number, text: string) {
    this.remove(id)
    const words = [...new Set(tokenize(text))]
    this.byNote.set(id, words)
    for (const w of words) { let s = this.post.get(w); if (!s) { s = new Set(); this.post.set(w, s); this.vocab = undefined } s.add(id) }
  }

  remove(id: number) {
    for (const w of this.byNote.get(id) ?? []) { const s = this.post.get(w); s?.delete(id); if (s && !s.size) { this.post.delete(w); this.vocab = undefined } }
    this.byNote.delete(id)
  }

  private words(): string[] { return (this.vocab ??= [...this.post.keys()].sort()) }

  /** Indexed words that start with `pre`, found by binary search on the sorted word list. */
  private withPrefix(pre: string): string[] {
    const v = this.words()
    let lo = 0, hi = v.length
    while (lo < hi) { const m = (lo + hi) >> 1; if (v[m] < pre) lo = m + 1; else hi = m }
    const out: string[] = []
    for (let i = lo; i < v.length && v[i].startsWith(pre); i++) out.push(v[i])
    return out
  }

  /** Notes containing every word of the query (as a word or the start of one), best matches first. */
  query(q: string, limit = Infinity): number[] {
    const terms = [...new Set(tokenize(q))]
    if (!terms.length) return []
    const score = new Map<number, number>()
    let alive: Set<number> | undefined
    for (const t of terms) {
      const hits = new Set<number>()
      for (const w of this.withPrefix(t)) for (const id of this.post.get(w)!) {
        if (alive && !alive.has(id)) continue
        hits.add(id); score.set(id, (score.get(id) ?? 0) + (w === t ? 2 : 1))
      }
      alive = hits
      if (!alive.size) return []
    }
    return [...alive!].sort((a, b) => score.get(b)! - score.get(a)! || a - b).slice(0, limit)
  }

  /** The query with misspelled words swapped for the closest indexed words, or undefined when nothing
   *  needs fixing or a word has no close match. */
  correct(q: string): string | undefined {
    const terms = tokenize(q)
    let changed = false
    const fixed = terms.map((t) => {
      if (this.withPrefix(t).length) return t
      if (t.length < 3) return undefined
      const max = t.length <= 4 ? 1 : 2
      let best: string | undefined, bestD = max + 1, bestN = 0
      for (const w of this.words()) {
        if (Math.abs(w.length - t.length) > max) continue
        const d = editDistance(t, w, max)
        const n = this.post.get(w)!.size
        if (d <= max && (d < bestD || (d === bestD && n > bestN))) { best = w; bestD = d; bestN = n }
      }
      if (best) changed = true
      return best
    })
    return changed && fixed.every(Boolean) ? fixed.join(' ') : undefined
  }
}
