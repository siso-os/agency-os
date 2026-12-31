// origin: siso build. The greeting stays together: smaller letters first, then a line of its own for the name. "Good afternoon" itself never breaks.
// It is measured, not guessed, so it holds in every language, with every name and beside whatever is open.
import { useLayoutEffect, type RefObject } from 'react'

/** The letters go down to this much of their size and no further: a title stays a title. On one line first; then the name takes the next
 *  line; and a name that is still too long breaks between its own words. */
export const LEAST = .74
export interface Fit { /** Of the full size, 0 to 1. */ size: number; on: 'one' | 'two' | 'many' }

/** How wide the greeting, the space and the name are at full size, and the room there is. `stacks`: the name always has a line of its own. */
export function fitOf({ greets, space, name }: { greets: number; space: number; name: number }, room: number, stacks = false): Fit {
  const whole = name ? greets + space + name : greets, upTo = (wide: number) => Math.min(1, room / wide)
  if (!name || (!stacks && whole * LEAST <= room)) return { size: upTo(whole), on: 'one' }
  const own = upTo(greets), both = Math.min(own, upTo(name))
  return both === own || both >= LEAST ? { size: both, on: 'two' } : { size: Math.min(own, LEAST), on: 'many' }
}

/** Keeps the letters of this title at the size that fits. Its one child holds the greeting and the name. */
export function useFit(title: RefObject<HTMLElement | null>, stacks: boolean, said: string) {
  useLayoutEffect(() => {
    const at = title.current, line = at?.firstElementChild as HTMLElement | null | undefined
    if (!at || !line || typeof ResizeObserver === 'undefined') return
    const parts = [...line.children] as HTMLElement[]
    const fit = () => {
      const room = at.clientWidth; if (!room) return
      // Measured at full size every time, so the answer never depends on the one before.
      delete line.dataset.on; line.style.removeProperty('font-size'); line.style.removeProperty('letter-spacing')
      const [greets = 0, name = 0] = parts.map((one) => one.offsetWidth + 1), { fontSize, letterSpacing, columnGap } = getComputedStyle(line)
      const { size, on } = fitOf({ greets, space: parseFloat(columnGap) || 0, name }, room, stacks)
      line.dataset.on = on
      if (size < 1) { line.style.fontSize = `${parseFloat(fontSize) * size}px`; line.style.letterSpacing = `${(parseFloat(letterSpacing) || 0) * size}px` }
    }
    fit()
    const sizes = new ResizeObserver(fit); for (const one of [at, ...parts]) sizes.observe(one)
    return () => sizes.disconnect()
  }, [title, stacks, said])
}
