// origin: siso build. Keyboard shortcuts for the Outreach queue: J/K move, R reply, S later, C call, Enter open.
import { useEffect } from 'react'

export interface ReachKeyActions {
  onNext: () => void
  onPrev: () => void
  onReply: () => void
  onSnooze: () => void
  onCall: () => void
  onOpen: () => void
  onHelp?: () => void
}

export function useReachKeys(active: boolean, actions: ReachKeyActions) {
  useEffect(() => {
    if (!active) return
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return
      const target = event.target as HTMLElement | null
      if (target && (target.matches('input, textarea, select, [contenteditable="true"]') || target.closest('[role="dialog"], [role="menu"], [role="listbox"]'))) return
      const k = event.key.toLowerCase()
      if (k === 'j') { event.preventDefault(); actions.onNext() }
      else if (k === 'k') { event.preventDefault(); actions.onPrev() }
      else if (k === 'r') { event.preventDefault(); actions.onReply() }
      else if (k === 's') { event.preventDefault(); actions.onSnooze() }
      else if (k === 'c') { event.preventDefault(); actions.onCall() }
      else if (k === 'enter') { event.preventDefault(); actions.onOpen() }
      else if (event.key === '?' && actions.onHelp) { event.preventDefault(); actions.onHelp() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [active, actions])
}
