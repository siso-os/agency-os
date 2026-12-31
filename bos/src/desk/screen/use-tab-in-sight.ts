// origin: siso build. Keeps the open tab of a row in sight (./tabs.tsx says why).
import { useEffect } from 'react'

/** Where the row has to be scrolled to for the tab to stand in its middle; null when the whole tab is in sight already. */
export function rowScroll(row: { scrollLeft: number; clientWidth: number }, tab: { offsetLeft: number; offsetWidth: number }): number | null {
  // 24 px is the faded edge (./scroll-rows.css): a tab under it reads as cut.
  const from = tab.offsetLeft - 24, to = tab.offsetLeft + tab.offsetWidth + 24
  if (from >= row.scrollLeft && to <= row.scrollLeft + row.clientWidth) return null
  return Math.max(0, tab.offsetLeft - (row.clientWidth - tab.offsetWidth) / 2)
}

/** `id` names the row; it looks again when another tab opens or the number of tabs changes. */
export function useTabInSight(id: string, open: string | undefined, count: number): void {
  useEffect(() => {
    let live = true
    const show = () => {
      const row = live ? document.querySelector<HTMLElement>(`[data-tabs-row="${id}"]`) : null
      const tab = row?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')
      const at = row && tab ? rowScroll(row, tab) : null
      if (row && at !== null) row.scrollLeft = at
    }
    show()
    void document.fonts?.ready.then(show) // the page's own letters are wider than the ones drawn first
    window.addEventListener('resize', show) // a phone turned on its side
    return () => { live = false; window.removeEventListener('resize', show) }
  }, [id, open, count])
}
