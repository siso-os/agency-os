// origin: siso build. Looks after any horizontal strip of tabs or pills on a phone, as the kit does for its own tabs (ui/src/tabs/watch-strip.ts says how). Before the page is painted, so that nothing jumps.
import { useLayoutEffect, useRef, type RefObject } from 'react'
import { watchStrip } from '@siso-blocks/ui'

export function useStrip<T extends HTMLElement>(active?: string): RefObject<T | null> {
  const ref = useRef<T | null>(null)
  useLayoutEffect(() => {
    const host = ref.current, node = host?.classList.contains('ws-head-do') ? host.querySelector<HTMLElement>('.ws-two') : host
    return node ? watchStrip(node) : undefined
  }, [active])
  return ref
}
