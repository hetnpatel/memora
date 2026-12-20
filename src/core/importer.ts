/** One import at a time, owned by the app rather than the Import screen, so it keeps going while you study. */
export type ImportState = {
  name: string
  p: number
  written?: number
  total?: number
  ready?: boolean
  done?: { cards: number; revs: number; fsrs: boolean }
  error?: string
}

let state: ImportState | undefined
const subs = new Set<(s: ImportState | undefined) => void>()
const emit = () => subs.forEach((f) => f(state))

export const importState = () => state
export function onImport(f: (s: ImportState | undefined) => void) { subs.add(f); return () => { subs.delete(f) } }
export function clearImport() { if (state?.done || state?.error) { state = undefined; emit() } }

export function startImport(file: File | { shared: string }, name = file instanceof File ? file.name.replace(/\.(apkg|colpkg)$/i, '') : 'Shared deck') {
  if (state && !state.done && !state.error) return false
  state = { name, p: 0 }; emit()
  navigator.storage?.persist?.().catch(() => undefined)
  const w = new Worker(new URL('./import.worker.ts', import.meta.url), { type: 'module' })
  w.onmessage = (e) => {
    const d = e.data
    const s: ImportState = { ...state! }
    if (d.p !== undefined) s.p = d.p
    if (d.name) s.name = d.name
    if (d.written !== undefined) { s.written = d.written; s.total = d.total }
    if (d.ready) { s.ready = true; dispatchEvent(new Event('memora:cards-changed')) }
    if (d.error) { s.error = d.error; w.terminate() }
    if (d.done) { s.p = 1; s.done = d.done; w.terminate(); dispatchEvent(new Event('memora:cards-changed')) }
    state = s; emit()
  }
  w.onerror = () => { state = { ...state!, error: 'Import failed' }; emit(); w.terminate() }
  if (file instanceof File) w.postMessage(file)
  else {
    // a friend's shared link: download it here (with progress), then hand the bytes to the worker
    import('./share').then(async ({ shareUrl, isSharePath }) => {
      if (!isSharePath(file.shared)) throw new Error('This share link isn’t valid.')
      const r = await fetch(shareUrl(file.shared))
      if (!r.ok) throw new Error(r.status === 400 || r.status === 404 ? 'This shared deck was removed or the link is incomplete.' : 'Couldn’t download the shared deck.')
      const total = Number(r.headers.get('content-length')) || 0, reader = r.body!.getReader(), parts: Uint8Array[] = []
      let got = 0
      for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.length; if (total) { state = { ...state!, p: 0.55 * got / total }; emit() } }
      const buf = await new Blob(parts as BlobPart[]).arrayBuffer()
      w.postMessage({ shared: buf }, [buf])
    }).catch((err) => { state = { ...state!, error: err instanceof Error ? err.message : 'Couldn’t download the shared deck.' }; emit(); w.terminate() })
  }
  return true
}
