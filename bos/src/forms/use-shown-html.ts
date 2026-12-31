// origin: siso build. Puts the saved words into an editable box, but never while the person is writing in it.
import { useEffect, type RefObject } from 'react'

export function useShownHtml(box: RefObject<HTMLElement | null>, clean: (html: string) => string, html: string, count: (letters: number) => void) {
  useEffect(() => {
    const at = box.current
    if (!at || document.activeElement === at) return
    const safe = clean(html)
    if (at.innerHTML !== safe) at.innerHTML = safe
    count(at.textContent?.length ?? 0)
  }, [box, clean, html, count])
}
