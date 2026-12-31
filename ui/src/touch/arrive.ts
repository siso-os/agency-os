// origin: siso build. A page that is opened for the first time closes up: its title and its rows stand a little low and settle one after the other, twenty milliseconds
// apart, at most eight and only those in sight. Every word is there to read from the first moment, so nobody waits for it: they only move, by a few
// pixels. A page that was open before, or is gone back to, stands there.
import { EASE, MOST, MOVE, still } from '../motion/time.ts'

const ROWS = 8, APART = 20, LOW = 10, TITLE = 6
/** These see to their own rows, or are no list to read: bars, menus, what is typed into. */
const NOT = 'nav, menu, form, header, footer, [role=tablist], [role=toolbar], [role=menu], [role=listbox], [role=tree], [contenteditable=true], [data-own-room], [data-folds], [data-still]'

/** The rows that are in sight, of the largest list on the page. */
export function rowsOf(page: HTMLElement, high = innerHeight): HTMLElement[] {
  let best: HTMLElement[] = [], most = 0
  for (const list of page.querySelectorAll<HTMLElement>('tbody, ul, ol, [role=list], [role=rowgroup]')) {
    if (list.childElementCount < 3 || list.closest(NOT)) continue
    const rows: HTMLElement[] = []; let size = 0
    for (const row of list.children) {
      const box = row.getBoundingClientRect(); if (box.height < 1) continue
      if (box.top >= high || rows.length === ROWS) break
      if (box.bottom <= 0) continue
      rows.push(row as HTMLElement); size += box.width * box.height
    }
    // A list that lies side by side is a row of pictures or of buttons, and no list to read down.
    if (rows.length > 2 && size > most && rows[1]!.getBoundingClientRect().top > rows[0]!.getBoundingClientRect().top) { best = rows; most = size }
  }
  return best
}
/** The title and the rows of this page settle. All of them stand within a quarter of a second. The title says where one is, so it never hides. */
export function closeUp(page: HTMLElement) {
  if (typeof page.animate !== 'function' || still()) return
  const rows = rowsOf(page), long = Math.min(MOVE.room, MOST - APART * (rows.length - 1))
  const title = page.querySelector<HTMLElement>('h1')
  if (title?.getClientRects().length) title.animate({ translate: [`0 ${TITLE}px`, '0 0'] }, { duration: MOVE.room, easing: EASE.out })
  rows.forEach((row, n) => row.animate({ translate: [`0 ${LOW}px`, '0 0'] }, { duration: long, delay: n * APART, easing: EASE.out, fill: 'backwards' }))
}
