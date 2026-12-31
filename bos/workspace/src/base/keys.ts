// origin: siso build. A page that is pressed through with keys.
import { useListen } from '@siso-blocks/bos'

/** One key, one thing, when nobody is typing. */
export function useKeys(keys: Record<string, (event: KeyboardEvent) => void>) {
  useListen('keydown', (event) => {
    const at = event.target as HTMLElement
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || at.closest?.('input, textarea, select, [contenteditable], [role="listbox"], [role="menu"], [role="dialog"]')) return
    const run = keys[event.key]
    if (run) { event.preventDefault(); run(event) }
  })
}
