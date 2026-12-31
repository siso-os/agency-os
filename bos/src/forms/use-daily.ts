// origin: siso build. Touch holds, outside dismissal and focus for the daily controls.
import { useEffect, useRef, useState } from 'react'

export function useDisclosure(disabled: boolean) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const cancelHold = () => { clearTimeout(timer.current); timer.current = undefined }
  useEffect(() => cancelHold, [disabled])
  const hold = (show: () => void) => {
    cancelHold()
    timer.current = setTimeout(show, 450)
  }
  const row = useRef<HTMLDivElement>(null), [open, setOpen] = useState(false)
  useEffect(() => {
    if (!open) return
    const away = (e: Event) => { if (!row.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', away, true)
    document.addEventListener('focusin', away)
    return () => {
      document.removeEventListener('pointerdown', away, true)
      document.removeEventListener('focusin', away)
    }
  }, [open])
  return { row, open, setOpen, hold, cancelHold }
}

export function usePane(open: boolean) {
  const pane = useRef<HTMLElement>(null)
  useEffect(() => { if (open) pane.current?.focus({ preventScroll: true }) }, [open])
  return pane
}
