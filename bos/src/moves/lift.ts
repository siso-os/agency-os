// origin: siso build. Picking a thing up and putting it down somewhere else: with a mouse, a finger held still for a moment,
// or the keys (Space lifts, arrows carry, Space puts down, Escape puts back). One engine for the board and the list.
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'

/** Where a thing would land: in which list, and before which one (null: at the end). */
export interface Spot { list: string; before: string | null }
export interface Lifted { id: string; from: string; spot: Spot; by: 'pointer' | 'keys'; height: number; width: number; /** Why it may not land here. */ refused?: string }
export interface LiftOptions {
  /** The lists in drawn order, and every id in them, also the ones not drawn yet. */
  lists: string[]
  order: Record<string, string[]>
  accepts?: (id: string, list: string) => true | string
  onDrop: (id: string, spot: Spot, from: string) => void
  /** Read aloud: it was lifted, it is over a list, it landed, it went back. */
  say?: (what: 'lift' | 'over' | 'drop' | 'back' | 'refused', id: string, spot: Spot, why?: string) => void
  disabled?: boolean
}

/** The id that follows `id` in its list, which is where it already stands. */
export const nextOf = (order: string[], id: string): string | null => order[order.indexOf(id) + 1] ?? null
/** `order` with `id` taken out of wherever it is and put before `before`. */
export function placed(order: string[], id: string, before: string | null): string[] {
  const rest = order.filter((one) => one !== id), at = before === null ? -1 : rest.indexOf(before)
  return at < 0 ? [...rest, id] : [...rest.slice(0, at), id, ...rest.slice(at)]
}
/** One step with the arrows: up and down inside the list, left and right to the next list, keeping its height. */
export function stepped(options: Pick<LiftOptions, 'lists' | 'order'>, id: string, spot: Spot, key: string): Spot {
  const here = (options.order[spot.list] ?? []).filter((one) => one !== id), at = spot.before === null ? here.length : here.indexOf(spot.before)
  if (key === 'ArrowUp') return { list: spot.list, before: here[Math.max(0, at - 1)] ?? null }
  if (key === 'ArrowDown') return { list: spot.list, before: here[at + 1] ?? null }
  const to = options.lists[options.lists.indexOf(spot.list) + (key === 'ArrowRight' ? 1 : -1)]
  return to === undefined ? spot : { list: to, before: (options.order[to] ?? []).filter((one) => one !== id)[at] ?? null }
}

const HOLD = 240, SLACK = 6, EDGE = 56
export function useLift(options: LiftOptions) {
  const now = useRef(options); now.current = options
  const root = useRef<HTMLDivElement>(null), ghost = useRef<HTMLDivElement>(null)
  const [lifted, setLifted] = useState<Lifted | null>(null), held = useRef<Lifted | null>(null)
  const press = useRef<{ id: string; list: string; card: HTMLElement; x: number; y: number; dx: number; dy: number; touch: boolean; timer: number } | null>(null)
  const at = useRef({ x: 0, y: 0 }), roll = useRef(0), quiet = useRef(false), focus = useRef<string | null>(null)

  const set = useCallback((next: Lifted | null) => { held.current = next; setLifted(next) }, [])
  const judge = useCallback((id: string, from: string, spot: Spot): string | undefined => { const answer = spot.list === from ? true : now.current.accepts?.(id, spot.list) ?? true; return answer === true ? undefined : answer }, [])
  const move = useCallback((spot: Spot) => {
    const have = held.current
    if (!have || (have.spot.list === spot.list && have.spot.before === spot.before)) return
    const refused = judge(have.id, have.from, spot)
    if (have.spot.list !== spot.list || have.by === 'keys') now.current.say?.(refused ? 'refused' : 'over', have.id, spot, refused)
    set({ ...have, spot, refused })
  }, [judge, set])

  /** The list and place under the pointer, read from what is drawn. */
  const under = useCallback((): Spot | null => {
    const have = held.current, box = root.current
    if (!have || !box) return null
    const lists = [...box.querySelectorAll<HTMLElement>('[data-lift-list]')]
    let best: HTMLElement | undefined, near = Infinity
    for (const list of lists) { const r = list.getBoundingClientRect(), far = Math.max(r.left - at.current.x, 0, at.current.x - r.right); if (far < near) { near = far; best = list } }
    if (!best) return null
    const list = best.dataset.liftList!, drawn = [...best.querySelectorAll<HTMLElement>('[data-lift]')].filter((card) => card.dataset.lift !== have.id)
    const middle = at.current.y - press.current!.dy + have.height / 2
    const before = drawn.find((card) => { const r = card.getBoundingClientRect(); return r.top + r.height / 2 > middle })
    if (before) return { list, before: before.dataset.lift! }
    const rest = (now.current.order[list] ?? []).filter((id) => id !== have.id), last = drawn.at(-1)?.dataset.lift
    return { list, before: last === undefined ? null : nextOf(rest, last) }
  }, [])

  const carry = useCallback(() => {
    const from = press.current
    if (!from || !ghost.current) return
    ghost.current.style.transform = `translate3d(${at.current.x - from.dx}px, ${at.current.y - from.dy}px, 0)${held.current && held.current.width < 420 ? " rotate(1.2deg)" : ""}`
  }, [])
  const end = useCallback((drop: boolean) => {
    const have = held.current, from = press.current
    if (from) window.clearTimeout(from.timer)
    cancelAnimationFrame(roll.current); press.current = null
    if (!have) return
    focus.current = have.by === 'keys' ? have.id : null
    const still = have.spot.list === have.from && have.spot.before === nextOf(now.current.order[have.from] ?? [], have.id)
    set(null)
    if (drop && !have.refused && !still) { now.current.say?.('drop', have.id, have.spot); now.current.onDrop(have.id, have.spot, have.from) } else now.current.say?.('back', have.id, have.spot, have.refused)
  }, [set])

  const start = useCallback(() => {
    const from = press.current
    if (!from || held.current) return
    quiet.current = true
    set({ id: from.id, from: from.list, spot: { list: from.list, before: nextOf(now.current.order[from.list] ?? [], from.id) }, by: 'pointer', height: from.card.offsetHeight, width: from.card.offsetWidth })
    now.current.say?.('lift', from.id, { list: from.list, before: null })
    if (from.touch) navigator.vibrate?.(12)
    // Near an edge the board, the list or the page rolls by itself.
    const step = () => {
      const box = root.current
      if (!box || !held.current) return
      const r = box.getBoundingClientRect(), { x, y } = at.current, pull = (far: number) => Math.max(0, 1 - far / EDGE) * 14
      box.scrollLeft += pull(r.right - x) - pull(x - r.left)
      const list = box.querySelector<HTMLElement>(`[data-lift-list="${CSS.escape(held.current.spot.list)}"]`)
      const down = pull(window.innerHeight - y) - pull(y)
      if (list && list.scrollHeight > list.clientHeight + 1) { const l = list.getBoundingClientRect(); list.scrollTop += pull(l.bottom - y) - pull(y - l.top) } else if (down) window.scrollBy(0, down)
      const spot = under(); if (spot) move(spot)
      roll.current = requestAnimationFrame(step)
    }
    roll.current = requestAnimationFrame(step)
  }, [move, set, under])

  useEffect(() => {
    const over = (event: globalThis.PointerEvent) => {
      const from = press.current
      if (!from) return
      at.current = { x: event.clientX, y: event.clientY }
      if (!held.current) {
        const far = Math.hypot(event.clientX - from.x, event.clientY - from.y)
        if (from.touch ? far > SLACK + 2 : far <= SLACK) { if (from.touch) end(false); return }
        if (!from.touch) start()
      }
      carry()
    }
    const up = () => end(true), stop = () => end(false)
    // A finger that has lifted a card carries it; it must not scroll the page under it.
    const hold = (event: TouchEvent) => { if (held.current?.by === 'pointer') event.preventDefault() }
    const key = (event: globalThis.KeyboardEvent) => { if (event.key === 'Escape' && held.current) { event.preventDefault(); event.stopPropagation(); end(false) } }
    // The click that follows a drop is not a click on the card.
    const click = (event: MouseEvent) => { if (quiet.current) { event.preventDefault(); event.stopPropagation() } quiet.current = false }
    window.addEventListener('pointermove', over); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', stop); window.addEventListener('blur', stop)
    window.addEventListener('touchmove', hold, { passive: false }); window.addEventListener('keydown', key, true)
    const fresh = () => { quiet.current = false }
    const box = root.current; box?.addEventListener('click', click, true); box?.addEventListener('pointerdown', fresh, true)
    return () => {
      window.removeEventListener('pointermove', over); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', stop); window.removeEventListener('blur', stop)
      window.removeEventListener('touchmove', hold); window.removeEventListener('keydown', key, true); box?.removeEventListener('click', click, true); box?.removeEventListener('pointerdown', fresh, true); cancelAnimationFrame(roll.current)
    }
  }, [carry, end, start])

  // What makes room slides there; what was put down with the keys has them again.
  const tops = useRef(new Map<string, { x: number; y: number }>())
  useLayoutEffect(() => {
    if (lifted?.by === 'pointer') carry()
    const box = root.current
    if (!box) return
    const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches, next = new Map<string, { x: number; y: number }>()
    for (const card of box.querySelectorAll<HTMLElement>('[data-lift]')) {
      const id = card.dataset.lift!, r = { x: card.offsetLeft, y: card.offsetTop }, was = tops.current.get(id)
      next.set(id, r)
      if (was && !calm && (was.x !== r.x || was.y !== r.y) && Math.abs(was.y - r.y) < 900 && card.animate) card.animate([{ transform: `translate(${was.x - r.x}px, ${was.y - r.y}px)` }, { transform: 'none' }], { duration: 170, easing: 'cubic-bezier(.2, .8, .3, 1)' })
    }
    tops.current = lifted ? next : new Map()
    // Carried into another list the card is drawn anew; the keys stay on it.
    if (lifted?.by === 'keys') box.querySelector<HTMLElement>(`[data-lift="${CSS.escape(lifted.id)}"] [data-lift-handle]`)?.focus()
    if (!lifted && focus.current) { box.querySelector<HTMLElement>(`[data-lift="${CSS.escape(focus.current)}"] [data-lift-handle]`)?.focus(); focus.current = null }
  }, [lifted, carry])

  /** On the thing itself (or its grip): what lifts it. */
  const grip = (id: string, list: string) => ({
    'data-lift-handle': '',
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      if (now.current.disabled || event.button !== 0 || held.current || (event.target as HTMLElement).closest('[data-no-lift]')) return
      const card = event.currentTarget.closest<HTMLElement>('[data-lift]')
      if (!card) return
      const r = card.getBoundingClientRect(), touch = event.pointerType !== 'mouse'
      quiet.current = false; at.current = { x: event.clientX, y: event.clientY }
      press.current = { id, list, card, x: event.clientX, y: event.clientY, dx: event.clientX - r.left, dy: event.clientY - r.top, touch, timer: touch ? window.setTimeout(start, HOLD) : 0 }
    },
    onContextMenu: (event: { preventDefault: () => void }) => { if (press.current?.touch) event.preventDefault() },
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      if (now.current.disabled || event.target !== event.currentTarget) return
      const have = held.current
      if (event.key === ' ') {
        event.preventDefault()
        if (have) { end(true); return }
        const spot = { list, before: nextOf(now.current.order[list] ?? [], id) }
        set({ id, from: list, spot, by: 'keys', height: event.currentTarget.closest<HTMLElement>('[data-lift]')?.offsetHeight ?? 60, width: 0 }); now.current.say?.('lift', id, spot)
      } else if (have && event.key.startsWith('Arrow')) { event.preventDefault(); move(stepped(now.current, id, have.spot, event.key)) }
      else if (have && event.key === 'Tab') event.preventDefault()
      else if (have && event.key === 'Enter') { event.preventDefault(); end(true) }
    },
  })
  return { root, ghost, lifted, grip }
}
