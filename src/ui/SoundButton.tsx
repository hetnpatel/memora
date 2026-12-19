import { useEffect, useRef, useState } from 'react'
import { Music2, VolumeX } from 'lucide-react'
import { setAmbientVolume, type Ambient } from '../core/ambient'

export const SOUND_ORDER: [Ambient, string][] = [['off', 'Off'], ['lofi', 'Lo-fi'], ['piano', 'Piano'], ['fireside', 'Fireside'], ['rain', 'Rain'], ['brown', 'Brown']]

/** Toolbar sound control: tap to move to the next sound, press and hold (or right-click) for volume. */
/** Tempo of each music sound, so the icon can pulse along; the others breathe slowly. */
const BPM: Partial<Record<Ambient, number>> = { lofi: 72, piano: 60, fireside: 64 }

export default function SoundButton({ ambient, volume, onAmbient, onVolume, playing = false }: { ambient: Ambient; volume: number; onAmbient: (a: Ambient) => void; onVolume: (v: number) => void; playing?: boolean }) {
  const [open, setOpen] = useState(false)
  const hold = useRef<ReturnType<typeof setTimeout>>(undefined), held = useRef(false), box = useRef<HTMLSpanElement>(null)
  useEffect(() => { setAmbientVolume(volume) }, [volume])
  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    addEventListener('pointerdown', away); addEventListener('keydown', esc)
    return () => { removeEventListener('pointerdown', away); removeEventListener('keydown', esc) }
  }, [open])
  const i = Math.max(0, SOUND_ORDER.findIndex(([id]) => id === ambient)), label = SOUND_ORDER[i][1]
  const next = () => onAmbient(SOUND_ORDER[(i + 1) % SOUND_ORDER.length][0])
  return (
    <span className={`sound-btn${playing && ambient !== 'off' ? ' playing' : ''}`} ref={box} style={{ ['--beat' as string]: `${BPM[ambient] ? 60 / BPM[ambient]! : 4}s` }}>
      <button className="pill glass" aria-label={`Focus sound: ${label}. Tap for the next sound, hold for volume`} title="Tap: next sound · Hold: volume"
        onPointerDown={() => { held.current = false; hold.current = setTimeout(() => { held.current = true; setOpen(true) }, 450) }}
        onPointerUp={() => clearTimeout(hold.current)} onPointerLeave={() => clearTimeout(hold.current)}
        onClick={(e) => { if (held.current) { e.preventDefault(); return } if (e.detail === 0 && open) return; next() }}
        onContextMenu={(e) => { e.preventDefault(); clearTimeout(hold.current); setOpen(true) }}
        onKeyDown={(e) => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); setOpen(true) } }}>
        {ambient === 'off' ? <VolumeX size={17} strokeWidth={1.9} aria-hidden="true" /> : <Music2 size={17} strokeWidth={1.9} aria-hidden="true" />}
        <span className="sound-label">{label}</span>
      </button>
      {open && (
        <span className="sound-pop" role="dialog" aria-label="Sound volume">
          <span className="sound-pop-head"><span>{label}</span><span className="mono">{Math.round(volume * 100)}%</span></span>
          <input type="range" min={0} max={100} step={1} value={Math.round(volume * 100)} aria-label="Volume" autoFocus
            onChange={(e) => onVolume(Number(e.target.value) / 100)} style={{ ['--v' as string]: `${volume * 100}%` }} />
        </span>
      )}
    </span>
  )
}
