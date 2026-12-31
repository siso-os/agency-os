// origin: siso build. A list opens with the chosen row in its middle. Its pop-up gets its size a moment after the rows are drawn (it is lifted into the
// top layer, then measured against the glass), and on a slow phone that moment is long: so the row is placed again at every new size, until a hand moves
// the list or another row is the one at hand. From then on it is the reader's to move.
const HANDS = ['wheel', 'touchmove', 'pointerdown'] as const
export function centreRow(list: HTMLElement | null): (() => void) | undefined {
  if (!list) return undefined
  let first: HTMLElement | undefined, watch: ResizeObserver | undefined
  const stop = () => { watch?.disconnect(); for (const hand of HANDS) list.removeEventListener(hand, stop) }
  const place = () => {
    const row = list.querySelector<HTMLElement>('[data-now]')
    if (!row || !list.clientHeight) return
    if (first && row !== first) { stop(); return }
    first = row; list.scrollTop = row.offsetTop - (list.clientHeight - row.offsetHeight) / 2
  }
  place()
  if (typeof ResizeObserver === 'undefined') return undefined
  watch = new ResizeObserver(place); watch.observe(list)
  for (const hand of HANDS) list.addEventListener(hand, stop, { passive: true })
  return stop
}
