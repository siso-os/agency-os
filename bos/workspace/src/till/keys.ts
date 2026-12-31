// origin: a partner's screen, taken over as code and set on the box. The cashier's keys: F2 is the customer, F9 takes the money. Each presses the
// button that stands on the page, so a key never does what the button would refuse.
import { useEffect } from 'react'

const press = (what: string) => { const button = document.querySelector<HTMLButtonElement>(what); if (button && !button.disabled) button.click(); return !!button }
export function useTillKeys(): void {
  useEffect(() => {
    const hear = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
      if (event.key === '/' && !document.querySelector('[role="dialog"]') && !(event.target instanceof HTMLElement && (event.target.isContentEditable || event.target.closest('input, textarea, select')))) {
        const input = document.querySelector<HTMLInputElement>('.ws-pos-find input')
        if (input) { event.preventDefault(); input.focus(); input.select() }
      }
      if (event.key === 'F2') { event.preventDefault(); press('[data-till-who]') }
      // The payment that is open comes first; without one the basket's button opens it.
      if (event.key === 'F9') { event.preventDefault(); if (!press('.ws-pos-foot button[type="submit"]') && !document.querySelector('[role="dialog"]')) press('[data-till-pay]') }
    }
    document.addEventListener('keydown', hear)
    return () => document.removeEventListener('keydown', hear)
  }, [])
}
