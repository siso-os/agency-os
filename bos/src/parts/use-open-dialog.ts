// origin: kit build. The browser's own <dialog>, opened and shut by a prop, with time for it to leave the screen.
import { useEffect, useRef, type RefObject } from 'react'

const LEAVE_MS = 160
/** `here` is whether the dialog is in the page at all; `gone` takes it out once it has left. */
export function useOpenDialog(ref: RefObject<HTMLDialogElement | null>, open: boolean, here: boolean, opened: () => void, gone: () => void, returnFocusTo?: RefObject<HTMLElement | null>) {
  const now = useRef({ opened, gone })
  now.current = { opened, gone }
  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open) {
      delete dialog.dataset.leaving
      dialog.style.removeProperty('--ds-pull')
      if (!dialog.open) { dialog.showModal(); now.current.opened() }
      return
    }
    if (!dialog.open) { now.current.gone(); return }
    dialog.dataset.leaving = ''
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const timer = window.setTimeout(() => {
      dialog.close()
      now.current.gone()
      if (!document.activeElement || document.activeElement === document.body) returnFocusTo?.current?.focus()
    }, still ? 0 : LEAVE_MS)
    return () => window.clearTimeout(timer)
  }, [ref, open, here, returnFocusTo])
}
