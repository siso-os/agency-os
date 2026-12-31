// origin: siso build. Where white words stand on a picture, read from the page: a long name, a second line or another language move them, and
// the shade under them goes along. It is asked each time the picture is painted.
import type { Said } from './draw.ts'

const WORDS = 'h1, h2, h3, time, p, .ws-hero-find', BOX = '.ws-hero-find', HEAD = '.ws-horizon-head'
const lines = (host: HTMLElement) => [...(host.parentElement?.querySelectorAll<HTMLElement>(WORDS) ?? []), ...document.querySelectorAll<HTMLElement>(HEAD)]
/** A greeting over two lines is two pieces: the sky beside the shorter one is open. */
const pieces = (host: HTMLElement) => lines(host).flatMap((one) => { const greets = one.querySelector<HTMLElement>(':scope > .ws-greets:not([data-on=one])'); return greets ? [...greets.children] as HTMLElement[] : [one] })
/** Each piece of words beside this picture as a part of it, and what else hides the sun. What does not lie on it is left out. */
export function wordsOn(host: HTMLElement): Said[] {
  const { left, top, width, height } = host.getBoundingClientRect(), range = document.createRange()
  if (!width || !height) return []
  // The page begins under the bar at the top, so the sun is never cut by it.
  const [hero, page] = [host.parentElement, host.nextElementSibling], bar = hero?.matches('.ws-hero') && page ? parseFloat(getComputedStyle(page).paddingBlockStart) || 0 : 0
  const said = pieces(host).flatMap((one): Said[] => {
    range.selectNodeContents(one); const at = (one.matches(BOX) ? one : range).getBoundingClientRect()
    if (!at.width || at.bottom <= top || at.top >= top + height) return []
    const [from, over, to, foot] = [(at.left - left) / width, (at.top - top) / height, (at.right - left) / width, (at.bottom - top) / height]
    return one.matches(BOX) ? [[from, over, to, 1, true]] : [[from, over, to, foot]]
  })
  return bar ? [...said, [0, 0, 1, bar / height, true]] : said
}
/** Says when they may have moved: the letters arrived, a line broke, the language changed. */
export function wordsMove(host: HTMLElement, told: () => void): () => void {
  const size = new ResizeObserver(told); for (const one of lines(host)) for (const it of [one, ...one.querySelectorAll('*')]) size.observe(it)
  return () => size.disconnect()
}
