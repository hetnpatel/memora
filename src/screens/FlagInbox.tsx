import { useEffect, useState } from 'react'
import { flaggedInbox, resolveFlag } from '../core/browse'
import { topicOf } from '../core/insights'
import { CalmScene } from '../ui/motion'

type Item = Awaited<ReturnType<typeof flaggedInbox>>[number]

/** Work through flagged cards one at a time: fix the text, add your own note, or suspend. */
export default function FlagInbox({ onCount }: { onCount: (n: number) => void }) {
  const [items, setItems] = useState<Item[]>()
  const [i, setI] = useState(0)
  const [fields, setFields] = useState<string[]>([])
  const [note, setNote] = useState('')
  const load = () => flaggedInbox().then((r) => { setItems(r); onCount(r.length); setI((x) => Math.min(x, Math.max(0, r.length - 1))) })
  useEffect(() => { load() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const cur = items?.[i]
  useEffect(() => { if (cur) { setFields([...cur.fields]); setNote(cur.card.myNote ?? '') } }, [cur?.card.key]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!items) return null
  if (!cur) return (
    <div className="inbox-empty"><CalmScene size={180} /><p style={{ margin: 0, fontWeight: 500 }}>Inbox clear</p><p className="muted" style={{ margin: 0, fontSize: 14 }}>Flag a card while you study (press F on a laptop) and it lands here to fix later.</p></div>
  )
  const changed = fields.some((f, k) => f !== cur.fields[k])
  const done = async (o: Parameters<typeof resolveFlag>[1]) => { await resolveFlag(cur.card.key, o); await load() }
  return (
    <section className="card inbox" aria-label="Flagged card">
      <header className="row" style={{ justifyContent: 'space-between' }}>
        <span className="un-label">{i + 1} of {items.length} flagged</span>
        <span className="un-topic">{cur.card.deck.split('::')[0]} · {topicOf(cur.card.tags)}</span>
      </header>
      {cur.card.mid === 'memora-io' ? <p className="muted" style={{ margin: 0, fontSize: 14 }}>Image occlusion card. Add a note, or suspend it if the boxes are off.</p> : cur.names.map((name, k) => (
        <label key={name + k} className="inbox-field">
          <span>{name}</span>
          <textarea rows={k === 0 ? 3 : 2} value={fields[k] ?? ''} onChange={(e) => { const f = [...fields]; f[k] = e.target.value; setFields(f) }} />
        </label>
      ))}
      <label className="inbox-field">
        <span>Your note <em>shown under the answer</em></span>
        <textarea rows={2} value={note} maxLength={2000} placeholder="e.g. Don't mix up with thiazides: those act on the DCT" onChange={(e) => setNote(e.target.value)} />
      </label>
      <div className="row inbox-actions">
        <button className="btn btn-soft" onClick={() => done({ suspend: true, note })}>Suspend</button>
        <button className="btn btn-soft" disabled={items.length < 2} onClick={() => setI((i + 1) % items.length)}>Skip</button>
        <button className="btn btn-primary" onClick={() => done({ fields: changed ? { nid: cur.card.nid, values: fields } : undefined, note })}>{changed || note !== (cur.card.myNote ?? '') ? 'Save and unflag' : 'Looks fine, unflag'}</button>
      </div>
      <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>Text edits stay on this device. Re-importing the deck from Anki replaces them; your notes are kept.</p>
    </section>
  )
}
