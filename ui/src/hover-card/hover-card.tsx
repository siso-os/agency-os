// uihub: arc:hover-card
// Rebuilt on the kit's tokens (--sys roles, tokens/default.css) from the source app's copy,
// (PROVENANCE.md names it).
// Arc's hover card, rebuilt without Radix or motion: a read-only preview that opens after 500 ms of hover (80 ms when
// another card was open in the last 300 ms), opens at once on keyboard focus, stays open while the pointer travels
// into it, closes 140 ms after leave or on Escape, and toggles on tap. One card is open on the page at a time. The card
// is drawn on document.body, so no overflow: hidden parent clips it.
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { FocusEvent, PointerEvent as ReactPointerEvent, ReactNode, Ref } from 'react'
import { createPortal } from 'react-dom'
import { hostDialog } from '../top-layer.ts'
import './hover-card.css'

const OPEN_DELAY = 500
const CLOSE_DELAY = 140
const SKIP_WINDOW = 300
const INTENT = 80
const WIDTH = 320

let openId: string | null = null
let closedAt = -Infinity
const listeners = new Set<() => void>()
const cards = {
  subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener) } },
  get: () => openId,
  warm: () => openId !== null || performance.now() - closedAt < SKIP_WINDOW,
  open(id: string) { if (openId === id) return; openId = id; listeners.forEach(l => l()) },
  close(id: string) { if (openId !== id) return; openId = null; closedAt = performance.now(); listeners.forEach(l => l()) },
}

export interface HoverTriggerProps {
  ref: Ref<HTMLButtonElement>
  onPointerDown: (event: ReactPointerEvent) => void
  onPointerEnter: (event: ReactPointerEvent) => void
  onPointerLeave: (event: ReactPointerEvent) => void
  onFocus: (event: FocusEvent<HTMLButtonElement>) => void
  onBlur: () => void
  onClick: () => void
  'aria-describedby'?: string
  'aria-expanded': boolean
}

export function HoverCard({ content, children }: { content: ReactNode; children: (trigger: HoverTriggerProps) => ReactNode }) {
  const id = useId()
  const cardId = `${id}-card`
  const open = useSyncExternalStore(cards.subscribe, cards.get, () => null) === id
  const trigger = useRef<HTMLButtonElement>(null)
  const card = useRef<HTMLDivElement>(null)
  const timers = useRef({ open: 0, close: 0 })
  const inside = useRef({ trigger: false, card: false, focus: false })
  const pointer = useRef('')
  const [place, setPlace] = useState<{ top: number; left: number; side: 'top' | 'bottom' } | null>(null)

  const clear = () => { window.clearTimeout(timers.current.open); window.clearTimeout(timers.current.close) }
  const show = useCallback(() => { clear(); cards.open(id) }, [id])
  const hide = useCallback(() => { clear(); cards.close(id) }, [id])
  const scheduleClose = () => {
    clear()
    timers.current.close = window.setTimeout(() => {
      if (!inside.current.trigger && !inside.current.card && !inside.current.focus) hide()
    }, CLOSE_DELAY)
  }

  useEffect(() => () => { clear(); cards.close(id) }, [id])

  // Placed under the trigger, or above it when there is no room below; kept inside the viewport.
  useLayoutEffect(() => {
    if (!open) { setPlace(null); return }
    const measure = () => {
      const r = trigger.current?.getBoundingClientRect()
      if (!r) return
      const width = Math.min(WIDTH, innerWidth - 24)
      const left = Math.min(Math.max(12, r.left), innerWidth - width - 12)
      const below = innerHeight - r.bottom >= 160 || r.top < 160
      setPlace({ left, top: below ? r.bottom + 8 : r.top - 8, side: below ? 'bottom' : 'top' })
    }
    measure()
    addEventListener('scroll', measure, true)
    addEventListener('resize', measure)
    return () => { removeEventListener('scroll', measure, true); removeEventListener('resize', measure) }
  }, [open])

  // Escape closes; a press anywhere else closes a card opened by tap.
  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') hide() }
    const onDown = (event: PointerEvent) => {
      const target = event.target as Node
      if (trigger.current?.contains(target) || card.current?.contains(target)) return
      hide()
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onDown)
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('pointerdown', onDown) }
  }, [open, hide])

  const props: HoverTriggerProps = {
    ref: trigger,
    onPointerDown: event => { pointer.current = event.pointerType },
    onPointerEnter: event => {
      pointer.current = event.pointerType
      if (event.pointerType === 'touch') return
      inside.current.trigger = true
      window.clearTimeout(timers.current.close)
      if (open) return
      window.clearTimeout(timers.current.open)
      timers.current.open = window.setTimeout(show, cards.warm() ? INTENT : OPEN_DELAY)
    },
    onPointerLeave: event => {
      if (event.pointerType === 'touch') return
      inside.current.trigger = false
      scheduleClose()
    },
    onFocus: event => {
      if (pointer.current === 'touch' || !event.currentTarget.matches(':focus-visible')) return
      inside.current.focus = true
      show()
    },
    onBlur: () => { inside.current.focus = false; scheduleClose() },
    // A tap toggles; a mouse click pins an open card.
    onClick: () => { if (pointer.current === 'touch' && open) hide(); else show() },
    'aria-describedby': open ? cardId : undefined,
    'aria-expanded': open,
  }

  return (
    <>
      {children(props)}
      {open && place && createPortal(
        <div
          ref={card}
          id={cardId}
          role="tooltip"
          className="hc"
          data-side={place.side}
          style={{ top: place.top, left: place.left, width: Math.min(WIDTH, innerWidth - 24) }}
          onPointerEnter={() => { inside.current.card = true; window.clearTimeout(timers.current.close) }}
          onPointerLeave={() => { inside.current.card = false; scheduleClose() }}
        >
          {content}
        </div>,
        hostDialog(trigger.current) ?? document.body,
      )}
    </>
  )
}
