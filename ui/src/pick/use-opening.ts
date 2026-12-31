// origin: siso build. What happens once as a list opens: the chosen row stands in the middle, and the keys go to the search, else to the rows.
import { useEffect, useLayoutEffect, type RefObject } from 'react'
import { centreRow } from './centre.ts'
import { byFinger } from './phone.ts'

/** The focus, without the page moving under it. */
export const quiet = (to: HTMLElement | null) => { if (to && document.activeElement !== to) to.focus({ preventScroll: true }) }

/** `still`: the list stands in a page and nobody opened it, so the focus stays where it is. A finger gets no keyboard it did not ask for. */
export function useOpening(list: RefObject<HTMLElement | null>, field: RefObject<HTMLElement | null>, searches: boolean, still?: boolean) {
  useLayoutEffect(() => centreRow(list.current), [list])
  useEffect(() => { if (still) return; if (!searches) quiet(list.current); else if (!byFinger()) quiet(field.current) }, [list, field, searches, still])
}
