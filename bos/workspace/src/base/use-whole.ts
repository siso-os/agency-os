// origin: siso build. Which views of a strip are seen whole, measured on the page whenever a count or the room changes. `views.tsx` draws it.
import { useLayoutEffect, useRef, useState } from 'react'
import type { SegmentedControlProps } from '@siso-blocks/bos/ui'

/** The More button, and the space before it. */
const MORE = 44 + 6

/** Which views stand whole in `room`, by their place: all of them, or as many of the first as fit beside the one that is on and the More button. */
export function whole(widths: readonly number[], on: number, room: number, gap = 0, frame = 0): number[] {
  const all = widths.map((_, n) => n), wide = (some: readonly number[]) => some.reduce((sum, n) => sum + widths[n]!, frame) + gap * Math.max(0, some.length - 1)
  if (wide(all) <= room) return all
  let shown = on < 0 ? [] : [on]
  for (const n of all) { if (n === on) continue; const next = [...shown, n]; if (wide(next) > room - MORE) break; shown = next }
  return shown.sort((a, z) => a - z)
}

const size = (el: Element, ...names: ('paddingLeft' | 'paddingRight' | 'borderLeftWidth' | 'borderRightWidth')[]) => { const style = getComputedStyle(el); return names.reduce((sum, name) => sum + (parseFloat(style[name]) || 0), 0) }

export function useWhole({ options, value }: Pick<SegmentedControlProps, 'options' | 'value'>) {
  const box = useRef<HTMLDivElement>(null), full = useRef<HTMLElement>(null), [over, setOver] = useState('')
  // Every view stays on the page, those that do not fit unseen, so each can be measured whenever a count or the room changes.
  const fit = () => {
    const el = box.current, strip = el?.querySelector('.kit-segmented'), track = strip?.firstElementChild; if (!el || !strip || !track) return
    const buttons = [...track.querySelectorAll<HTMLElement>(':scope > button')], widths = buttons.map((one) => Math.ceil(one.getBoundingClientRect().width)), gap = parseFloat(getComputedStyle(track).columnGap) || 0
    const frame = size(strip, 'borderLeftWidth', 'borderRightWidth', 'paddingLeft', 'paddingRight') + size(track, 'paddingLeft', 'paddingRight'), shown = new Set(whole(widths, options.findIndex((one) => one.value === value), el.clientWidth, gap, frame))
    full.current!.style.inlineSize = `${widths.reduce((sum, one) => sum + one, frame) + gap * Math.max(0, widths.length - 1)}px`
    // By the arrow keys somebody may come to a view that was not seen: it is now, and the focus goes with it.
    const held = buttons.find((one) => one === document.activeElement)
    buttons.forEach((one, n) => one.toggleAttribute('data-over', !shown.has(n)))
    if (held?.hasAttribute('data-over')) buttons.find((one) => one.dataset.value === value)?.focus({ preventScroll: true })
    setOver(options.filter((_, n) => !shown.has(n)).map((one) => one.value).join('\n'))
  }
  const latest = useRef(fit); latest.current = fit
  useLayoutEffect(fit)
  useLayoutEffect(() => {
    const again = () => latest.current(), seen = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(again)
    if (box.current) seen?.observe(box.current)
    // The house's letters come in after the first drawing, and they are not as wide as those before.
    let here = true; void document.fonts?.ready.then(() => { if (here) again() })
    return () => { here = false; seen?.disconnect() }
  }, [])
  return { box, full, waits: over ? over.split('\n') : [] }
}
