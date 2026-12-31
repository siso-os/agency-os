// origin: siso build. Keep the identity of the occurrence, never a stale copy of its data.
import { useEffect, useRef, useState } from 'react'

/** Escape belongs to a nested editor or popup first. */
export const editingInside = (target: Element) => target.closest('input, textarea, select, [contenteditable], [role="menu"], [role="dialog"], [role="combobox"]')

export function useLook(keys: readonly string[], restore: (at: number) => void, reveal?: (at: number) => void, allowed?: (at: number) => boolean) {
  const [selected, select] = useState<string>(), last = useRef(0)
  const at = selected === undefined ? -1 : keys.indexOf(selected)
  const index = at >= 0 && allowed && !allowed(at) ? -1 : at
  const pick = (at: number) => { if (keys[at] !== undefined) select(keys[at]) }
  const close = () => {
    select(undefined)
    const at = index < 0 ? Math.min(last.current, keys.length - 1) : index
    requestAnimationFrame(() => restore(at))
  }
  useEffect(() => {
    if (index >= 0) { last.current = index; reveal?.(index) }
    else if (selected !== undefined) {
      if (document.activeElement === document.body) close()
      else select(undefined) // Keep the cursor in the search box.
    }
  }, [selected, index])
  // An inline editor commits on Enter and blurs. The next Escape still belongs to this preview.
  useEffect(() => {
    if (index < 0) return
    const leave = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing || event.target !== document.body) return
      if (document.querySelector('dialog[open], [role="dialog"], [role="menu"], [role="listbox"], [data-over]')) return
      event.preventDefault()
      close()
    }
    document.addEventListener('keydown', leave)
    return () => document.removeEventListener('keydown', leave)
  }, [index, selected])
  return { index, pick, close }
}

/** One history entry for the entire phone sheet, however many rows it visits. */
export function useLookBack(open: boolean, close: () => void) {
  const latest = useRef(close)
  latest.current = close
  useEffect(() => {
    if (!open) return
    const here = location.href
    history.pushState({ ...history.state, wsLook: true }, '', here)
    const back = () => { if (!history.state?.wsLook) latest.current() }
    window.addEventListener('popstate', back)
    return () => {
      window.removeEventListener('popstate', back)
      if (location.href === here && history.state?.wsLook) history.back()
    }
  }, [open])
}
