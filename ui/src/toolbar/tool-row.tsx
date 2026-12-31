// uihub: react-aria:toolbar (Apache-2.0, https://react-aria.adobe.com/Toolbar: how the keys move; a siso build)
// A row of buttons that is one stop for Tab: the arrows walk along it, Home and End jump to its ends, and Tab goes on to what
// follows instead of through every button. A field in the row keeps its own arrows and stays a stop of its own.
// No tabindex is kept on the buttons, so one that arrives or is switched off later can always be reached.
import type { ComponentProps, KeyboardEvent } from 'react'

const PRESS = 'button, a[href], [role="button"]', TYPES = 'textarea, select, [contenteditable="true"], input:not([type="checkbox"], [type="radio"], [type="button"])'
const pressable = (row: HTMLElement) => [...row.querySelectorAll<HTMLElement>(PRESS)].filter((one) => one.tabIndex >= 0 && !one.matches(':disabled') && one.getClientRects().length > 0)

export function rowKeys(event: KeyboardEvent<HTMLElement>) {
  const row = event.currentTarget, at = event.target as HTMLElement
  // What a button opens sits elsewhere on the page, though React tells its row about its keys.
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || !row.contains(at) || at.matches(TYPES)) return
  const all = pressable(row), now = all.indexOf(at)
  if (now < 0) return
  if (event.key === 'Tab') {
    // The browser looks for the next stop right after this: the others step aside for that moment only.
    const aside = all.filter((one) => one !== at).map((one) => [one, one.getAttribute('tabindex')] as const)
    for (const [one] of aside) one.tabIndex = -1
    setTimeout(() => { for (const [one, was] of aside) if (was === null) one.removeAttribute('tabindex'); else one.setAttribute('tabindex', was) })
    return
  }
  const next = event.key === 'ArrowRight' ? (now + 1) % all.length : event.key === 'ArrowLeft' ? (now - 1 + all.length) % all.length : event.key === 'Home' ? 0 : event.key === 'End' ? all.length - 1 : -1
  if (next < 0) return
  event.preventDefault()
  all[next]!.focus()
}

/** `label`: what the buttons work on, for a screen reader. */
export function ToolRow({ label, onKeyDown, ...rest }: { label: string } & Omit<ComponentProps<'div'>, 'aria-label' | 'role'>) {
  return <div role="toolbar" aria-label={label} onKeyDown={(event) => { onKeyDown?.(event); rowKeys(event) }} {...rest} />
}
