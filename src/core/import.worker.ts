/// <reference lib="webworker" />
import { readAnkiPackage } from './anki'
import { importPackage, kvGet } from './db'
import { configureScheduler, rebuildStates } from './scheduler'

/** Runs the whole import off the main thread so the screen stays responsive. */
self.onmessage = async (e: MessageEvent<File>) => {
  const post = (m: object) => self.postMessage(m)
  try {
    const pkg = await readAnkiPackage(e.data, (p) => post({ p }))
    const r = await importPackage(pkg, (x) => post({ p: x * 0.9 }))
    const keys = pkg.cards.map((c) => `${c.nid}:${c.ord}`)
    post({ msg: 'Scheduling your history…' })
    configureScheduler(await kvGet('fsrsParams', {}))
    await rebuildStates(keys)
    post({ done: { ...r, fsrs: !!pkg.fsrs } })
  } catch (err) {
    post({ error: err instanceof Error ? err.message : 'Import failed' })
  }
}
