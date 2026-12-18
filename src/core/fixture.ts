// Test-only: builds small Anki packages in memory.
import JSZip from 'jszip'
import { getSql } from './sqlite'

const enc = new TextEncoder()
/** 19 FSRS-5 parameters as Anki stores them. */
export const ANKI_W = [0.41, 1.18, 3.17, 15.69, 7.19, 0.53, 1.46, 0.0046, 1.55, 0.12, 1.01, 1.93, 0.11, 0.3, 2.27, 0.25, 2.99, 0.52, 0.66]
const floats = (xs: number[]) => new Uint8Array(new Float32Array(xs).buffer)
function varint(n: number): number[] { const o: number[] = []; while (n > 127) { o.push((n & 127) | 128); n = Math.floor(n / 128) } o.push(n); return o }
export function pbMsg(fields: [number, number | string | Uint8Array][]): Uint8Array {
  const out: number[] = []
  for (const [f, v] of fields) {
    if (typeof v === 'number') out.push(...varint(f * 8), ...varint(v))
    else { const b = typeof v === 'string' ? enc.encode(v) : v; out.push(...varint(f * 8 + 2), ...varint(b.length), ...b) }
  }
  return new Uint8Array(out)
}

const NOTES: [number, number, string, string][] = [
  [1, 100, 'What is the PCT?\x1fProximal tubule\x1f', ' Renal Step1 '],
  [2, 200, '{{c1::Na+}} and {{c2::glucose::sugar}} are reabsorbed\x1f<img src="a.png">', ' Renal '],
  [3, 100, 'Suspended Q\x1fA\x1f', ' Renal '],
]
// [id, nid, ord, did, type, queue, due]: 21/22 are new with positions 5/2; 31 is suspended
const CARDS = [[11, 1, 0, 1, 2, 2, 100], [21, 2, 0, 1, 0, 0, 5], [22, 2, 1, 1, 0, 0, 2], [31, 3, 0, 1, 0, -1, 1]]
// card 22 was reviewed once, then reset (forget: ease 0, type 4, ivl 0), so it is new again
const REVS = [[1700000000000, 11, 3, 1, 8000, 0], [1700086400000, 11, 3, 4, 6000, 1], [1700000001000, 22, 3, 1, 5000, 0], [1700000002000, 22, 0, 0, 0, 4]]

export async function buildApkg(modern = false): Promise<Blob> {
  const SQL = await getSql()
  const db = new SQL.Database()
  db.run('create table notes(id int, mid int, flds text, tags text); create table cards(id int, nid int, ord int, did int, type int, queue int, due int); create table revlog(id int, cid int, ease int, ivl int, time int, type int)')
  if (modern) {
    db.run('create table notetypes(id int, name text, config blob); create table fields(ntid int, ord int, name text); create table templates(ntid int, ord int, name text, config blob); create table decks(id int, name text)')
    db.run('insert into notetypes values (100,?,?),(200,?,?)', ['Basic', pbMsg([[1, 0], [3, '.card{}']]), 'Cloze', pbMsg([[1, 1], [3, '']])])
    db.run("insert into fields values (100,0,'Front'),(100,1,'Back'),(100,2,'Extra'),(200,0,'Text'),(200,1,'Extra')")
    db.run('insert into templates values (100,0,?,?),(200,0,?,?)', ['Card 1', pbMsg([[1, '{{Front}}'], [2, '{{FrontSide}}<hr>{{Back}}']]), 'Cloze', pbMsg([[1, '{{cloze:Text}}'], [2, '{{cloze:Text}}<br>{{Extra}}']])])
    db.run("insert into decks values (1,'Step 1\x1fRenal')")
    db.run('create table deck_config(id int, name text, config blob)')
    db.run('insert into deck_config values (1,?,?)', ['Default', pbMsg([[1, floats([1, 10])], [5, floats(ANKI_W)], [37, 0]])])
  } else {
    db.run('create table col(models text, decks text, dconf text)')
    const models = {
      100: { name: 'Basic', type: 0, css: '.card{}', flds: [{ name: 'Front' }, { name: 'Back' }, { name: 'Extra' }], tmpls: [{ name: 'Card 1', qfmt: '{{Front}}', afmt: '{{FrontSide}}<hr>{{Back}}' }] },
      200: { name: 'Cloze', type: 1, css: '', flds: [{ name: 'Text' }, { name: 'Extra' }], tmpls: [{ name: 'Cloze', qfmt: '{{cloze:Text}}', afmt: '{{cloze:Text}}<br>{{Extra}}' }] },
    }
    db.run('insert into col values (?,?,?)', [JSON.stringify(models), JSON.stringify({ 1: { name: 'Step 1::Renal' } }), JSON.stringify({ 1: { name: 'Default', fsrsWeights: ANKI_W, desiredRetention: 0.85 } })])
  }
  for (const n of NOTES) db.run('insert into notes values (?,?,?,?)', n)
  for (const c of CARDS) db.run('insert into cards values (?,?,?,?,?,?,?)', c)
  for (const r of REVS) db.run('insert into revlog values (?,?,?,?,?,?)', r)
  const zip = new JSZip()
  zip.file(modern ? 'collection.anki21b' : 'collection.anki2', db.export())
  db.close()
  zip.file('media', modern ? pbMsg([[1, pbMsg([[1, 'a.png'], [2, 3]])]]) : JSON.stringify({ 0: 'a.png' }))
  zip.file('0', new Uint8Array([1, 2, 3]))
  return new Blob([await zip.generateAsync({ type: 'uint8array' }) as BlobPart])
}
