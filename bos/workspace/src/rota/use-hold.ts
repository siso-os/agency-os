// origin: siso build. A shift in the hand, whether a mouse, a finger or the keys have it: where it would stand, and what a rule says to
// that, before it is let go. Only the piece itself and the shape over the week hear of each step, so sixty people stay still meanwhile.
import { useEffect, useMemo, useRef, useSyncExternalStore, type FocusEvent, type KeyboardEvent, type PointerEvent, type RefObject } from 'react'
import { grip } from '../calendar/hands.ts'
import type { Duty } from '../base/model.ts'
import { MINUTE, moment, shown, type Trouble } from './plan.ts'
import { wallOf } from '../calendar/times.ts'
import type { Item, Week } from './use-week.ts'

export interface Held { item?: Item; how: 'move' | 'from' | 'until' | 'new'; row: string; day: number; from: number; until: number; copy: boolean; keys?: boolean; /** Where that line stands on the page, and how high. */ top: number; tall: number; /** No room under it: what is said stands above. */ up: boolean; one: Pick<Duty, 'who' | 'start' | 'end' | 'post'>; wrong: Trouble[] }
export class Hold {
  now: Held | null = null
  private hears = new Set<() => void>()
  subscribe = (hear: () => void) => { this.hears.add(hear); return () => { this.hears.delete(hear) } }
  set(next: Held | null) { this.now = next; for (const hear of [...this.hears]) hear() }
}
export const useHold = <T,>(hold: Hold, read: (held: Held | null) => T): T => useSyncExternalStore(hold.subscribe, () => read(hold.now))

const STEP = 15
const snap = (minutes: number) => Math.round(minutes / STEP) * STEP
/** What the shift would be there. */
function heldAt(board: HTMLElement, week: Week, part: Omit<Held, 'one' | 'wrong' | 'top' | 'tall' | 'up'>): Held {
  const { item, row, day, from, until } = part, on = week.days[day]!, was = item?.one, one = { who: week.side === 'people' ? row || undefined : was?.who, post: week.side === 'jobs' ? row || undefined : was?.post, start: moment(on, from, week.zone), end: moment(on, until, week.zone) }
  const line = [...board.querySelectorAll<HTMLElement>('[data-row]')].find((each) => each.dataset.row === row)
  return { ...part, one, top: line?.offsetTop ?? 0, tall: line?.offsetHeight ?? 0, up: !!line && line.getBoundingClientRect().bottom + 130 > (board.closest('[data-scroll]')?.getBoundingClientRect().bottom ?? innerHeight), wrong: week.rules.wrong({ ...one, id: item?.kind === 'duty' && !part.copy ? was?.id : undefined }) }
}
const alike = (a: Held, z: Held) => a.row === z.row && a.day === z.day && a.from === z.from && a.until === z.until && a.copy === z.copy

interface Asks { onDrop: (held: Held) => void; onOpen: (item: Item) => void; onOut: (item: Item) => void; onNew: (row: string, day: number) => void }
export interface Hands { take: (event: PointerEvent<HTMLElement>, item: Item) => void; draw: (event: PointerEvent<HTMLElement>, row: string) => void; open: (item: Item) => void; add: (row: string, day: number) => void; keys: (event: KeyboardEvent<HTMLDivElement>) => void; enter: (event: FocusEvent<HTMLDivElement>) => void }
/** The same functions for as long as the page stands, so a line that did not change is not drawn again. */
export function useHands(hold: Hold, board: RefObject<HTMLDivElement | null>, week: Week, asks: Asks): Hands {
  const now = useRef({ week, asks }); now.current = { week, asks }
  // Whoever leaves the page with something in the hand puts it back.
  useEffect(() => () => hold.set(null), [hold])
  return useMemo(() => build(hold, board, () => now.current.week, () => now.current.asks), [hold, board])
}
function build(hold: Hold, board: RefObject<HTMLDivElement | null>, week: () => Week, asks: () => Asks): Hands {
  const spot = (x: number, y: number) => {
    const at = board.current!, track = at.querySelector('[data-track]')!.getBoundingClientRect(), { days, axis } = week(), over = (x - track.left) / track.width * days.length, day = Math.max(0, Math.min(days.length - 1, Math.floor(over))), rows = [...at.querySelectorAll<HTMLElement>('[data-row]')]
    let row = rows[0]!; const edge = at.querySelector('[data-top]')?.getBoundingClientRect().bottom ?? 0
    for (const one of rows) if (one.getBoundingClientRect().top <= Math.max(y, edge + 1)) row = one; else break
    return { row: row.dataset.row!, day, minutes: axis.cut + (over - day) * axis.span }
  }
  const show = (part: Omit<Held, 'one' | 'wrong' | 'top' | 'tall' | 'up'>) => { const next = heldAt(board.current!, week(), part); if (!hold.now || !alike(hold.now, next)) hold.set(next) }
  const bounds = () => { const { cut, span } = week().axis; return [cut, cut + span] as const }
  /** `copy` with Alt or Ctrl held, at any moment before it is let go. */
  const withKeys = (event: PointerEvent, again: () => void) => {
    const ear = new AbortController(), state = { copy: event.altKey || event.ctrlKey || event.metaKey }, hear = (key: globalThis.KeyboardEvent) => { const next = key.altKey || key.ctrlKey || key.metaKey; if (next !== state.copy) { state.copy = next; if (hold.now) again() } }
    addEventListener('keydown', hear, { signal: ear.signal }); addEventListener('keyup', hear, { signal: ear.signal })
    return { state, end: () => ear.abort() }
  }
  const take = (event: PointerEvent<HTMLElement>, item: Item) => {
    if (item.kind === 'been') return
    const edge = (event.target as HTMLElement).closest<HTMLElement>('[data-edge]')?.dataset.edge as 'from' | 'until' | undefined, how = edge ?? 'move', first = spot(event.clientX, event.clientY), lead = first.day * 1440 + first.minutes - (item.day * 1440 + item.from), long = item.until - item.from
    let last = { x: event.clientX, y: event.clientY }
    const more = withKeys(event, () => step(last))
    const step = (at: { x: number; y: number }) => {
      last = at
      const to = spot(at.x, at.y), [low, high] = bounds(), jobs = week().side === 'jobs', row = item.kind === 'hole' && jobs ? item.row : to.row
      if (how === 'move') {
        // The hours between two days are not drawn: a piece keeps under the finger within a day and jumps to the next with it.
        const aim = to.minutes - Math.max(0, Math.min(long, first.day === item.day ? lead : long / 2)), from = Math.max(low, Math.min(snap(aim), Math.max(low, high - long)))
        show({ item, how, row, day: to.day, from, until: from + long, copy: more.state.copy && item.kind === 'duty' })
      } else {
        const minutes = to.day < item.day ? low : to.day > item.day ? high : to.minutes
        show({ item, how, row: item.row, day: item.day, from: how === 'from' ? Math.max(low, Math.min(snap(minutes), item.until - 2 * STEP)) : item.from, until: how === 'until' ? Math.min(high, Math.max(snap(minutes), item.from + 2 * STEP)) : item.until, copy: false })
      }
    }
    grip(event, { onHold: () => step(last), onMove: step, onDrop: () => { more.end(); const held = hold.now; hold.set(null); if (held) asks().onDrop(held) }, onStop: () => { more.end(); hold.set(null) } })
  }
  /** On an empty stretch: from where it was pressed to where it is let go. */
  const draw = (event: PointerEvent<HTMLElement>, row: string) => {
    const first = spot(event.clientX, event.clientY), at = Math.floor(first.minutes / 30) * 30
    grip(event, {
      onMove: ({ x, y }) => { const to = spot(x, y), [low, high] = bounds(), end = to.day < first.day ? low : to.day > first.day ? high : snap(to.minutes); show({ how: 'new', row, day: first.day, from: Math.max(low, Math.min(at, end)), until: Math.min(high, Math.max(at + 2 * STEP, end)), copy: false }) },
      onDrop: () => { const held = hold.now; hold.set(null); if (held) asks().onDrop(held) }, onStop: () => hold.set(null),
    })
  }
  const itemOf = (at: Element | null) => { const id = (at as HTMLElement | null)?.dataset.id; return id ? week().lines.flatMap((one) => one.items).find((one) => one.id === id) : undefined }
  const focus = (row: number, day: number) => {
    const { lines, days } = week(), r = Math.max(0, Math.min(lines.length - 1, row)), d = Math.max(0, Math.min(days.length - 1, day)), all = [...board.current!.querySelectorAll<HTMLElement>(`[data-at="${r}:${d}"]`)], pieces = all.filter((one) => one.dataset.id)
    ;(pieces[0] ?? all[0])?.focus()
  }
  /** Arrows go from piece to piece. Space picks one up: then they move it, and Enter lets it go. */
  const keys = (event: KeyboardEvent<HTMLDivElement>) => {
    const target = (event.target as HTMLElement).closest<HTMLElement>('[data-at]'), { lines, days, axis } = week(), held = hold.now, way = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as const)[event.key as 'ArrowLeft']
    if (held?.keys) {
      const { cut, span } = axis, long = held.until - held.from, row = lines.findIndex((one) => one.id === held.row), stop = () => { event.preventDefault(); event.stopPropagation() }
      if (way) {
        stop()
        const [x, y] = way
        if (y) show({ ...held, row: lines[Math.max(0, Math.min(lines.length - 1, row + y))]!.id })
        else if (event.shiftKey) show({ ...held, how: 'until', until: Math.max(held.from + 2 * STEP, Math.min(cut + span, held.until + x * STEP)) })
        else if (event.ctrlKey || event.metaKey || event.altKey) show({ ...held, day: Math.max(0, Math.min(days.length - 1, held.day + x)) })
        else { let from = held.from + x * STEP, day = held.day; if (from < cut && day > 0) { day--; from = cut + span - long } else if (from + long > cut + span && day < days.length - 1) { day++; from = cut } from = Math.max(cut, Math.min(from, Math.max(cut, cut + span - long))); show({ ...held, day, from, until: from + long }) }
      } else if (event.key === 'Enter' || event.key === ' ') { stop(); hold.set(null); asks().onDrop(held) }
      else if (event.key === 'Escape' || event.key === 'Tab') { if (event.key === 'Escape') stop(); hold.set(null) }
      else if (event.key.toLowerCase() === 'c' && held.item?.kind === 'duty') { stop(); show({ ...held, copy: !held.copy }) }
      return
    }
    if (!target) return
    const item = itemOf(target), [row = 0, day = 0] = target.dataset.at!.split(':').map(Number)
    if (way) {
      event.preventDefault()
      const [x, y] = way, beside = x ? [...board.current!.querySelectorAll<HTMLElement>(`[data-at="${row}:${day}"][data-id]`)] : [], next = beside[beside.indexOf(target) + x]
      if (x && item && next) next.focus(); else if (y || (day + x >= 0 && day + x < days.length)) focus(row + y, day + x)
    } else if (event.key === ' ') { event.preventDefault(); if (item && item.kind !== 'been') hold.set({ ...heldAt(board.current!, week(), { item, how: 'move', row: item.row, day: item.day, from: item.from, until: item.until, copy: false }), keys: true }) }
    else if (event.key === 'Enter') { event.preventDefault(); if (item) asks().onOpen(item); else asks().onNew(lines[row]!.id, day) }
    else if ((event.key === 'Delete' || event.key === 'Backspace') && item) { event.preventDefault(); asks().onOut(item); focus(row, day) }
  }
  return { take, draw, open: (item) => asks().onOpen(item), add: (row, day) => asks().onNew(row, day), keys, enter: (event) => { if (event.target === event.currentTarget) focus(0, 0) } }
}
/** Which day's column a moment stands in, and how far along it: for the line that says now. */
export function nowOn(week: Pick<Week, 'days' | 'axis' | 'zone' | 'now'>): { day: number; at: number } | undefined {
  const wall = shown(week.now, week.zone), first = wallOf(week.days[0]!) + week.axis.cut * MINUTE, day = Math.floor((wall - first) / 86_400_000), at = ((wall - first) / MINUTE - day * 1440) / week.axis.span
  return day < 0 || day >= week.days.length || at > 1 ? undefined : { day, at }
}
