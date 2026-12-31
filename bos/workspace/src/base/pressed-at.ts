// origin: siso build. Finds on the page what a sentence names in quotes: the button first, else the words themselves where they stand.
import { fold } from './fold.ts'

export const PRESSED = 'button, a[href], [role="tab"], [role="button"], input, summary'
const wordsOf = (one: HTMLElement) => [one.getAttribute('aria-label'), one.textContent, one.getAttribute('placeholder'), one.title].map((each) => fold(each ?? '').trim())
/** A row's own actions stand behind its edge until it is moved aside, and say so with aria-hidden. */
const inSight = (one: HTMLElement) => { const at = one.getBoundingClientRect(); return !one.closest('[aria-hidden="true"]') && at.width > 0 && at.height > 0 && at.right > 0 && at.left < innerWidth && one.checkVisibility({ opacityProperty: true, visibilityProperty: true }) }
/** What stands on it word for word, and else what begins with it: "Search…", "Agree to 8". What the page says of itself is not looked at: only what is pressed. */
export function pressedAt(root: ParentNode, press: readonly string[]): HTMLElement | undefined {
  const said = press.map((one) => fold(one).trim()).filter(Boolean), all = [...root.querySelectorAll<HTMLElement>(PRESSED)].filter(inSight)
  return all.find((one) => wordsOf(one).some((each) => said.includes(each))) ?? all.find((one) => wordsOf(one).some((each) => said.some((word) => each.startsWith(word) && each.length < word.length + 12)))
}
/** The same, and when nothing is pressed under that name: where the page writes it, over a list before anywhere else. */
export function namedAt(root: HTMLElement, names: readonly string[]): HTMLElement | undefined {
  const pressed = pressedAt(root, names); if (pressed || !names.length) return pressed
  const said = new Set(names.map((one) => fold(one).trim())), words = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), found: HTMLElement[] = []
  while (words.nextNode()) { const at = words.currentNode.parentElement; if (at && said.has(fold(words.currentNode.nodeValue ?? '').trim()) && !at.closest('.sr-only, option') && inSight(at)) found.push(at) }
  const head = found.map((one) => one.closest<HTMLElement>('h1, h2, h3, h4, legend, th, [role="heading"]')).find(Boolean)
  return head ?? found[0]
}
