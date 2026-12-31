// origin: siso build. Brings a list's highlighted row into view by scrolling that list only.
// element.scrollIntoView({ block: 'nearest' }) scrolls every scrolling box around the row, the page's own column too: a
// search select opening near the top of a page moved its field under the sticky page head as the first row lit up.

/** Scrolls the nearest scrolling box between `row` and its list (`[role=listbox]`, else `stop`) so the row shows. The
 *  page and any dialog around the list stay where they are; a list that does not scroll scrolls nothing. */
export function scrollInList(row: Element | null | undefined, stop?: Element | null) {
  if (!row || typeof window === 'undefined') return
  const end = stop ?? row.closest('[role="listbox"]')
  for (let box = row.parentElement; box; box = box.parentElement) {
    const overflow = getComputedStyle(box).overflowY
    if ((overflow === 'auto' || overflow === 'scroll') && box.scrollHeight > box.clientHeight) {
      const b = box.getBoundingClientRect()
      const r = row.getBoundingClientRect()
      if (r.top < b.top) box.scrollTop -= b.top - r.top
      else if (r.bottom > b.bottom) box.scrollTop += r.bottom - b.bottom
      return
    }
    if (box === end || !end) return
  }
}
