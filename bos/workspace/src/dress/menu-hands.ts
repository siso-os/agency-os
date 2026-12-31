// origin: siso build. Hands on the rows of the menu: one goes with the finger, the others make room and glide there, and only what comes of it
// is kept. The rows are measured where they lie, not where they are seen while they glide, so a hand that stands still moves nothing.
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as Press, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import { calm } from '../home-board/index.ts'
import { moveLine, stops, unitOf, type Line } from './menu-lines.ts'

/** `BACK`: so far a hand goes back over the edge of a place before the row does too. One that shakes there lands where it was seen to lie. */
const OUT = 'cubic-bezier(.2, .8, .2, 1)', EDGE = 56, BACK = 6
interface Grip { id: string; pointer: number; /** From the hand to the top of the row. */ dy: number; from: number; y: number; on: boolean; /** As it lay when it was lifted. */ base: Line[]; at: number; /** Which way it went last. */ way: -1 | 0 | 1; draft: Line[] }
const rowsOf = (list: HTMLElement) => new Map([...list.querySelectorAll<HTMLElement>(':scope > [data-line]')].map((one) => [one.dataset.line!, one]))

/** Makes a change, and lets every row glide from where it was seen to where it lies now. */
export function glideRows(list: HTMLElement | null, change: () => void, held: ReadonlySet<string> = new Set()): void {
  if (!list || calm()) { change(); return }
  const was = new Map([...rowsOf(list)].map(([id, one]) => [id, one.getBoundingClientRect().top]))
  change()
  for (const [id, one] of rowsOf(list)) {
    for (const move of one.getAnimations()) if (move.id === 'ws-mn') move.cancel()
    if (held.has(id)) continue
    const from = was.get(id), by = from === undefined ? 0 : from - one.getBoundingClientRect().top
    if (from === undefined) one.animate({ opacity: [0, 1] }, { id: 'ws-mn', duration: 160, easing: OUT })
    else if (Math.abs(by) > 1) one.animate({ translate: [`0 ${by}px`, '0 0'] }, { id: 'ws-mn', duration: 220, easing: OUT })
  }
}

export function useMenuHands(list: RefObject<HTMLElement | null>, lines: Line[], keep: (next: Line[], id: string) => void) {
  const [draft, setDraft] = useState<Line[] | null>(null), [held, setHeld] = useState<string | null>(null), grip = useRef<Grip | null>(null)
  const now = useRef({ lines, keep }); now.current = { lines, keep }
  const act = useRef<{ press: (event: Press, id: string) => void; stop: () => void } | null>(null)
  if (!act.current) {
    let frame = 0
    const unit = (at: Grip) => unitOf(at.base, at.id).map((one) => one.id)
    /** Lays the row under the hand, wherever its place in the list is by now. Gives where its top is. */
    const follow = (at: Grip, on: HTMLElement) => {
      const rows = rowsOf(on), mine = unit(at).flatMap((id) => rows.get(id) ?? []), first = mine[0]; if (!first) return { top: 0, high: 0 }
      const high = mine.reduce((sum, one) => sum + one.offsetHeight, 0), top = Math.max(0, Math.min(at.y - on.getBoundingClientRect().top - at.dy, on.offsetHeight - high))
      for (const one of mine) one.style.translate = `0 ${top - first.offsetTop}px`
      return { top, high }
    }
    const place = () => {
      const at = grip.current, on = list.current; if (!at?.on || !on) return
      const { top, high } = follow(at, on), rows = rowsOf(on), mine = new Set(unit(at)), others = at.draft.filter((one) => !mine.has(one.id)), may = stops(at.base, at.id)
      const middle = (a: number, z: number) => { const first = rows.get(others[a]!.id), last = rows.get(others[z - 1]!.id); return first && last ? (first.offsetTop + last.offsetTop + last.offsetHeight) / 2 : NaN }
      const down = top + high - (at.way < 0 ? BACK : 0), up = top + (at.way > 0 ? BACK : 0)
      let to = at.at
      for (let next = may.find((n) => n > to); next !== undefined && down > middle(to, next); next = may.find((n) => n > to)) to = next
      if (to === at.at) for (let next = may.findLast((n) => n < to); next !== undefined && up < middle(next, to); next = may.findLast((n) => n < to)) to = next
      if (to === at.at) return
      at.way = to > at.at ? 1 : -1; at.at = to; at.draft = moveLine(at.base, at.id, to)
      glideRows(on, () => { flushSync(() => { setDraft(at.draft) }) }, mine); follow(at, on)
    }
    /** At the edge of what is seen the list goes on under the hand. */
    const roll = () => {
      const at = grip.current, view = list.current?.closest<HTMLElement>('.ws-dp-in'); if (!at?.on || !view) return
      const box = view.getBoundingClientRect(), up = box.top + EDGE - at.y, down = at.y - box.bottom + EDGE, by = up > 0 ? -Math.min(up, EDGE) / 5 : down > 0 ? Math.min(down, EDGE) / 5 : 0
      if (by) { const was = view.scrollTop; view.scrollTop += by; if (view.scrollTop !== was) place() }
      frame = requestAnimationFrame(roll)
    }
    const stop = (kept = false) => {
      const at = grip.current; grip.current = null; cancelAnimationFrame(frame)
      removeEventListener('pointermove', moved); removeEventListener('pointerup', done); removeEventListener('pointercancel', done); removeEventListener('keydown', out, true)
      if (!at?.on) return
      delete document.documentElement.dataset.menuHeld
      const on = list.current
      glideRows(on, () => {
        if (on) for (const one of rowsOf(on).values()) one.style.translate = ''
        flushSync(() => { setDraft(null); setHeld(null); if (kept && at.at !== stands(at.base, at.id)) now.current.keep(at.draft, at.id) })
      })
    }
    const moved = (event: PointerEvent) => {
      const at = grip.current; if (!at || event.pointerId !== at.pointer) return
      at.y = event.clientY
      if (!at.on) {
        // Less than four pixels is a press with an unsteady hand.
        if (Math.abs(at.y - at.from) < 4) return
        at.on = true; document.documentElement.dataset.menuHeld = ''; flushSync(() => { setHeld(at.id); setDraft(at.draft) }); frame = requestAnimationFrame(roll)
      }
      place()
    }
    const done = (event: PointerEvent) => { if (event.pointerId === grip.current?.pointer) stop(event.type === 'pointerup') }
    const out = (event: KeyboardEvent) => { if (event.key === 'Escape' && grip.current?.on) { event.preventDefault(); event.stopPropagation(); stop() } }
    act.current = {
      stop,
      press(event, id) {
        const row = (event.currentTarget as HTMLElement).closest('[data-line]'); if (event.button || grip.current || !row) return
        const base = now.current.lines
        grip.current = { id, pointer: event.pointerId, dy: event.clientY - row.getBoundingClientRect().top, from: event.clientY, y: event.clientY, on: false, base, at: stands(base, id), way: 0, draft: base }
        addEventListener('pointermove', moved); addEventListener('pointerup', done); addEventListener('pointercancel', done); addEventListener('keydown', out, true)
      },
    }
  }
  useEffect(() => () => { act.current?.stop() }, [])
  return { lines: draft ?? lines, held: held ? new Set(unitOf(draft ?? lines, held).map((one) => one.id)) : undefined, press: act.current.press }
}
/** Its place among the others: how many of them come before it. */
const stands = (lines: Line[], id: string) => lines.findIndex((one) => one.id === id)
/** On a phone the panel stands on the bar it arranges, however high that is. */
export function useAboveBar(list: RefObject<HTMLElement | null>, phone: boolean): void {
  useLayoutEffect(() => {
    const bar = phone ? document.querySelector<HTMLElement>('.bos-thumb, .ws-side-in > .kit-tabbar') : null
    list.current?.closest<HTMLElement>('.ws-dp')?.style.setProperty('--ws-thumb', `${bar?.offsetHeight ?? 0}px`)
  }, [list, phone])
}
