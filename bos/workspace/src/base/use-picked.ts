import { useEffect, useLayoutEffect, useRef, useState } from 'react'

/** Find the navigation row in this frame, and release keyboard ownership with the selection. */
export function usePickedBar(clear: () => void) {
  const anchor = useRef<HTMLSpanElement>(null), actions = useRef<HTMLDivElement>(null), [target, setTarget] = useState<HTMLElement | null>(null)
  useLayoutEffect(() => {
    const frame = anchor.current?.closest('.bos-notch, .ws-side-in')
    setTarget(frame?.querySelector<HTMLElement>(':scope > .bos-thumb, :scope > .kit-tabbar') ?? null)
  }, [])
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.defaultPrevented || document.querySelector('dialog[open], .ws-pop, [data-slot="dialog-content"]')) return
      if (event.altKey && event.key.toLowerCase() === 'p') { event.preventDefault(); actions.current?.querySelector('button')?.focus() }
      if (event.key === 'Escape' && !(event.target instanceof HTMLInputElement && event.target.type !== 'checkbox')) { event.preventDefault(); clear() }
    }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [clear])
  return { anchor, actions, target }
}
