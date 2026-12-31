// origin: siso build. Finds the button an answer speaks of, by what stands on it, once its page is drawn.
import { useEffect, useState } from 'react'
import { pressedAt } from '../base/pressed-at.ts'
import type { Shown } from './pointed.ts'

const EVERY = 150, MOST = 5000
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
