// Looks after a horizontal strip (./watch-strip.ts says how). Before the page is painted, so that nothing jumps.
import { useLayoutEffect, useRef, type RefObject } from 'react'
import { watchStrip } from './watch-strip.ts'

export function useStrip<T extends HTMLElement>(active?: string): RefObject<T | null> {
  const ref = useRef<T | null>(null)
  useLayoutEffect(() => (ref.current ? watchStrip(ref.current) : undefined), [active])
  return ref
}
