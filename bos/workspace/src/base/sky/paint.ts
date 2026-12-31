// origin: siso build. What the code adds to the paintings of the lake: where the sun and the moon stand in the picture, the colour of the sun
// and how many stars there are. Only numbers go in and come out, so it is tested
// without a screen.
import type { Sky } from './hour.ts'

export type Three = [number, number, number]
const flat = (v: number) => (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)
/** Red, green, blue of 0 to 255 as light: 0 to 1, where twice the number is twice the light. */
export const lightOf = (rgb: readonly number[]): Three => [flat(rgb[0]! / 255), flat(rgb[1]! / 255), flat(rgb[2]! / 255)]
/** Red, green, blue of 0 to 255 as OKLab: mixed there, colours pass into each other the way the eye does it. */
export function labOf(rgb: readonly number[]): Three {
  const [R, G, B] = lightOf(rgb)
  const l = Math.cbrt(.4122214708 * R + .5363325363 * G + .0514459929 * B), m = Math.cbrt(.2119034982 * R + .6806995451 * G + .1073969566 * B), s = Math.cbrt(.0883024619 * R + .2817188376 * G + .6299787005 * B)
  return [.2104542553 * l + .793617785 * m - .0040720468 * s, 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s]
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const step = (from: number, to: number, v: number) => { const t = Math.min(1, Math.max(0, (v - from) / (to - from))); return t * t * (3 - 2 * t) }

/** What part of the painting is seen: from its left edge and top, how wide and how high, each of 0 to 1. */
export interface Seen { x: number; y: number; w: number; h: number }
/** Every painting is this many times as wide as it is high. */
export const WIDE = 2021 / 778
/** So little of its width is seen that it stands upright, as on a phone. */
export const narrowIn = (seen: Seen) => seen.w < .62
/** Which part of the painting an element shows that is filled with it (`object-fit: cover`). */
export function seenIn(wide: number, high: number, [along, down]: readonly [number, number]): Seen {
  const w = Math.min(1, wide / high / WIDE), h = Math.min(1, WIDE / (wide / high))
  return { x: (1 - w) * along, y: (1 - h) * down, w, h }
}
/** Where something at this height and this far along its way (0 rises, 1 sets) stands in the painting: always right of the words, on a
 *  phone in the open sky between them and what stands at the edge. `ridge`: where the sky of this painting ends. `clear`: how far the words
 *  reach, 0 to 1 of what is seen: on a middling screen a long line comes further, and the sun moves on. */
export function spotIn(seen: Seen, along: number, height: number, ridge: number, clear = 0): [x: number, y: number] {
  const narrow = narrowIn(seen), from = narrow ? .73 : Math.min(.76, Math.max(.62, clear + .06)), left = seen.x + seen.w * from, right = seen.x + seen.w * (narrow ? .86 : Math.max(.8, from + .06)), peak = seen.y + seen.h * (narrow ? .38 : .2)
  const up = Math.max(0, Math.min(1, height / 62)) ** .72
  return [mix(left, right, Math.min(1.04, Math.max(-.04, along))), height >= 0 ? mix(ridge, Math.min(peak, ridge - .1), up) : ridge - height * .014]
}
/** So far from a word the sun stays white: the shade round it that dims a sun ends there (`shader.ts`), and the sun has a width too. */
const FREE = .11
/** A line may run right across: a long name, or a phone. What would stand behind it goes to the nearest open sky, over the line or under it, and where there is hardly any to the middle of what there is.
 *  On a wide screen the hills begin sooner, so there it looks less far down. */
export function besideWords([x, y]: readonly [number, number], seen: Seen, said: readonly (readonly [number, number, number, number, true?])[]): [x: number, y: number] {
  const at = (x - seen.x) / seen.w, near = said.filter(([from, , to]) => at > from - .05 && at < to + .05), room = (down: number) => Math.min(FREE, ...near.map(([, top, , foot]) => Math.max(top - down, down - foot)))
  const down = (y - seen.y) / seen.h; if (room(down) === FREE) return [x, y]
  const best = Array.from({ length: narrowIn(seen) ? 53 : 33 }, (_, n) => .04 + n * .01).sort((a, z) => room(z) - room(a) || Math.abs(a - down) - Math.abs(z - down))[0]!
  return [x, seen.y + best * seen.h]
}
/** How far along its way from where it rises to where it sets: 0 to 1. South of its path the picture looks north, and it goes from right to left. */
export const sunAlong = (sky: Sky, at: number) => { const way = sky.rise && sky.set ? (at - sky.rise) / (sky.set - sky.rise) : (sky.sun.bearing - 90) / 180; return sky.north ? 1 - way : way }
export const moonAlong = ({ moon, north }: Sky) => (north ? 1 - (((moon.bearing + 90) % 360) / 180) : (moon.bearing - 90) / 180)

export interface Light { /** The sun's own colour, as light. */ sun: Three; /** How much of the sun is up, and how low and warm it stands: 0 to 1. */ up: number; low: number; stars: number; moon: number }
const LOW = lightOf([255, 190, 104]), HIGH = lightOf([255, 248, 230])
export function lightAt({ sun: { height }, moon, lit }: Pick<Sky, 'sun' | 'moon' | 'lit'>): Light {
  const day = step(1, 24, height)
  // By day the moon is left out, though it may be up: half a pale disc reads as a mistake.
  return { sun: [0, 1, 2].map((i) => mix(LOW[i]!, HIGH[i]!, day)) as Three, up: step(-4, .8, height), low: 1 - step(3, 18, height), stars: 1 - step(-14, -7, height), moon: (1 - step(-9, -3, height)) * step(-.5, 3, moon.height) * (lit < .02 ? 0 : 1) }
}

const MINUTES = 60_000
/** How far it is broad day, 0 to 1: an hour after the sun rose until an hour before it sets. Then the sun is only where the light comes from: a small white
 *  disc on blue reads as a moon. Where it neither rises nor sets, or that is not known, its height says it. */
export const dayAt = ({ sun, rise, set }: Pick<Sky, 'sun' | 'rise' | 'set'>, at: number) => (rise && set ? step(20 * MINUTES, 60 * MINUTES, Math.min(at - rise, set - at)) : step(4, 13, sun.height))

/** How far the lamps are on, 0 to 1, at this height of the sun: the first ones as it touches the hills, all of them once it is gone. */
export const lampsAt = (height: number) => 1 - step(-4, 2, height)
