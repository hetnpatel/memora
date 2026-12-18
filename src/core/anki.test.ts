import { describe, it, expect } from 'vitest'
import { readAnkiPackage } from './anki'
import { buildApkg, ANKI_W } from './fixture'

describe.each([false, true])('readAnkiPackage (modern=%s)', (modern) => {
  it('reads notes, cards, history, models and media', async () => {
    const p = await readAnkiPackage(await buildApkg(modern))
    expect(p.notes).toHaveLength(3)
    expect(p.notes[0].tags).toEqual(['Renal', 'Step1'])
    expect(p.cards).toHaveLength(4)
    expect(p.cards.find((c) => c.id === 31)?.suspended).toBe(true)
    expect(p.cards.find((c) => c.id === 22)?.newPos).toBe(2)
    expect(p.cards.find((c) => c.id === 11)?.newPos).toBeUndefined()
    expect(p.revlog.map((r) => r.cid)).toEqual([11, 11]) // card 22's history ended in a reset
    expect(p.models['200'].type).toBe(1)
    expect(p.models['100'].tmpls[0].afmt).toContain('{{Back}}')
    expect(p.models['100'].flds).toEqual(['Front', 'Back', 'Extra'])
    expect(p.decks['1']).toBe('Step 1::Renal')
    expect(p.fsrs?.w.map((x) => +x.toFixed(4))).toEqual(ANKI_W)
    if (!modern) expect(p.fsrs?.retention).toBe(0.85)
    expect(p.scope).toBe('1')
    const media: [string, Blob][] = []
    for await (const m of p.media()) media.push(m)
    expect(media).toHaveLength(1)
    expect(media[0][0]).toBe('a.png')
    expect(media[0][1].size).toBe(3)
    expect(media[0][1].type).toBe('image/png')
  })
})

it('rejects a zip without a collection', async () => {
  const JSZip = (await import('jszip')).default
  const z = new JSZip(); z.file('x', 'y')
  await expect(readAnkiPackage(new Blob([await z.generateAsync({ type: 'uint8array' }) as BlobPart]))).rejects.toThrow(/Not an Anki package/)
})
