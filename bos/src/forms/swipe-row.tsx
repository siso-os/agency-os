// uihub: siso:bos-swipe-row
// Ant Design Mobile SwipeAction (MIT), adapted to one trailing action and native pointer events.
// A short pull reveals the action. A long pull commits it on release only for reversible actions.
import { useId, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { Ellipsis, X } from 'lucide-react'
import { BosFrame } from '../core/frame.tsx'
import type { BosCommon } from '../core/types.ts'
import { useBosT } from './say.ts'
import { useDisclosure } from './use-daily.ts'
import './forms.css'

export interface SwipeRowProps extends BosCommon {
  label: string
  children: ReactNode
  action: string
  icon?: ReactNode
  /** Must offer undo when commitOnPull is on. */
  onAction: () => void
  commitOnPull?: boolean
  /** With a mouse the action itself waits at the end of a row pointed at, one press away. Must offer undo, and needs an icon. */
  atHand?: boolean
  /** Keep mouse dragging for an existing reorder gesture. */
  touchOnly?: boolean
  /** Reveal from the leading side, leaving the phone edge to browser Back. */
  leading?: boolean
}

export function SwipeRow({ label, children, action, icon, onAction, commitOnPull, atHand, touchOnly, leading, readOnly, className, ...frame }: SwipeRowProps) {
  const t = useBosT(), id = useId(), toggle = useRef<HTMLButtonElement>(null)
  const button = useRef<HTMLButtonElement>(null), { row, open, setOpen, hold, cancelHold } = useDisclosure(!!readOnly || !!touchOnly)
  const [armed, arm] = useState(false), now = !!atHand && !open
  const [offset, setOffset] = useState<number>(), suppress = useRef(false)
  const start = useRef<{ id: number; x: number; y: number; width: number; time: number; rtl: boolean } | null>(null)
  const end = (e: PointerEvent<HTMLDivElement>) => {
    const s = start.current
    if (!s || s.id !== e.pointerId || (e.type === 'lostpointercapture' && e.target !== e.currentTarget)) return
    cancelHold()
    start.current = null
    setOffset(undefined); arm(false)
    if (e.type !== 'pointerup' || !suppress.current) return
    const dx = (s.x - e.clientX) * (s.rtl ? -1 : 1)
    if (commitOnPull && !open && dx >= s.width * 1.55) { onAction(); return }
    const projected = dx + dx * 50 / Math.max(50, e.timeStamp - s.time)
    setOpen((open ? s.width : 0) + projected > s.width / 2)
  }
  const close = () => { setOpen(false); toggle.current?.focus({ preventScroll: true }) }
  const shift = offset ?? (open ? button.current?.offsetWidth ?? 0 : 0)
  return <BosFrame {...frame} label={label} height={72}>{() => readOnly ? children : (
    <div ref={row} className={['bos-swipe', className].filter(Boolean).join(' ')} data-leading={leading || undefined} data-hold={!touchOnly || undefined} data-open={open || undefined} data-armed={armed || undefined}
      style={{ '--bos-slide': shift + 'px' } as React.CSSProperties} data-drag={offset !== undefined || undefined}
      onKeyDown={e => { if (open && e.key === 'Escape') { e.stopPropagation(); close() } }}>
      <div className="bos-swipe-face"
        onPointerDown={e => {
          if (!e.isPrimary || e.button !== 0 || !e.currentTarget.contains(e.target as Node)) return
          if (leading && (e.clientX < 24 || e.clientX > window.innerWidth-24 || (e.target as Element).closest('button,a,input,dialog,video,audio'))) return
          suppress.current = false
          cancelHold()
          if (touchOnly && e.pointerType === 'mouse') return
          start.current = { id: e.pointerId, x: e.clientX, y: e.clientY, time: e.timeStamp, width: button.current!.offsetWidth, rtl: (getComputedStyle(e.currentTarget).direction === 'rtl') !== !!leading }
          // Reorderable rows already use a hold to pick up the row.
          if (!touchOnly && !open && e.pointerType === 'touch' && !toggle.current?.contains(e.target as Node)) {
            hold(() => {
              start.current = null
              suppress.current = true
              setOpen(true)
            })
          }
        }}
        onContextMenu={e => {
          if (!touchOnly && ((e.nativeEvent as PointerEvent['nativeEvent']).pointerType === 'touch' || suppress.current)) e.preventDefault()
        }}
        onPointerMove={e => {
          const s = start.current
          if (!s || s.id !== e.pointerId) return
          const dx = (s.x - e.clientX) * (s.rtl ? -1 : 1)
          if (Math.abs(dx) >= 8 || Math.abs(e.clientY - s.y) >= 6) cancelHold()
          if (!suppress.current) {
            if ((touchOnly && e.timeStamp - s.time >= 350) || (Math.abs(e.clientY - s.y) > Math.abs(dx) && Math.abs(e.clientY - s.y) >= 6)) { start.current = null; return }
            if (Math.abs(dx) < 8) return
            e.currentTarget.setPointerCapture(e.pointerId)
            suppress.current = true
          }
          arm(!!commitOnPull && !open && dx >= s.width * 1.55)
          setOffset(Math.max(0, Math.min(s.width, (open ? s.width : 0) + dx)))
        }}
        onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}
        onDragStart={e => { if (!touchOnly) e.preventDefault() }}
        onClickCapture={e => {
          // The action can open a portal. Its first tap belongs to that sheet, never to the swipe.
          if (!e.currentTarget.contains(e.target as Node)) return
          if (suppress.current && e.detail) { e.preventDefault(); e.stopPropagation(); suppress.current = false }
          else if (open && !toggle.current?.contains(e.target as Node)) { e.preventDefault(); e.stopPropagation(); close() }
        }}>
        {children}
        <button type="button" className="bos-swipe-toggle" ref={toggle} title={now ? action : undefined} aria-label={now ? action + ' · ' + label : t(open ? 'swipe.close' : 'swipe.show', { name: label })}
          aria-expanded={now ? undefined : open} aria-controls={now ? undefined : id} onClick={() => now ? onAction() : setOpen(!open)}>
          {now ? icon : open ? <X aria-hidden="true" /> : <Ellipsis aria-hidden="true" />}
        </button>
      </div>
      <button ref={button} type="button" id={id} className="bos-swipe-action" aria-hidden={!open} tabIndex={open ? 0 : -1}
        disabled={!open} aria-label={action + ' · ' + label} onClick={() => { close(); onAction() }}>{icon}{action}</button>
    </div>
  )}</BosFrame>
}
