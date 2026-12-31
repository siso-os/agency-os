// origin: siso build. The list stands still under the hand. What was answered keeps its place, with the way back beside it, until the answer has gone and the hand
// has left the list: so no second press can ever fall on another question. One order for the first of them, the heaps and the bell.
import { useEffect, useLayoutEffect, useRef, useSyncExternalStore, type PointerEvent } from 'react'
import { goingOf, useAnswering } from '../answering.ts'
import type { Box } from '../base/box.ts'
import { useBox } from '../base/box.ts'
import { useNeeds } from '../modules.tsx'
import type { Need, Needs } from '../needs.ts'

/** A hand that has not moved for so long is only resting there; one that left may be on its way to the next part of the same list. */
export const REST_MS = 4_000
const LEFT_MS = 240
let hand = false, clock: ReturnType<typeof setTimeout> | undefined, kept: { box: Box; ones: readonly Need[] } | undefined
const ears = new Set<() => void>(), say = (now: boolean) => { clearTimeout(clock); if (now) clock = setTimeout(() => say(false), REST_MS); if (hand === now) return; hand = now; for (const one of [...ears]) one() }
const hear = (run: () => void) => { ears.add(run); return () => { ears.delete(run); if (!ears.size) { say(false); kept = undefined } } }
/** For the list itself: a mouse in it is a hand at work; a finger is one only while it presses. */
export const HAND = { onPointerMove: (event: PointerEvent) => { if (event.pointerType === 'mouse') say(true) }, onPointerLeave: () => { if (!hand) return; clearTimeout(clock); clock = setTimeout(() => say(false), LEFT_MS) } }

/** Those that are there now, in the places of those that were, as long as somebody is at work on them. Pure. */
export const standing = (had: readonly Need[], now: readonly Need[]): Need[] => { const live = new Map(now.map((one) => [one.id, one])); return had.map((one) => live.get(one.id) ?? one) }
export interface Still extends Needs { /** All that stands in the list; `yours` stays what still waits. */ stands: readonly Need[]; /** It is answered or gone, and only its place is left. */ over: (id: string) => boolean; /** Somebody is at work on it: what stands there keeps its order. */ held: boolean }
export function useStill(from?: Needs): Still {
  const box = useBox(), all = useNeeds(), needs = from ?? all; useAnswering(); useSyncExternalStore(hear, () => hand, () => false)
  // What was answered keeps its place also while other parts still come, or did not: only a hand that rests waits for the whole list.
  const had = kept?.box === box ? kept.ones : [], going = goingOf(box), any = needs.yours.length + going.size > 0
  const held = any && had.length > 0 && ((hand && needs.is === 'here') || had.some((one) => { const say = going.get(one.id); return !!say && !one[say]?.now })), stands = held ? standing(had, needs.yours) : needs.yours, live = new Set(needs.yours.map((one) => one.id))
  kept = { box, ones: stands }
  return { ...needs, stands, held, over: (id) => !live.has(id) && !going.has(id) }
}
/** Closes up under a hand that rests there: `moved` is told, so that a press in that moment counts for nothing; and keys that stood on a row that is gone go on to the next. */
export function useMoved<Of extends HTMLElement = HTMLElement>(ids: string, moved: () => void) {
  const list = useRef<Of>(null), at = useRef(-1), was = useRef(ids)
  const rows = () => [...(list.current?.querySelectorAll<HTMLElement>('[data-row]') ?? [])].filter((one) => !one.closest('[data-gone]'))
  useEffect(() => { const it = list.current; if (!it) return; const on = () => { at.current = rows().findIndex((one) => one.contains(document.activeElement)) }, off = (event: FocusEvent) => { if (event.relatedTarget) at.current = -1 }; it.addEventListener('focusin', on); it.addEventListener('focusout', off); return () => { it.removeEventListener('focusin', on); it.removeEventListener('focusout', off) } })
  useLayoutEffect(() => { if (was.current === ids) return; was.current = ids; moved(); if (at.current < 0 || document.activeElement !== document.body) return; const all = rows(), next = all[Math.min(at.current, all.length - 1)]; (next?.querySelector<HTMLElement>('a, button') ?? list.current)?.focus({ preventScroll: true }) }, [ids, moved])
  return list
}
