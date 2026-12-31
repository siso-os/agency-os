// origin: siso build. The studio while it stands open: the page gives it room, and the keys work from anywhere.
import { useEffect, useRef } from 'react'
import { closeDress } from './open.ts'

/** Goes on the name of the panel: there the keys begin, and when it closes they go back to where they were. `back`: one step back, if there is one. */
export function useStanding(back: () => boolean) {
  const top = useRef<HTMLHeadingElement>(null), step = useRef(back); step.current = back
  useEffect(() => {
    const root = document.documentElement, from = document.activeElement as HTMLElement | null
    root.dataset.dressOpen = ''; top.current?.focus({ preventScroll: true })
    const keys = (event: KeyboardEvent) => { if (event.key === 'Escape' && !event.defaultPrevented) closeDress() }
    // Heard before the app hears it: a step that goes back here is not also one of the app.
    const undo = (event: KeyboardEvent) => {
      if (event.key?.toLowerCase() !== 'z' || !(event.metaKey || event.ctrlKey) || event.shiftKey || (event.target as Element).closest?.('input, textarea, [contenteditable]') || !step.current()) return
      event.preventDefault(); event.stopImmediatePropagation()
    }
    addEventListener('keydown', keys); addEventListener('keydown', undo, true)
    return () => { removeEventListener('keydown', keys); removeEventListener('keydown', undo, true); delete root.dataset.dressOpen; if (from?.isConnected) from.focus({ preventScroll: true }) }
  }, [])
  return top
}
