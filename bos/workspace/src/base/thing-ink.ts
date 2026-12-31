// origin: siso build. The sky and product panels share the same light calculation.
import { lightness } from './sky/use-own.ts'

/** Keep the actual hue for colour and avoid amplifying tiny JPEG errors in grey products. */
export function pictureInk({ data }: Pick<ImageData, 'data'>): string | undefined {
  let red = 0, green = 0, blue = 0, total = 0
  const step = 4 * Math.max(1, Math.floor(data.length / 32000))
  for (let i = 0; i < data.length; i += step) {
    const r = data[i]!, g = data[i + 1]!, b = data[i + 2]!
    if (data[i + 3]! < 128 || lightness([r, g, b]) > .9) continue
    const weight = 1 + Math.max(r, g, b) - Math.min(r, g, b)
    red += r * weight; green += g * weight; blue += b * weight; total += weight
  }
  if (!total) return
  const rgb = [red, green, blue].map(c => Math.round(c / total))
  if (Math.max(...rgb) - Math.min(...rgb) < 14) return red >= blue ? '#908e8b' : '#8b8e90'
  return '#' + rgb.map(c => c.toString(16).padStart(2, '0')).join('')
}

/** Flood from the outside only. Keep enclosed whites. Erode one pixel and feather that
 * contour, leaving the original intact if there is too little foreground to trust. */
export function cutWhite({ width, height, data }: Pick<ImageData, 'width' | 'height' | 'data'>): boolean {
  const n = width * height, mask = new Uint8Array(n), todo = new Int32Array(n)
  let end = 0
  function visit(i: number) {
    if (mask[i]) return
    const offset = i * 4
    if (Math.min(data[offset]!, data[offset + 1]!, data[offset + 2]!) < 241) return
    mask[i] = 1
    todo[end++] = i
  }
  for (let x = 0; x < width; x++) { visit(x); visit(n - width + x) }
  for (let y = 0; y < n; y += width) { visit(y); visit(y + width - 1) }
  for (let j = 0; j < end; j++) {
    const i = todo[j]!
    if (i % width) visit(i - 1)
    if (i % width < width - 1) visit(i + 1)
    if (i >= width) visit(i - width)
    if (i < n - width) visit(i + width)
  }
  if (end > .975 * n || end < .08 * n) return false
  const edge = mask.slice()
  for (let i = width + 1; i < n - width - 1; i++) {
    if (mask[i - 1] || mask[i + 1] || mask[i - width] || mask[i + width]) edge[i] = 1
  }
  for (let i = 0; i < n; i++) {
    const alpha = i * 4 + 3
    if (mask[i]) { data[alpha] = 0; continue }
    if (i < width || i >= n - width || !((i + 1) % width) || !(i % width)) continue
    const out = 4 * edge[i]! + 2 * (edge[i - 1]! + edge[i + 1]! + edge[i - width]! + edge[i + width]!)
      + edge[i - width - 1]! + edge[i - width + 1]! + edge[i + width - 1]! + edge[i + width + 1]!
    data[alpha] = data[alpha]! * (1 - out / 16)
  }
  return true
}
