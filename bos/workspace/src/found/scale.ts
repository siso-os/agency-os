// origin: siso build. A picture made smaller or larger, every dot of it counted, and turned the right way up. Pure.
import type { Dots, Ink } from './ink.ts'

/** Which dots of a line make each new one, and how much of each. `from` and `size`: the piece of the old line that is taken. */
function shares(from: number, size: number, was: number, now: number): { first: number; much: Float32Array }[] {
  const step = size / now, far = Math.max(1, step)
  return Array.from({ length: now }, (_, n) => {
    const mid = from + (n + .5) * step - .5, first = Math.max(0, Math.ceil(mid - far)), last = Math.min(was - 1, Math.floor(mid + far)), much = new Float32Array(Math.max(1, last - first + 1)); let all = 0
    for (let i = first; i <= last; i += 1) { const one = Math.max(0, 1 - Math.abs(i - mid) / far); much[i - first] = one; all += one }
    if (all > 0) for (let i = 0; i < much.length; i += 1) much[i]! /= all; else much[0] = 1
    return { first: Math.min(first, was - 1), much }
  })
}
/** Into a square of `side`: all of it (`whole`), or the middle of it, filling the square. What can be seen through brings no colour along. */
export function scaled({ width, height, data }: Dots, side: number, whole: boolean): Dots {
  const by = whole ? side / Math.max(width, height) : side / Math.min(width, height), w = whole ? Math.max(1, Math.round(width * by)) : side, h = whole ? Math.max(1, Math.round(height * by)) : side
  const takeW = whole ? width : side / by, takeH = whole ? height : side / by, across = shares((width - takeW) / 2, takeW, width, w), down = shares((height - takeH) / 2, takeH, height, h)
  const top = down[0]!.first, end = down.at(-1)!, rows = end.first + end.much.length - top, lines = new Float32Array(w * rows * 4), out = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < rows; y += 1) for (let x = 0; x < w; x += 1) {
    const { first, much } = across[x]!; let r = 0, g = 0, b = 0, a = 0
    for (let k = 0, i = ((y + top) * width + first) * 4; k < much.length; k += 1, i += 4) { const seen = much[k]! * data[i + 3]!; r += data[i]! * seen; g += data[i + 1]! * seen; b += data[i + 2]! * seen; a += seen }
    const to = (y * w + x) * 4; lines[to] = r; lines[to + 1] = g; lines[to + 2] = b; lines[to + 3] = a
  }
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const { first, much } = down[y]!; let r = 0, g = 0, b = 0, a = 0
    for (let k = 0, i = ((first - top) * w + x) * 4; k < much.length; k += 1, i += w * 4) { r += lines[i]! * much[k]!; g += lines[i + 1]! * much[k]!; b += lines[i + 2]! * much[k]!; a += lines[i + 3]! * much[k]! }
    const to = (y * w + x) * 4; if (a > 0) { out[to] = r / a; out[to + 1] = g / a; out[to + 2] = b / a; out[to + 3] = a }
  }
  return { width: w, height: h, data: out }
}
/** The right way up. `way`: 1 to 8, as a telephone writes it. */
export function upright(one: Dots, way: number): Dots {
  if (way < 2 || way > 8) return one
  const { width: w, height: h, data } = one, width = way > 4 ? h : w, height = way > 4 ? w : h, out = new Uint8ClampedArray(data.length)
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
    const [a, b] = way > 4 ? [y, x] : [x, y], left = [2, 3, 7, 8].includes(way) ? w - 1 - a : a, top = [3, 4, 6, 7].includes(way) ? h - 1 - b : b, from = (top * w + left) * 4
    out.set(data.subarray(from, from + 4), (y * width + x) * 4)
  }
  return { width, height, data: out }
}
/** The one light colour a thing was photographed on, or nothing where the photo runs to its edge. */
export function groundOf({ width, height, data }: Dots): Ink | undefined {
  const at = (x: number, y: number) => { const i = (y * width + x) * 4, clear = 1 - data[i + 3]! / 255; return [0, 1, 2].map((n) => data[i + n]! + (255 - data[i + n]!) * clear) }
  const seen = [0, .25, .5, .75, 1].flatMap((part) => { const x = Math.round((width - 1) * part), y = Math.round((height - 1) * part); return [at(x, 0), at(x, height - 1), at(0, y), at(width - 1, y)] })
  // A thing may touch the edge in a place or two.
  const mid = [0, 1, 2].map((n) => seen.map((one) => one[n]!).sort((a, z) => a - z)[seen.length >> 1]!), same = seen.filter((one) => one.every((value, n) => Math.abs(value - mid[n]!) < 12)).length
  return Math.min(...mid) > 205 && same >= seen.length - 4 ? (mid as unknown as Ink) : undefined
}
