// Keeps a horizontal strip readable on narrow screens: marks which ends still have room to scroll, keeps the chosen item in sight, and lets a row of a few tabs that is
// too long for a phone fit another way. CSS draws those ways (bos/src/desk/screen/scroll-rows.css) but cannot know that a row did not fit, so they are tried here.

/** The free room beside a name when nothing is short, and how much of the tab before stands at the edge once the row has moved. */
const SIDE = 12, BEFORE = 28
/** From a name's own room down to 6 px and then wider, up to 28: the first that makes the edge cut a name and not fall between two. */
const SIDES = [...Array.from({ length: 13 }, (_, n) => SIDE - n / 2), ...Array.from({ length: 32 }, (_, n) => SIDE + (n + 1) / 2)]
/** Less room still, only when none of those shows a good part of the next name. */
const TIGHT = [5.5, 5], GOOD = 24
/** The letters of a tab, and what stands behind them: its number with the space before it. */
interface Name { letters: number; tail: number }

/** Where the edge falls: in which tab, and how well it says that more follows (24 or more is good). It has to go through the letters: a name that ends just before the edge looks like the last one, whatever is hidden after it. */
function cut(names: Name[], lefts: number[], side: number, edge: number) {
  const at = names.findIndex((one, n) => lefts[n]! < edge && edge < lefts[n]! + one.letters + one.tail + 2 * side)
  if (at < 0) return { at, says: 0 }
  const shows = edge - lefts[at]!, hidden = side + names[at]!.letters - shows
  return { at, says: Math.max(0, Math.min(shows, shows - side + 12, hidden + 12, 40)) }
}

/** For a row that has to scroll: the room beside its names, and for each tab how much of the row before it shows when it stands first. */
export function resting(names: Name[], gap: number, room: number): { side: number; before: number[]; says: number } {
  let best = { side: SIDE, before: names.map(() => BEFORE), says: -1 }
  for (const side of [...SIDES, ...TIGHT]) {
    if (side < 6 && best.says >= GOOD) break
    const wide = names.map((one) => one.letters + one.tail + 2 * side), lefts = wide.map((_, n) => wide.slice(0, n).reduce((sum, one) => sum + one + gap, 0)), end = lefts.at(-1)! + wide.at(-1)! - room
    if (end <= 0) continue
    const before = names.map(() => BEFORE); let says = cut(names, lefts, side, room).says
    for (let n = 1; n < names.length && lefts[n]! - BEFORE < end - 1; n++) {
      let top = 0
      for (let piece = BEFORE; piece <= Math.min(80, wide[n - 1]! - 8, lefts[n]!); piece += 4) {
        const at = lefts[n]! - piece, edge = cut(names, lefts, side, at + room), good = at >= end - 1 ? 40 : edge.at > n ? edge.says : 0
        if (good > top) { top = good; before[n] = piece }
      }
      says = Math.min(says, top)
    }
    if (says > best.says) best = { side, before, says }
    if (says >= 26) break
  }
  return best
}

const tabsOf = (row: HTMLElement) => [...row.children].filter((one): one is HTMLElement => one.matches('a, [role="tab"]'))
const countOf = (tab: HTMLElement) => tab.querySelector<HTMLElement>('.kit-tabs-count')

/** Tries the ways a row can stand, in order, and leaves the first that fits on it as `data-fit`: none (as it is), 2 (less room beside the names), 3 (the numbers under the names),
    4 (the longest name on two lines, `data-breaks`, and the next longest only if that is not enough), 5 (it scrolls). It always begins at the first and asks only for the row's width and
    what is in it, so it cannot swing between two. No way may make the row taller: that is what keeps it to two lines. Says whether something changed. Only a row whose CSS says `--strip-fit: 1` is asked. */
function fit(row: HTMLElement): boolean {
  const tabs = tabsOf(row), is = () => [row.dataset.fit, row.style.getPropertyValue('--fit-side'), ...tabs.map((tab) => tab.dataset.breaks)].join(), was = is(), at = row.scrollLeft
  const whole = () => { for (const tab of tabs) delete tab.dataset.breaks }
  delete row.dataset.fit; row.style.removeProperty('--fit-side'); whole()
  if (!row.clientWidth || getComputedStyle(row).getPropertyValue('--strip-fit').trim() !== '1') return is() !== was
  const tall = row.offsetHeight, fits = () => row.scrollWidth <= row.clientWidth && row.offsetHeight <= tall + 1
  if (fits()) return is() !== was
  for (const way of ['2', '3']) { row.dataset.fit = way; if (fits()) return is() !== was }
  // A name with a number under it has its two lines already.
  const longest = tabs.filter((tab) => !countOf(tab)).map((tab) => ({ tab, wide: tab.offsetWidth })).sort((a, z) => z.wide - a.wide)
  row.dataset.fit = '4'
  for (const { tab } of longest) { tab.dataset.breaks = ''; if (fits()) return is() !== was }
  whole(); row.dataset.fit = '5'
  const names = tabs.map((tab) => { const count = countOf(tab), tail = count ? count.offsetWidth + (parseFloat(getComputedStyle(tab).columnGap) || 0) : 0; return { letters: tab.getBoundingClientRect().width - 2 * SIDE - tail, tail } })
  const { side, before } = resting(names, parseFloat(getComputedStyle(row).columnGap) || 0, row.clientWidth)
  row.style.setProperty('--fit-side', `${side}px`); tabs.forEach((tab, n) => tab.style.setProperty('--fit-before', `${before[n]}px`))
  row.scrollLeft = at
  return is() !== was
}

/** Looks after one strip until the function it gives back is called. */
export function watchStrip(node: HTMLElement): () => void {
  const sync = () => {
    const rest = node.scrollWidth - node.clientWidth - node.scrollLeft
    node.toggleAttribute('data-fade-start', node.scrollLeft > 1)
    node.toggleAttribute('data-fade-end', rest > 1)
  }
  const show = () => {
    const chosen = node.querySelector<HTMLElement>('[data-active], [aria-selected="true"], [aria-current], [aria-pressed="true"]')
    if (!chosen || node.scrollWidth <= node.clientWidth + 1) return
    // A strip of equal choices says how much of a neighbour shows (--strip-piece, bos/src/desk/screen/scroll-rows.css); one that was made to scroll rests where a tab stands first; any other leaves the faded edge free.
    const piece = Number(getComputedStyle(node).getPropertyValue('--strip-piece')) || 0, first = node.dataset.fit === '5' ? parseFloat(chosen.style.getPropertyValue('--fit-before')) : 0
    const left = chosen.offsetLeft, right = left + chosen.offsetWidth, pad = piece ? chosen.offsetWidth * piece : first || 24
    if (left - pad < node.scrollLeft) node.scrollLeft = Math.max(0, left - pad)
    else if (right + (first ? 0 : pad) > node.scrollLeft + node.clientWidth) node.scrollLeft = Math.min(node.scrollWidth - node.clientWidth, first ? left - pad : right + pad - node.clientWidth)
  }
  // The sizes the last look left behind. The same again means that nobody but this script changed something.
  let wide = 0, left = '', frame = 0
  const sizes = () => [node.clientWidth, ...[...node.children].map((one) => (one as HTMLElement).offsetWidth)].join()
  const look = (all: boolean) => { if (fit(node) || all) show(); sync(); wide = node.clientWidth; left = sizes() }
  look(true)
  node.addEventListener('scroll', sync, { passive: true })
  const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => {
    if (sizes() === left) return
    if (node.clientWidth !== wide) return look(true)
    // Only a tab: its letters came or were made bigger. In the next frame, because a tab may not change size again while the browser tells of it.
    if (frame) cancelAnimationFrame(frame)
    frame = requestAnimationFrame(() => look(false))
  })
  const follow = () => { for (const one of [node, ...tabsOf(node)]) ro?.observe(one) }
  follow()
  // A number that arrives late and another language are seen at once, before the page is painted.
  const words = typeof MutationObserver === 'undefined' ? null : new MutationObserver((all) => { look(false); if (all.some((one) => one.type === 'childList' && one.target === node)) follow() })
  words?.observe(node, { childList: true, characterData: true, subtree: true })
  return () => { node.removeEventListener('scroll', sync); ro?.disconnect(); words?.disconnect(); if (frame) cancelAnimationFrame(frame) }
}
