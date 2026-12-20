import { useEffect, useState } from 'react'
import { Share2, Trash2, Copy, Check } from 'lucide-react'
import { deleteDeck, listRootDecks } from '../core/study'
import type { Settings } from '../settings'

/** Your decks, with a two-step remove (tap, then confirm within 5 seconds). */
export default function DecksPanel({ settings, update }: { settings: Settings; update: (p: Partial<Settings>) => void }) {
  const [decks, setDecks] = useState<{ deck: string; cards: number }[]>()
  const [arm, setArm] = useState<string>()
  const [busy, setBusy] = useState<string>()
  const [note, setNote] = useState<string>()
  const load = () => listRootDecks().then(setDecks)
  useEffect(() => { load() }, [])
  useEffect(() => { if (!arm) return; const t = setTimeout(() => setArm(undefined), 5000); return () => clearTimeout(t) }, [arm])
  const remove = async (d: string) => {
    if (arm !== d) { setArm(d); return }
    setArm(undefined); setBusy(d)
    const n = await deleteDeck(d)
    if (settings.deck === d || settings.deck.startsWith(d + '::')) update({ deck: '' })
    setBusy(undefined); setNote(`Removed “${d}” (${n.toLocaleString()} cards) from this device.`)
    load()
  }
  // Share by link (needs a sync sign-in so uploads are tied to you)
  const [sharing, setSharing] = useState<string>()
  const [shared, setShared] = useState<{ deck: string; link: string; note: string }>()
  const [copied, setCopied] = useState(false)
  const share = async (d: string) => {
    setSharing(d); setShared(undefined); setNote(undefined); setCopied(false)
    try {
      const { shareDeck } = await import('../core/share')
      const r = await shareDeck(d)
      setShared({ deck: d, link: r.link, note: `${r.info.cards.toLocaleString()} cards${r.info.media ? `, ${r.info.media.toLocaleString()} pictures` : ''}${r.info.mediaLeftOut ? '. Pictures were left out to fit the 45 MB limit' : ''}. Your progress isn’t included.` })
    } catch (e) {
      setNote(e instanceof Error && e.message === 'signin' ? 'Sign in under Sync & buddies to share decks by link.' : `Couldn’t share: ${e instanceof Error ? e.message : 'unknown error'}`)
    } finally { setSharing(undefined) }
  }
  const copy = async () => { if (!shared) return; try { await navigator.clipboard.writeText(shared.link); setCopied(true) } catch { /* the link stays selectable */ } }
  const send = () => shared && navigator.share?.({ title: `Memora deck: ${shared.deck}`, text: `Study “${shared.deck}” with me in Memora`, url: shared.link }).catch(() => undefined)
  if (!decks) return null
  return (
    <section className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <h2 style={{ margin: 0, fontSize: 18, fontWeight: 500 }}>Your decks</h2>
      {decks.length === 0 ? <p className="muted" style={{ margin: 0 }}>No decks yet.</p> : (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 6 }}>
          {decks.map((d) => (
            <li key={d.deck} className="row" style={{ justifyContent: 'space-between', gap: 10, padding: '8px 6px 8px 12px', borderRadius: 14, background: 'var(--soft)' }}>
              <span style={{ minWidth: 0 }}><span style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.deck}</span><span className="muted" style={{ fontSize: 13 }}>{d.cards.toLocaleString()} cards</span></span>
              <span className="row" style={{ gap: 6, flex: 'none' }}>
              <button className="btn btn-sm deck-share" disabled={!!busy || !!sharing} onClick={() => share(d.deck)} aria-label={`Share ${d.deck} by link`}
                style={{ minHeight: 40, padding: '0 14px', fontSize: 14, background: 'var(--card)', color: 'var(--text)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Share2 size={15} aria-hidden="true" />{sharing === d.deck ? 'Packing…' : 'Share'}
              </button>
              <button className="btn btn-sm" disabled={!!busy} onClick={() => remove(d.deck)} aria-label={arm === d.deck ? `Confirm removing ${d.deck}` : `Remove ${d.deck}`}
                style={{ flex: 'none', minHeight: 40, padding: '0 14px', fontSize: 14, background: arm === d.deck ? '#E5484D' : 'var(--card)', color: arm === d.deck ? '#fff' : 'var(--text)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Trash2 size={15} aria-hidden="true" />{busy === d.deck ? 'Removing…' : arm === d.deck ? 'Tap to confirm' : 'Remove'}
              </button>
              </span>
            </li>
          ))}
        </ul>
      )}
      {shared && (
        <div className="share-result" role="status">
          <span style={{ fontSize: 14 }}>Link for <b style={{ fontWeight: 500 }}>{shared.deck}</b> is ready. Anyone with it can import the deck.</span>
          <div className="row" style={{ gap: 6 }}>
            <input readOnly value={shared.link} aria-label="Share link" onFocus={(e) => e.target.select()} />
            <button className="btn btn-sm" onClick={copy} aria-label="Copy link">{copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}{copied ? 'Copied' : 'Copy'}</button>
            {'share' in navigator && <button className="btn btn-sm" onClick={send}>Send…</button>}
          </div>
          <span className="muted" style={{ fontSize: 12.5 }}>{shared.note}</span>
        </div>
      )}
      {note && <p role="status" className="muted" style={{ margin: 0, fontSize: 13 }}>{note}</p>}
      <p className="muted" style={{ margin: 0, fontSize: 12.5, lineHeight: 1.5 }}>Removing a deck deletes its cards, review history and images from this device. Export a backup first if you might want it back.</p>
    </section>
  )
}
