// origin: siso build. Up and down the list of partners with J and K, and Enter opens the one it stands on.
import { useEffect } from 'react'

export function useDeskKeys(ids: readonly string[], at: string | undefined, onAt: (id: string) => void, onOpen: (id: string) => void, active: boolean) {
  useEffect(() => {
    if (!active) return
    const pressed = (event: KeyboardEvent) => {
      const on = event.target as HTMLElement | null
      if (event.metaKey || event.ctrlKey || event.altKey || !ids.length || on?.matches?.('input, textarea, select, [contenteditable="true"]')) return
      const key = event.key.toLowerCase(), n = at ? ids.indexOf(at) : -1
      if (key === 'j' || key === 'k') { event.preventDefault(); onAt(ids[Math.max(0, Math.min(ids.length - 1, key === 'j' ? n + 1 : n - 1))]!) }
      else if (event.key === 'Enter' && at && (on === document.body || !on?.matches?.('a, button, summary, [role="button"]'))) { event.preventDefault(); onOpen(at) }
    }
    window.addEventListener('keydown', pressed)
    return () => window.removeEventListener('keydown', pressed)
  }, [active, ids, at, onAt, onOpen])
}
