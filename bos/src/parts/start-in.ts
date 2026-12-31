// origin: kit build. Where the cursor stands when a drawer or a sheet opens. The browser gives it to the first thing that
// can take it, the "×": so Enter shut what a key had just opened, and typing went nowhere. In this order now: the field
// the screen names (data-autofocus), the first field to fill in, the one main button, the title. On a touch screen the
// title, unless a field is named: a keyboard that jumps up covers what was opened. A list that drops open on focus is left
// alone too, it would cover the form.
const FIELD = 'input:not([type="hidden"], [type="checkbox"], [type="radio"], [type="file"], [type="date"], [role="combobox"], :disabled, [readonly], [tabindex="-1"]), textarea:not(:disabled, [readonly]), select:not(:disabled)'
const MAIN = '[data-slot="button"].bg-primary:not(:disabled), button.bg-primary:not(:disabled)'

export function startIn(dialog: HTMLElement, title?: HTMLElement | null) {
  const now = document.activeElement
  const named = dialog.querySelector<HTMLElement>('[data-autofocus]')
  // A part inside already took it (its own autoFocus): leave it there.
  if (!named && now && now !== dialog && dialog.contains(now) && now.matches('input, textarea, select')) return
  const touch = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches
  const main = dialog.querySelectorAll<HTMLElement>(MAIN)
  const first = dialog.querySelector<HTMLElement>('input:not([type="hidden"]), textarea, select')
  const field = first?.matches(FIELD) ? first : null // the first one asks for something else first (a pick, a tick)? then no field
  const to = named ?? (touch ? null : field ?? (!first && main.length === 1 ? main[0] ?? null : null))
  if (to) { to.focus(); return }
  if (title) { if (!title.hasAttribute('tabindex')) title.tabIndex = -1; title.style.outline = '0'; title.focus() }
}

/** An Enter still held from what opened the panel must not press the button the cursor has just landed on. */
export function heldEnter(e: { key: string; repeat?: boolean; preventDefault: () => void }) {
  if (e.key === 'Enter' && e.repeat) e.preventDefault()
}

/** For a part that asks for the cursor again on the next frame, once the drawer it opened in has moved it to its "×".
 *  Not when the person is already in another field by then: what they type would land in the wrong one (: a
 *  new customer's name went into the phone field). Returns the way to stop it. */
export function cursorNextFrame(field: () => HTMLElement | null | undefined) {
  const f = window.requestAnimationFrame(() => {
    const to = field(), now = document.activeElement
    if (to && now !== to && !now?.matches('input, textarea, select')) to.focus()
  })
  return () => window.cancelAnimationFrame(f)
}
