// origin: siso build. The steps back of arranging the menu, of this one time.
import { useEffect, useRef, useSyncExternalStore } from 'react'
import type { MenuChoice } from '../yours/index.ts'

type Was = MenuChoice | undefined
let past: Was[] = [], put: ((was: Was) => void) | null = null
const ears = new Set<() => void>(), tell = () => { for (const ear of [...ears]) ear() }
const hear = (ear: () => void) => { ears.add(ear); return () => { ears.delete(ear) } }
export const useMenuSteps = () => useSyncExternalStore(hear, () => past.length, () => past.length)
/** The list says how one step is undone; it takes the steps with it when it goes. */
export function handMenu(next: (was: Was) => void) { put = next; return () => { if (put === next) { put = null; past = []; tell() } } }
export const menuStep = (was: Was) => { past = [...past, was].slice(-50); tell() }
export function menuBack(): boolean {
  if (!put || !past.length) return false
  const was = past.at(-1); past = past.slice(0, -1); tell(); put(was)
  return true
}
/** The same from a drawn list: always its newest way of putting back. */
export function useMenuHand(next: (was: Was) => void) {
  const now = useRef(next)
  useEffect(() => { now.current = next })
  useEffect(() => handMenu((was) => { now.current(was) }), [])
}
