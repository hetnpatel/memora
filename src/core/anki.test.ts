import { describe, it, expect } from 'vitest'
import { readAnkiPackage } from './anki'
import { buildApkg } from './fixture'

describe.each([false, true])('readAnkiPackage (modern=%s)', (modern) => {
  it('reads notes, cards, history, models and media', async () => {
    const p = await readAnkiPackage(await buildApkg(modern))
    expect(p.notes).toHaveLength(2)
    expect(p.notes[0].tags).toEqual(['Renal', 'Step1'])
    expect(p.cards).toHaveLength(3)
    expect(p.revlog).toHaveLength(2)
    expect(p.models['200'].type).toBe(1)
    expect(p.models['100'].tmpls[0].afmt).toContain('{{Back}}')
    expect(p.models['100'].flds).toEqual(['Front', 'Back', 'Extra'])
    expect(p.decks['1']).toBe('Step 1::Renal')
    expect(p.media.get('a.png')?.size).toBe(3)
    expect(p.media.get('a.png')?.type).toBe('image/png')
  })
})

it('rejects a zip without a collection', async () => {
  const JSZip = (await import('jszip')).default
  const z = new JSZip(); z.file('x', 'y')
  await expect(readAnkiPackage(new Blob([await z.generateAsync({ type: 'uint8array' }) as BlobPart]))).rejects.toThrow(/Not an Anki package/)
})
