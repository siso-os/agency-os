// origin: siso build. Finds the button an answer speaks of, by what stands on it, once its page is drawn.
import { useEffect, useState } from 'react'
import { fold } from '../base/fold.ts'
import type { Shown } from './pointed.ts'

const PRESSED = 'button, a[href], [role="tab"], [role="button"], input, summary', EVERY = 150, MOST = 5000
const wordsOf = (one: HTMLElement) => [one.getAttribute('aria-label'), one.textContent, one.getAttribute('placeholder'), one.title].map((each) => fold(each ?? '').trim())
const inSight = (one: HTMLElement) => { const at = one.getBoundingClientRect(); return at.width > 0 && at.height > 0 && at.right > 0 && at.left < innerWidth && one.checkVisibility({ opacityProperty: true, visibilityProperty: true }) }
/** What stands on it word for word, and else what begins with it: "Search…", "Agree to 8". What the page says of itself is not looked at: only what is pressed. */
export function pressedAt(root: ParentNode, press: readonly string[]): HTMLElement | undefined {
  const said = press.map((one) => fold(one).trim()).filter(Boolean), all = [...root.querySelectorAll<HTMLElement>(PRESSED)].filter(inSight)
  return all.find((one) => wordsOf(one).some((each) => said.includes(each))) ?? all.find((one) => wordsOf(one).some((each) => said.some((word) => each.startsWith(word) && each.length < word.length + 12)))
}
/** The mark it now carries. Nothing yet, or nothing at all on a page without it. */
export function usePoint(shown: Shown | undefined, onNothing: () => void): string | undefined {
  const [found, setFound] = useState<string>()
  useEffect(() => {
    if (!shown) return
    let one: HTMLElement | undefined; const begun = Date.now(), press = shown.shows?.press ?? [], look = () => { one = press.length ? pressedAt(document, press) : undefined; if (one) { one.dataset.shown = shown.id; one.scrollIntoView({ block: 'nearest' }); setFound(`[data-shown="${CSS.escape(shown.id)}"]`) } else if (!press.length || Date.now() - begun > MOST) onNothing(); else wait = setTimeout(look, EVERY) }
    // A moment first: the page before is still there until the new one is drawn.
    let wait = setTimeout(look, EVERY * 3)
    return () => { clearTimeout(wait); if (one) delete one.dataset.shown; setFound(undefined) }
  }, [shown, onNothing])
  return found
}
