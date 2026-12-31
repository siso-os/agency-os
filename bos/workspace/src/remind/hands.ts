// origin: siso build. A link is followed first and counted then, and the hand is on the next one to write to.
export const afterwards = (run: () => void) => setTimeout(run, 0)
export const handOn = (list: HTMLElement | null, key: string | undefined) => { if (list && key) setTimeout(() => list.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"] [data-go]`)?.focus(), 60) }
/** Puts something where the pointer stands in a text, and the pointer after it. */
export function putIn(field: HTMLTextAreaElement, token: string, set: (next: string) => void) {
  const from = field.selectionStart, until = field.selectionEnd; if (/[^\s({“"]$/.test(field.value.slice(0, from))) token = ` ${token}`
  set(`${field.value.slice(0, from)}${token}${field.value.slice(until)}`)
  requestAnimationFrame(() => { field.focus(); field.setSelectionRange(from + token.length, from + token.length) })
}
