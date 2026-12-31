// origin: siso build. Hands on a board: lift a card and the others make room, draw its edge and the others give way, or do both with the
// arrow keys. While a hand is on it nothing is written; what comes of it is one step back.
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react'
import type { Box } from '../base/box.ts'
import { between, colsFor, nearest, pack, type Packed, type Piece } from './pack.ts'

export const GAP = 30, ROW = 198
interface Held { id: string; how: 'move' | 'size'; /** Its place in the order. */ n: number; /** Where it is now, px. */ x: number; y: number; w: number; tall: boolean }
interface Start { id: string; how: Held['how']; px: number; py: number; /** From the hand to its corner. */ dx: number; dy: number; w: number; tall: boolean; n: number; on: boolean; pointer: number }
export interface Hands { board: RefObject<HTMLDivElement | null>; width: number; row: number; packed: Packed; held: Held | null; said: string
  grab: (event: PointerEvent, id: string, how: Held['how']) => void; keys: (event: KeyboardEvent, id: string) => void; /** A press that was a drag opens nothing. */ dragged: () => boolean }

/** What lies on a board: cards of numbers, or the parts of a screen. */
type Laid = Piece & { order: number }
export function useBoard(box: Box, cards: Laid[], say: (id: string, n: number, all: number, wide: number) => string, of: 'card' | 'part' | ((id: string, at: number) => void) = 'card', /** How high a band stands for so many bands, px. */ high: (rows: number) => number = () => ROW): Hands {
  const board = useRef<HTMLDivElement>(null), [width, setWidth] = useState(0), [held, setHeld] = useState<Held | null>(null), [said, setSaid] = useState(''), start = useRef<Start | null>(null), was = useRef(false), cols = colsFor(width)
  // Measured before the first frame is painted: the cards are there with the page, and no empty board is seen before them.
  useLayoutEffect(() => {
    const at = board.current; if (!at) return
    const { paddingInlineStart, paddingInlineEnd } = getComputedStyle(at), watch = new ResizeObserver(([one]) => { setWidth(Math.round(one!.contentRect.width)) })
    setWidth(Math.round(at.clientWidth - (parseFloat(paddingInlineStart) || 0) - (parseFloat(paddingInlineEnd) || 0)))
    watch.observe(at); return () => { watch.disconnect() }
  }, [])
  const rest = held ? cards.filter((one) => one.id !== held.id) : cards, mine = held && cards.find((one) => one.id === held.id)
  const list = held && mine ? (held.how === 'move' ? [...rest.slice(0, held.n), mine, ...rest.slice(held.n)] : cards.map((one) => (one === mine ? { ...one, wide: Math.round((held.w * 12) / cols), tall: held.tall } : one))) : cards
  const packed = pack(list, cols, held?.how === 'size' ? { id: held.id, w: held.w } : undefined), cell = (width + GAP) / cols, put = (id: string, part: Partial<Laid>) => { if (of === 'card') box.patch('card', id, part); else if (of === 'part') box.patch('part', id, part) }
  const row = high(packed.rows), now = useRef({ of, cards, cols, cell, held, packed, box, say, put, row }); now.current = { of, cards, cols, cell, held, packed, box, say, put, row }

  const move = (id: string, n: number) => {
    const { cards, box, say, put } = now.current, others = cards.filter((one) => one.id !== id), at = Math.max(0, Math.min(n, others.length)); if (cards[at]?.id === id) return
    if (!cards.some((one) => one.id === id)) return
    if (typeof now.current.of === 'function') {
      now.current.of(id, at)
      setSaid(say(id, at + 1, cards.length, cards[at]!.wide))
      return
    }
    const order = between(others, at)
    if ((others[at - 1]?.order ?? -Infinity) < order && order < (others[at]?.order ?? Infinity)) put(id, { order })
    else box.together(() => { [...others.slice(0, at).map((one) => one.id), id, ...others.slice(at).map((one) => one.id)].forEach((one, n) => { put(one, { order: n + 1 }) }) })
    setSaid(say(id, at + 1, cards.length, cards.find((one) => one.id === id)!.wide))
  }
  /** The whole band keeps what it came to, so it stands the same when it is opened again. */
  const size = (id: string, packed: Packed, cols: number, tall: boolean) => {
    const { box, cards, say, put } = now.current, band = packed.bands.find((one) => one.includes(id)) ?? [id]
    box.together(() => { for (const each of band) { const one = cards.find((card) => card.id === each)!, wide = cols === 1 ? one.wide : Math.round((packed.places.get(each)!.w * 12) / cols), stands = each === id ? tall : one.tall; if (wide !== one.wide || !!stands !== !!one.tall) put(each, { wide, tall: stands || undefined }) } if (of === 'part' && tall !== !!cards.find((one) => one.id === id)!.tall) box.patch('part', id, { set: true }) })
    setSaid(say(id, cards.findIndex((one) => one.id === id) + 1, cards.length, Math.round((packed.places.get(id)!.w * 12) / cols)))
  }
  const act = useRef({ move, size }); act.current = { move, size }

  useEffect(() => {
    let frame = 0, last: { x: number; y: number } | null = null
    const scroller = () => { let at = board.current?.parentElement; while (at && !/auto|scroll/.test(getComputedStyle(at).overflowY)) at = at.parentElement; return at }
    const place = () => {
      const from = start.current, at = board.current?.getBoundingClientRect(); if (!from?.on || !last || !at) return
      const { cards, cols, cell, held, row } = now.current
      if (from.how === 'size') { const w = Math.max(1, Math.min(cols, Math.round(from.w + (last.x - from.px) / cell))), down = (last.y - from.py) / (row + GAP), tall = from.tall ? down > -.4 : down > .4; if (held?.w !== w || held.tall !== tall) setHeld({ id: from.id, how: 'size', n: from.n, x: 0, y: 0, w, tall }); return }
      const x = last.x - at.left - from.dx, y = last.y - at.top - from.dy, spot = now.current.packed.places.get(from.id); if (!spot) return
      const n = nearest(cards, from.id, cols, { x: x / cell + spot.w / 2, y: y / (row + GAP) + spot.h / 2 }, held?.n ?? from.n, { x: cell, y: row + GAP })
      setHeld({ id: from.id, how: 'move', n, x, y, w: spot.w, tall: spot.h > 1 })
    }
    const roll = () => {
      const at = last && start.current?.on && start.current.how === 'move' ? scroller() : null
      if (at && last) { const edge = at.getBoundingClientRect(), up = edge.top + 70 - last.y, under = last.y - (edge.bottom - 70), by = up > 0 ? -up / 5 : under > 0 ? under / 5 : 0; if (by) { at.scrollTop += by; place() } }
      frame = requestAnimationFrame(roll)
    }
    const moved = (event: globalThis.PointerEvent) => {
      const from = start.current; if (!from || event.pointerId !== from.pointer) return
      last = { x: event.clientX, y: event.clientY }
      // Less than four pixels is a press with an unsteady hand.
      if (!from.on) { if (Math.hypot(last.x - from.px, last.y - from.py) < 4) return; from.on = true; was.current = true; board.current?.setPointerCapture(from.pointer); frame = requestAnimationFrame(roll) }
      place()
    }
    const done = (event: globalThis.PointerEvent) => {
      const from = start.current; if (!from || event.pointerId !== from.pointer) return
      const { held, packed, cols } = now.current; start.current = null; last = null; cancelAnimationFrame(frame)
      if (from.on && held && event.type === 'pointerup') { if (from.how === 'move') act.current.move(held.id, held.n); else act.current.size(held.id, packed, cols, held.tall) }
      setHeld(null)
      // The click that follows a drag comes right after this.
      requestAnimationFrame(() => { was.current = false })
    }
    const drop = (event: globalThis.KeyboardEvent) => { if (event.key === 'Escape' && start.current?.on) { event.stopPropagation(); start.current = null; last = null; cancelAnimationFrame(frame); setHeld(null) } }
    window.addEventListener('pointermove', moved); window.addEventListener('pointerup', done); window.addEventListener('pointercancel', done); window.addEventListener('keydown', drop, true)
    return () => { cancelAnimationFrame(frame); window.removeEventListener('pointermove', moved); window.removeEventListener('pointerup', done); window.removeEventListener('pointercancel', done); window.removeEventListener('keydown', drop, true) }
  }, [])

  return {
    board, width, row, packed, held, said, dragged: () => was.current,
    grab(event, id, how) {
      if (event.button || start.current) return
      const spot = packed.places.get(id), at = board.current?.getBoundingClientRect(); if (!spot || !at) return
      start.current = { id, how, px: event.clientX, py: event.clientY, dx: event.clientX - at.left - spot.x * cell, dy: event.clientY - at.top - spot.y * (row + GAP), w: spot.w, tall: spot.h > 1, n: cards.findIndex((one) => one.id === id), on: false, pointer: event.pointerId }
    },
    keys(event, id) {
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key]; if (!step || event.ctrlKey || event.metaKey) return
      event.preventDefault()
      const n = cards.findIndex((one) => one.id === id), one = cards[n]!; if (!event.shiftKey || typeof of === 'function') return move(id, n + step)
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') return size(id, pack(cards.map((each) => (each === one ? { ...one, tall: step > 0 } : each)), cols), cols, step > 0)
      const w = Math.max(1, Math.min(cols, packed.places.get(id)!.w + step)); size(id, pack(cards.map((each) => (each === one ? { ...one, wide: Math.round((w * 12) / cols) } : each)), cols, { id, w }), cols, !!one.tall)
    },
  }
}
