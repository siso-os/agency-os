// origin: siso build. What `Live` and words that are still being written do, as hooks: for a part that has an element of its own already.
import { useLayoutEffect, useRef, type RefObject } from 'react'
import { change, settle } from './words.ts'

/** One thing that happened changes a figure or a state or two. When more than this change in one stroke, another page or another list was asked for: that
 *  stands there at once. */
const AT_ONCE = 6
let due: (() => (() => void) | undefined)[] | undefined
const soon = (move: () => (() => void) | undefined) => {
  if (!due) { due = []; queueMicrotask(() => { const all = due!; due = undefined; if (all.length <= AT_ONCE) for (const start of all.map((look) => look())) start?.() }) }
  due.push(move)
}
/** Goes on the element that holds `now` and nothing else: it moves when `now` is another than it was, or than `from`, what they saw here last time. */
export function useLive<T extends HTMLElement>(now: string, from?: string, up?: boolean): RefObject<T | null> {
  const el = useRef<T>(null), was = useRef(from ?? now)
  useLayoutEffect(() => { const before = was.current; was.current = now; if (before !== now) soon(() => (el.current ? change(el.current, before, up) : undefined)) }, [now, up])
  return el
}
/** For what is still being written: the newest words settle, as long as `writes`. */
export function useSettle(el: RefObject<HTMLElement | null>, writes: boolean) { useLayoutEffect(() => (writes && el.current ? settle(el.current) : undefined), [writes, el]) }
