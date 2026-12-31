// origin: taken from a shop we built before, and set on a canvas of our own. How a picture of a product looks, measured from its dots when it is brought: what it
// stands on, whether a logo or a caption was baked into a corner, and whether it is still sharp at the size a shop shows it. Pure: `shrink-canvas.ts` hands the dots over.
import type { Dots, Ink } from '../found/open.ts'
import type { Kept } from '../base/model.ts'

export type Look = NonNullable<Kept['look']>
/** A picture that shows a product well has so many pixels on its shorter side; under the other it is no use at all. */
export const FINE = 800, POOR = 400
/** The corners and the edge are looked at this small, sharpness at the size of the large picture in the shop. */
export const GRID = 96, SHOWN = 560
/** Fine detail over middling detail, measured on our own photographs: on a plain ground a crisp one lies above .47 and one blown up below .28. In a scene the depth is
 * soft on purpose, down to .29, so only what is plainly blurred is said of it. */
const SHARP = .4, DEEP = .28
/** So far from the ground a dot may be and still belong to it; from `THING` on it is something that stands there. */
const SAME = 12, THING = 24, CORNER = .3

const inkAt = ({ data }: Dots, at: number): [number, number, number] => { const clear = 255 - data[at * 4 + 3]!; return [0, 1, 2].map((n) => Math.round((data[at * 4 + n]! * (255 - clear) + 255 * clear) / 255)) as [number, number, number] }
const far = (a: Ink, z: Ink) => Math.max(Math.abs(a[0] - z[0]), Math.abs(a[1] - z[1]), Math.abs(a[2] - z[2]))
const hexOf = (ink: Ink) => `#${ink.map((one) => one.toString(16).padStart(2, '0')).join('')}`

/** The colour round its edge, and whether that is one plain colour: a twentieth of the edge may be the thing itself. */
export function edgeOf(one: Dots): { ink: Ink; plain: boolean } {
  const { width: w, height: h } = one, ring: Ink[] = []
  for (let x = 0; x < w; x += 1) ring.push(inkAt(one, x), inkAt(one, (h - 1) * w + x))
  for (let y = 1; y < h - 1; y += 1) ring.push(inkAt(one, y * w), inkAt(one, y * w + w - 1))
  const ink = [0, 1, 2].map((n) => ring.map((each) => each[n as 0]).sort((a, z) => a - z)[ring.length >> 1]!) as unknown as Ink
  return { ink, plain: ring.filter((each) => far(each, ink) > SAME).length <= ring.length * .05 }
}

interface Blob { id: number; size: number; left: number; right: number; top: number; end: number }
/** A small thing of its own in a corner, with nothing of the product right beside it: a logo, a sign, a line of words. */
export function markIn(one: Dots, ground: Ink): boolean {
  const { width: w, height: h } = one, n = w * h, whose = new Int32Array(n), stands = Uint8Array.from({ length: n }, (_, at) => (far(inkAt(one, at), ground) > THING ? 1 : 0)), blobs: Blob[] = []
  for (let from = 0; from < n; from += 1) {
    if (!stands[from] || whose[from]) continue
    const blob: Blob = { id: blobs.length + 1, size: 0, left: w, right: 0, top: h, end: 0 }, next = [from]; whose[from] = blob.id
    for (let at = next.pop(); at !== undefined; at = next.pop()) {
      const x = at % w, y = (at - x) / w; blob.size += 1; blob.left = Math.min(blob.left, x); blob.right = Math.max(blob.right, x); blob.top = Math.min(blob.top, y); blob.end = Math.max(blob.end, y)
      // Letters stand a little apart and are one line all the same.
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -2; dx <= 2; dx += 1) { const to = (y + dy) * w + x + dx; if (x + dx >= 0 && x + dx < w && y + dy >= 0 && y + dy < h && stands[to] && !whose[to]) { whose[to] = blob.id; next.push(to) } }
    }
    blobs.push(blob)
  }
  const main = [...blobs].sort((a, z) => z.size - a.size)[0]; if (!main) return false
  const apart = (blob: Blob) => { for (let y = Math.max(0, blob.top - 2); y <= Math.min(h - 1, blob.end + 2); y += 1) for (let x = Math.max(0, blob.left - 2); x <= Math.min(w - 1, blob.right + 2); x += 1) if (whose[y * w + x] === main.id) return false; return true }
  return blobs.some((blob) => blob !== main && blob.size >= n * .0005 && blob.size <= n * .04 && (blob.right < w * CORNER || blob.left > w * (1 - CORNER)) && (blob.end < h * CORNER || blob.top > h * (1 - CORNER)) && apart(blob))
}

function blurred(grey: Float32Array, w: number, h: number, by: number): Float32Array {
  const reach = Math.ceil(by * 3), much = Array.from({ length: reach * 2 + 1 }, (_, n) => Math.exp(-((n - reach) ** 2) / (2 * by * by))), all = much.reduce((sum, one) => sum + one, 0), pass = (from: Float32Array, step: number, long: number, line: number, lines: number) => {
    const out = new Float32Array(from.length)
    for (let l = 0; l < lines; l += 1) for (let i = 0; i < long; i += 1) { let sum = 0; for (let k = -reach; k <= reach; k += 1) sum += from[l * line + Math.min(long - 1, Math.max(0, i + k)) * step]! * much[k + reach]!; out[l * line + i * step] = sum / all }
    return out
  }
  return pass(pass(grey, 1, w, w, h), w, h, 1, w)
}
/** How sharp what stands on the ground is, as fine detail over middling detail. Nothing: there is too little on it to tell. */
export function sharpOf(one: Dots, ground: Ink): number | undefined {
  const { width: w, height: h } = one, greyOf = ([r, g, b]: Ink) => r * .299 + g * .587 + b * .114, grey = Float32Array.from({ length: w * h }, (_, at) => greyOf(inkAt(one, at))), near = blurred(grey, w, h, 1), wide = blurred(grey, w, h, 3), back = greyOf(ground); let fine = 0, middling = 0, n = 0
  for (let at = 0; at < grey.length; at += 1) { if (Math.abs(wide[at]! - back) < 8) continue; n += 1; fine += Math.abs(grey[at]! - near[at]!); middling += Math.abs(near[at]! - wide[at]!) }
  return n < grey.length * .01 || middling < n * .4 ? undefined : fine / middling
}
/** What each colour is multiplied by, so that a ground that was meant to be white is white. Nothing: it is white already, or was never meant to be. */
export function whiteOf(ground: Ink, plain: boolean): Ink | undefined {
  return plain && ground.every((one) => one >= 0xe0) && ground.some((one) => one < 0xfd) ? (ground.map((one) => 255 / one) as unknown as Ink) : undefined
}
export function whiten({ data }: Pick<Dots, 'data'>, by: Ink): void { for (let at = 0; at < data.length; at += 4) for (let n = 0; n < 3; n += 1) data[at + n] = data[at + n]! * by[n]! }

/** `small`: the whole picture on a grid of `GRID`; `shown`: the same at the size it is shown. */
export function lookOf(small: Dots, shown: Dots): { look: Look; white?: Ink } {
  const { ink, plain } = edgeOf(small), white = whiteOf(ink, plain), sharp = sharpOf(shown, ink)
  return { look: { ground: white ? '#ffffff' : hexOf(ink), ...(plain ? { plain: true } : {}), ...(plain && markIn(small, ink) ? { mark: true } : {}), ...(sharp !== undefined && sharp < (plain ? SHARP : DEEP) ? { soft: true } : {}), ...(white ? { white: true } : {}) }, ...(white ? { white } : {}) }
}

/** The one thing to say of it, the worst first. `scene`: it stands first, and a clean one of the same thing lies behind it. */
export type Need = 'small' | 'mark' | 'soft' | 'scene' | 'white'
export function needOf(one: Pick<Kept, 'wide' | 'high' | 'look'> | undefined, behind: readonly (Pick<Kept, 'look'> | undefined)[] = []): Need | undefined {
  if (!one) return undefined
  if (one.wide && one.high && Math.min(one.wide, one.high) < FINE) return 'small'
  const { look } = one; if (!look) return undefined
  return look.mark ? 'mark' : look.soft ? 'soft' : !look.plain && behind.some((each) => each?.look?.plain && !each.look.mark && !each.look.soft) ? 'scene' : look.white ? 'white' : undefined
}
