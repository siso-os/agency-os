// origin: siso build. A timeline opens with today in view, a little left of the middle: what is next matters more than what was.
import { useEffect, type RefObject } from 'react'

export function useToday(pane: RefObject<HTMLElement | null>, room: number) {
  useEffect(() => {
    const box = pane.current, now = box?.querySelector<HTMLElement>('[data-now]')
    if (box && now) box.scrollLeft = now.offsetLeft - box.clientWidth * .42
  }, [pane, room])
}

/** Back to typing at a place, once the words put in by a press are on the page. */
export const caretTo = (area: HTMLTextAreaElement | null, at: number, until = at) => { requestAnimationFrame(() => { area?.focus(); area?.setSelectionRange(at, until) }) }
