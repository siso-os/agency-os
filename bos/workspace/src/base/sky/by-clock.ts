// origin: siso build. The light of an hour from the clock alone, small enough for the first page: no city, no painting. It is what stands in the
// place of the greeting while its picture is on the way, and the light that lies on a picture of a client's own.
import { DAY, HOUR, wall } from '../../calendar/clock.ts'
import { mixOf, type Hour, type Mix } from './plates.ts'
import type { Aloft } from './sun.ts'

/** Up at six, highest at noon, down at six. */
export function byClock(at: number, zone: string): Aloft {
  const hour = (wall(at, zone) % DAY) / HOUR, turn = (hour - 12) / 12 * Math.PI
  return { height: Math.asin(Math.cos(turn) * .82) * 180 / Math.PI, bearing: (180 + (hour - 12) * 15 + 360) % 360 }
}
export type Rgb = readonly [number, number, number]
interface Light { /** The painting of that hour in three colours: under the words, at the top of its sky, above its hills. */ deep: Rgb; top: Rgb; low: Rgb; /** What a picture is multiplied by, at its top and its foot. White leaves it as it is. */ over: readonly [Rgb, Rgb] }
const LIGHT: Record<Hour, Light> = {
  predawn: { deep: [3, 11, 30], top: [9, 26, 58], low: [49, 59, 85], over: [[104, 118, 170], [150, 152, 190]] },
  sunrise: { deep: [14, 28, 51], top: [38, 61, 100], low: [195, 149, 147], over: [[176, 182, 218], [255, 214, 196]] },
  morning: { deep: [10, 27, 50], top: [65, 107, 149], low: [202, 206, 198], over: [[236, 243, 255], [255, 248, 236]] },
  noon: { deep: [11, 30, 52], top: [48, 112, 174], low: [164, 200, 218], over: [[255, 255, 255], [255, 255, 255]] },
  afternoon: { deep: [9, 20, 41], top: [50, 68, 97], low: [213, 165, 120], over: [[244, 232, 226], [255, 232, 200]] },
  sunset: { deep: [2, 13, 35], top: [6, 29, 66], low: [153, 110, 112], over: [[158, 146, 196], [255, 190, 158]] },
  dusk: { deep: [9, 20, 46], top: [22, 38, 81], low: [129, 96, 121], over: [[122, 126, 184], [196, 156, 186]] },
  night: { deep: [1, 12, 34], top: [6, 29, 64], low: [64, 88, 113], over: [[96, 112, 164], [130, 146, 188]] },
}
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [0, 1, 2].map((i) => Math.round(a[i]! + (b[i]! - a[i]!) * t)) as unknown as Rgb
export const lightIn = ({ near, far, share }: Mix): Light => {
  const a = LIGHT[near], b = LIGHT[far]
  return { deep: mix(a.deep, b.deep, share), top: mix(a.top, b.top, share), low: mix(a.low, b.low, share), over: [mix(a.over[0], b.over[0], share), mix(a.over[1], b.over[1], share)] }
}
/** Which light it is by the clock there. */
export function clockLight(at: number, zone: string): Light {
  const noon = at + (12 * HOUR - (wall(at, zone) % DAY))
  return lightIn(mixOf({ sun: byClock(at, zone), noon, top: byClock(noon, zone).height }, at))
}
export const css = (colour: Rgb) => `rgb(${colour.join(' ')})`
/** For a style: `--h-deep`, `--h-top` and `--h-low`. */
export const lightVars = ({ deep, top, low }: Light) => ({ '--h-deep': css(deep), '--h-top': css(top), '--h-low': css(low) }) as Record<string, string>
