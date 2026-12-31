// origin: siso build. A button that cannot be pressed yet leads to what is missing: one press opens the fold it lies in, brings
// it to the middle and puts the cursor in the first field that is still empty. The band round it (./cut.css) says the rest.
// Say why in one line above the button, and mark the place: `<div data-need="who">`.
const FIELD = 'input:not([type="hidden"], :disabled), textarea:not(:disabled), select:not(:disabled), [contenteditable="true"], [role="combobox"]:not([aria-disabled="true"])'
const isEmpty = (one: HTMLElement) => ('value' in one ? !String((one as HTMLInputElement).value).trim() : !one.textContent?.trim())

/** Goes to the first empty field of `[data-need="<name>"]` in `root` (of the whole page without one). False when there is no such place. */
export function toMissing(name: string, root: ParentNode = document): boolean {
  const place = [...root.querySelectorAll<HTMLElement>('[data-need]')].find((one) => one.dataset.need === name)
  if (!place) return false
  for (let at: Element | null = place; at; at = at.parentElement) if (at instanceof HTMLDetailsElement) at.open = true
  if (place instanceof HTMLDetailsElement) place.open = true
  const fields = [...place.querySelectorAll<HTMLElement>(FIELD)], to = place.matches(FIELD) ? place : fields.find(isEmpty) ?? fields[0] ?? place.querySelector<HTMLElement>('button:not(:disabled), a[href]')
  if (!to) return false
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches
  to.focus({ preventScroll: true })
  to.scrollIntoView({ block: 'center', behavior: still ? 'auto' : 'smooth' })
  return true
}
