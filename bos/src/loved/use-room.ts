// origin: siso build. How many places can stand in the frame's top edge beside whose it is and what is at the right. Under three, and
// on a phone, they fold into a menu; the ones that do not fit go behind "More". And where the page rises: behind the place you are in.
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'

/** `EDGE`: a sheet that hangs from the row keeps this much of the frame free on either side. */
const EDGE = 12
/** `SLIDE`: how long the page's slide lasts, in ms (loved.css); a place that moves a little meanwhile is followed, not jumped to. */
const GAP = 4, SEEN = 28, TURN = 38, MORE = 112, PHONE = 520, SLIDE = 420
export interface Room { fit: number; phone?: boolean }
/** How many of these widths fit in `room`. `asides` are never in the row, but the one you are in stands at its end, or names the
 *  button for the rest, so there is always room for the widest of them. `more`: some never stand in the row, so that button is always there. */
export function fitPlaces(wide: number[], asides: number[], room: number, more = false): number {
  const most = (some: number[]) => Math.max(MORE, ...[...some, ...asides].map((one) => one + TURN)), sum = (some: number[]) => some.reduce((n, one) => n + one + GAP, 0)
  if (sum(wide) + (more ? most([]) : Math.max(0, ...asides)) <= room) return Number.POSITIVE_INFINITY
  let n = wide.length - 1
  while (n > 0 && sum(wide.slice(0, n)) + most(wide.slice(n)) > room) n--
  return Math.max(0, n)
}
/** `row` is what stands there, as text: it is measured again when that changes, and whenever letters arrive. Nothing is remembered:
 *  the same width with the same things in the edge always gives the same row. */
export function useRoom(notch: RefObject<HTMLElement | null>, row: string): Room {
  const [room, setRoom] = useState<Room>({ fit: Number.POSITIVE_INFINITY })
  useLayoutEffect(() => {
    const middle = notch.current, frame = middle?.parentElement, list = middle?.querySelector('ul')
    if (!middle || !frame || !list) return
    let wide: number[] = [], asides: number[] = [], other = 0, more = false
    const bits = ['start', 'end'].flatMap((side) => frame.querySelector<HTMLElement>(`.bos-notch-bit[data-at=${side}]`) ?? [])
    const thumbs = () => frame.clientWidth > 0 && frame.clientWidth <= PHONE
    const place = () => {
      const next: Room = thumbs() ? { fit: 0, phone: true } : !wide.some(Boolean) ? { fit: Number.POSITIVE_INFINITY } : { fit: fitPlaces(wide, asides, frame.clientWidth - bits.reduce((sum, bit) => sum + bit.offsetWidth, 0) - other - SEEN, more) }
      setRoom((now) => (now.fit === next.fit && now.phone === next.phone ? now : next))
    }
    const measure = () => {
      // On a phone every place stands in the thumb bar: nothing to fit, and to measure would lay the whole page out once more.
      if (thumbs()) return place()
      middle.dataset.measure = ''
      wide = [...list.querySelectorAll<HTMLElement>(':scope > li:not([data-panel], [data-aside], [data-away])')].map((one) => one.offsetWidth); asides = [...list.querySelectorAll<HTMLElement>(':scope > li[data-aside] > span, :scope > li[data-away]')].map((one) => one.offsetWidth); other = middle.offsetWidth - list.offsetWidth; more = !!list.querySelector(':scope > li[data-away]')
      delete middle.dataset.measure
      place()
    }
    measure()
    // Not `fonts.ready`: that is already true before the first letter has been asked for, and never says it again.
    const letters = document.fonts as Partial<FontFaceSet> | undefined
    letters?.addEventListener?.('loadingdone', measure)
    const watch = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(place)
    watch?.observe(frame); for (const bit of bits) watch?.observe(bit)
    return () => { letters?.removeEventListener?.('loadingdone', measure); watch?.disconnect() }
  // The brand fills the phone row. Measure its natural width again after the thumb bar leaves.
  }, [notch, row, room.phone])
  return room
}

/** A sheet hangs under the middle of its button, and goes along as far as it must to keep both sides on the glass. */
export function useHang(row: RefObject<HTMLElement | null>, sheet: RefObject<HTMLElement | null>, open: boolean) {
  useLayoutEffect(() => {
    const frame = row.current, one = sheet.current, hook = one?.parentElement
    if (!open || !frame || !one || !hook) return
    const hang = () => {
      let from = 0
      for (let at: HTMLElement | null = hook; at && at !== frame; at = at.offsetParent as HTMLElement | null) from += at.offsetLeft
      const middle = from + (hook.offsetWidth - one.offsetWidth) / 2
      one.style.left = `${Math.max(EDGE, Math.min(middle, frame.clientWidth - EDGE - one.offsetWidth)) - from}px`; one.style.right = 'auto'
    }
    hang()
    const watch = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(hang)
    for (const part of [frame, hook, one]) watch?.observe(part)
    return () => watch?.disconnect()
  }, [row, sheet, open])
}

/** Says where the page rises into the edge: behind what is marked `data-here`. It slides there from the last place, but the first
 *  time, and whenever only the room changed, it simply stands there. `what` is everything that can move it, `place` where you are:
 *  only another place makes it slide. Letters, pictures or a name that arrive while the app opens never do. */
export function useRise(row: RefObject<HTMLElement | null>, what: string, place: string | null) {
  const last = useRef<{ place?: string | null; went: number }>({ went: Number.NEGATIVE_INFINITY })
  useLayoutEffect(() => {
    const edge = row.current
    if (!edge) return
    const stand = () => {
      const here = [...edge.querySelectorAll<HTMLElement>('[data-here]')].find((one) => one.getClientRects().length > 0)
      if (!here) { edge.dataset.rise = 'none'; return }
      let from = 0
      for (let one: HTMLElement | null = here; one && one !== edge; one = one.offsetParent as HTMLElement | null) from += one.offsetLeft
      if (getComputedStyle(edge).direction === 'rtl') from = edge.clientWidth - from - here.offsetWidth
      edge.style.setProperty('--x', `${from}px`); edge.style.setProperty('--w', `${here.offsetWidth}px`); edge.dataset.rise = 'on'
    }
    if (last.current.place !== undefined && last.current.place !== place && edge.dataset.rise === 'on') last.current.went = performance.now()
    last.current.place = place
    // Still unless somebody has just gone to another place. (Taking the slide off and putting it on again around a change did not hold: Chrome slid anyway, from far outside the window.)
    const settle = () => { edge.toggleAttribute('data-slide', performance.now() - last.current.went < SLIDE); stand() }
    settle()
    if (typeof ResizeObserver === 'undefined') return
    // Letters that come later move every place.
    const watch = new ResizeObserver(settle)
    watch.observe(edge); for (const one of edge.querySelectorAll('[data-here], .bos-notch-bit:not([data-at=end]), .bos-notch-bit li')) watch.observe(one)
    return () => watch.disconnect()
  }, [row, what, place])
}
/** Says how many stand in the row whenever that is another number. */
export function useTellFit(many: number, tell?: (many: number) => void): void {
  const now = useRef(tell)
  useEffect(() => { now.current = tell })
  useEffect(() => { now.current?.(many) }, [many])
}
