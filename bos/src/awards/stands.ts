// origin: siso build. How a clay thing stands on its block, and where it is looked at from. The picture on the shelf (cabinet.tsx) and the
// model in the hand (turning-clay.ts) are laid out by the same numbers: one takes the other's place and nothing moves.
export const TURNING = ['trophy-cup', 'star-medal', 'flame', 'target', 'rocket', 'headset', 'parcel', 'gift', 'five-stars', 'stacked-books', 'rest-moon', 'laurel'] as const
export type TurningName = (typeof TURNING)[number]
export const canTurn = (name: string): name is TurningName => (TURNING as readonly string[]).includes(name)

/** Where it stands: its lowest point, how high the pin under it reaches (0: it stands by itself), its size on the block, and half the pin's width. */
export const STANDS: Record<TurningName, readonly [low: number, pin: number, size: number, wide?: number]> = {
  'trophy-cup': [-.78, 0, .86], 'star-medal': [-.8, -.2, .84], flame: [-.8, -.3, .84], target: [-.78, -.1, .8], rocket: [-.72, -.2, .86], headset: [-.74, .74, .8], parcel: [-.56, 0, .8], gift: [-.64, 0, .8], 'five-stars': [-.52, 0, .84, .42], 'stacked-books': [-.56, 0, .84], 'rest-moon': [-.66, -.3, .86], laurel: [-.84, -.1, .82],
}
/** The top of the block, and half of its width, height and depth. The picture of it is drawn by bin/sculpt/render.py. */
export const TOP = -.7, BLOCK = [.76, .29, .4] as const
/** The studio looks at everything from here, a little from the side and from above: how a trophy stands on its shelf and comes to rest in the hand. */
export const FRONT = -.28, LEAN = -.21
/** What a square picture of the whole shows: this many units, down from this height. */
export const SHOWS = 2.32, HIGHEST = .89

const down = Math.cos(LEAN), part = (units: number) => `${((units / SHOWS) * 100).toFixed(2)}%`
/** Where the thing and its pin go in such a square, for the page to draw it out of flat pictures. */
export function standOf(name?: string): { art: { top: string; size: string }; pin?: { top: string; high: string; wide: string } } {
  const [low, pin, size, wide = .032] = STANDS[name && canTurn(name) ? name : 'flame'], up = TOP - low * size, tall = pin || (wide > .1 ? low + .2 : 0)
  return { art: { top: part(HIGHEST - up * down - size), size: part(size * 2) }, ...(tall ? { pin: { top: part(HIGHEST - (up + tall * size) * down), high: part((up + tall * size - TOP) * down), wide: part(wide * 2) } } : {}) }
}
