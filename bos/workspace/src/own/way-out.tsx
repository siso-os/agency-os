// origin: siso build. The way back to our own places from an app that has the whole window (block.ts `alone`): a small tab at the very edge, one
// press on a desk and on a phone. It can be dragged along the edge and to the other one, where it is in nobody's way, and it stays there.
import { useRef, useState, type CSSProperties } from 'react'
import { ChevronsLeft, LayoutGrid } from 'lucide-react'
import { usePhone } from '../base/turn.ts'
import { keyed, words } from '../base/words.ts'
import { isNew, keepSpot, known, nudged, spotAt, spotKept, type Spot } from './bars.ts'
import './way-out.css'

const useT = words({ show: 'All places', away: 'Put the places away' }, { show: 'Tất cả các mục', away: 'Cất các mục đi' })
export default function WayOut({ open, onTurn }: { open: boolean; onTurn: (open: boolean) => void }) {
  const t = useT(), phone = usePhone(), [spots, setSpots] = useState<{ phone: boolean; at: Spot } | null>(null), at = spots?.phone === phone ? spots.at : spotKept(phone), [fresh, setFresh] = useState(isNew)
  const from = useRef<{ x: number; y: number; moved: boolean } | null>(null), put = (next: Spot) => { setSpots({ phone, at: next }); keepSpot(phone, next) }
  const turn = () => { if (from.current?.moved) return; known(); setFresh(false); onTurn(!open) }
  return (
    <button type="button" className="ws-way-out" data-side={at.side} data-new={fresh && !open ? '' : undefined} style={{ '--down': `${at.down}%` } as CSSProperties}
      aria-expanded={open} aria-label={open ? t.away : t.show} title={open ? t.away : `${t.show} (${keyed('Shift K')})`} aria-keyshortcuts="Meta+Shift+K Control+Shift+K"
      onPointerDown={(event) => { from.current = { x: event.clientX, y: event.clientY, moved: false }; event.currentTarget.setPointerCapture(event.pointerId) }}
      onPointerMove={(event) => { const was = from.current; if (!was || !event.currentTarget.hasPointerCapture(event.pointerId)) return; if (!was.moved && Math.hypot(event.clientX - was.x, event.clientY - was.y) < 8) return; was.moved = true; setSpots({ phone, at: spotAt(event.clientX, event.clientY) }) }}
      onPointerUp={(event) => { if (from.current?.moved) put(spotAt(event.clientX, event.clientY)) }}
      onKeyDown={(event) => { from.current = null; const by = event.key === 'ArrowUp' ? -6 : event.key === 'ArrowDown' ? 6 : 0; if (by) { event.preventDefault(); put(nudged(at, by)) } }} onClick={turn}>
      <span>{open ? <ChevronsLeft aria-hidden="true" /> : <LayoutGrid aria-hidden="true" />}<b>{t.show}</b></span>
    </button>
  )
}
