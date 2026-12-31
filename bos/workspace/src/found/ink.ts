// origin: siso build. Draws letters and pictures on a sheet of dots, where there is no browser to do it: how much of each dot a shape covers is summed up
// from its edges, so round letters are smooth. Pure.
export interface Dots { width: number; height: number; data: Uint8ClampedArray }
/** A step of an outline, in the font's own measure, up is up. */
export interface Stroke { command: string; args: number[] }
export type Ink = readonly [red: number, green: number, blue: number]

export const inkOf = (hex: string): Ink => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16) || 0) as unknown as Ink
export function sheetOf(width: number, height: number, [red, green, blue]: Ink): Dots {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let i = 0; i < data.length; i += 4) { data[i] = red; data[i + 1] = green; data[i + 2] = blue; data[i + 3] = 255 }
  return { width, height, data }
}
/** Lays one picture on another. What can be seen through lets the ground come through. */
export function lay(on: Dots, one: Dots, left: number, top: number): void {
  for (let y = Math.max(0, -top); y < one.height && y + top < on.height; y += 1) for (let x = Math.max(0, -left); x < one.width && x + left < on.width; x += 1) {
    const from = (y * one.width + x) * 4, to = ((y + top) * on.width + x + left) * 4, much = one.data[from + 3]! / 255
    for (let n = 0; n < 3; n += 1) on.data[to + n] = on.data[to + n]! + (one.data[from + n]! - on.data[to + n]!) * much
  }
}
/** The outline of a letter, filled. `left` and `base`: where it stands on the sheet; `scale`: dots for one step of the font. */
export function fill(on: Dots, strokes: readonly Stroke[], left: number, base: number, scale: number, ink: Ink): void {
  const at = (x: number, y: number) => [left + x * scale, base - y * scale] as const, edges: [number, number, number, number][] = []
  let px = 0, py = 0, sx = 0, sy = 0, low = Infinity, high = -Infinity, from = Infinity, to = -Infinity
  const line = (x: number, y: number) => { edges.push([px, py, x, y]); for (const one of [px, x]) { from = Math.min(from, one); to = Math.max(to, one) } for (const one of [py, y]) { low = Math.min(low, one); high = Math.max(high, one) } px = x; py = y }
  const bend = (steps: number, point: (t: number) => readonly [number, number]) => { for (let n = 1; n <= steps; n += 1) line(...point(n / steps)) }
  for (const { command, args } of strokes) {
    const points: (readonly [number, number])[] = []; for (let n = 0; n + 1 < args.length; n += 2) points.push(at(args[n]!, args[n + 1]!))
    const [a, b, c] = points, x = px, y = py
    if (command === 'moveTo' && a) { [px, py] = a; [sx, sy] = a } else if (command === 'lineTo' && a) line(...a)
    else if (command === 'quadraticCurveTo' && a && b) bend(8, (t) => { const u = 1 - t; return [u * u * x + 2 * u * t * a[0] + t * t * b[0], u * u * y + 2 * u * t * a[1] + t * t * b[1]] })
    else if (command === 'bezierCurveTo' && a && b && c) bend(12, (t) => { const u = 1 - t; return [u * u * u * x + 3 * u * u * t * a[0] + 3 * u * t * t * b[0] + t * t * t * c[0], u * u * u * y + 3 * u * u * t * a[1] + 3 * u * t * t * b[1] + t * t * t * c[1]] })
    else if (command === 'closePath') line(sx, sy)
  }
  if (!edges.length || !Number.isFinite(from + to + low + high)) return
  // Only the part of the sheet the letter stands on is summed up.
  const x0 = Math.floor(from), y0 = Math.floor(low), wide = Math.ceil(to) - x0 + 2, tall = Math.ceil(high) - y0 + 1, sums = new Float32Array(wide * tall + 1)
  for (const [ax, ay, bx, by] of edges) {
    if (ay === by) continue
    const way = ay < by ? 1 : -1, [x1, y1, x2, y2] = way > 0 ? [ax - x0, ay - y0, bx - x0, by - y0] : [bx - x0, by - y0, ax - x0, ay - y0], lean = (x2 - x1) / (y2 - y1); let x = x1
    for (let y = Math.floor(y1); y < Math.min(tall, Math.ceil(y2)); y += 1) {
      const row = y * wide, deep = Math.min(y + 1, y2) - Math.max(y, y1), next = x + lean * deep, much = deep * way, l = Math.min(x, next), r = Math.max(x, next), first = Math.floor(l), last = Math.ceil(r)
      if (last <= first + 1) { const mid = (l + r) / 2 - first; sums[row + first]! += much * (1 - mid); sums[row + first + 1]! += much * mid } else {
        const s = 1 / (r - l), start = 1 - (l - first), a0 = .5 * s * start * start, end = r - last + 1, am = .5 * s * end * end
        sums[row + first]! += much * a0
        if (last === first + 2) sums[row + first + 1]! += much * (1 - a0 - am)
        else { const a1 = s * (1.5 - (l - first)); sums[row + first + 1]! += much * (a1 - a0); for (let n = first + 2; n < last - 1; n += 1) sums[row + n]! += much * s; const a2 = a1 + (last - first - 3) * s; sums[row + last - 1]! += much * (1 - a2 - am) }
        sums[row + last]! += much * am
      }
      x = next
    }
  }
  for (let y = 0; y < tall; y += 1) {
    let sum = 0; const row = y + y0
    for (let n = 0; n < wide; n += 1) {
      sum += sums[y * wide + n]!; const much = Math.min(1, Math.abs(sum)), column = n + x0; if (much < .004 || row < 0 || row >= on.height || column < 0 || column >= on.width) continue
      const i = (row * on.width + column) * 4; for (let k = 0; k < 3; k += 1) on.data[i + k] = on.data[i + k]! + (ink[k]! - on.data[i + k]!) * much
    }
  }
}
