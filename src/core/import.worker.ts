/// <reference lib="webworker" />
import { readAnkiPackage } from './anki'
import { unpackDeck } from './share'
import { importPackage, kvGet } from './db'
import { configureScheduler, rebuildStates } from './scheduler'

/** Runs the whole import off the main thread. Each batch is scheduled as soon as it lands, so studying can
 *  start after the first one while the rest keeps importing. */
self.onmessage = async (e: MessageEvent<File | { shared: ArrayBuffer }>) => {
  const post = (m: object) => self.postMessage(m)
  try {
    const pkg = e.data instanceof Blob ? await readAnkiPackage(e.data, (p) => post({ p })) : await unpackDeck(e.data.shared)
    if (!(e.data instanceof Blob)) post({ p: 0.6, name: (pkg as { name?: string }).name })
    let configured = false, written = 0
    const r = await importPackage(pkg, (x) => post({ p: x }), {
      onBatch: async (keys) => {
        if (!configured) { configureScheduler(await kvGet('fsrsParams', {})); configured = true }
        await rebuildStates(keys)
        written += keys.length
        post({ written, total: pkg.cards.length })
      },
      onReady: () => post({ ready: true }),
    })
    post({ done: { ...r, fsrs: !!pkg.fsrs } })
  } catch (err) {
    post({ error: err instanceof Error ? err.message : 'Import failed' })
  }
}
