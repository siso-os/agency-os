// origin: siso build. Pure photo quality analyzer: outer-ring backdrop uniformity, white-balance gain,
// corner badge detection, and sharpness at display size. Zero client or brand names.

export const LOOK_VERSION = 2
export const LOOK_GRID = 96
export const SHARP_SIZE = 560
export const HERO_MIN_WIDTH = 1000
export const HERO_MIN_SHARP = 0.4

export interface PhotoLook { bg: string; plain: boolean; badge: boolean; sharp: number }
type Rgb = [number, number, number]

const hex = (c: Rgb) => '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('')
const far = (p: Rgb, q: Rgb) => Math.max(Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1]), Math.abs(p[2] - q[2]))

/** Measure outer-ring median backdrop colour and whether at least 95% of the ring matches it. */
export function borderOf(rgb: Uint8Array, w: number, h: number): { bg: Rgb; plain: boolean } {
  const px = (x: number, y: number): Rgb => {
    const i = (y * w + x) * 3
    return [rgb[i]!, rgb[i + 1]!, rgb[i + 2]!]
  }
  const ring: Rgb[] = []
  for (let x = 0; x < w; x++) ring.push(px(x, 0), px(x, h - 1))
  for (let y = 1; y < h - 1; y++) ring.push(px(0, y), px(w - 1, y))
  const bg = [0, 1, 2].map((c) => ring.map((p) => p[c]!).sort((a, b) => a - b)[ring.length >> 1]!) as Rgb
  const off = ring.filter((p) => far(p, bg) > 12).length / ring.length
  return { bg, plain: off <= 0.05 }
}

/** Detect a small isolated corner badge or baked-in watermark blob separate from the main subject. */
export function cornerBadge(rgb: Uint8Array, w: number, h: number, bg: Rgb): boolean {
  const n = w * h
  const fg = new Uint8Array(n)
  for (let k = 0; k < n; k++) fg[k] = far([rgb[k * 3]!, rgb[k * 3 + 1]!, rgb[k * 3 + 2]!], bg) > 24 ? 1 : 0
  const label = new Int32Array(n)
  const blobs: { id: number; area: number; x0: number; x1: number; y0: number; y1: number }[] = []
  for (let s = 0; s < n; s++) {
    if (!fg[s] || label[s]) continue
    const b = { id: blobs.length + 1, area: 0, x0: w, x1: 0, y0: h, y1: 0 }
    const stack = [s]
    label[s] = b.id
    while (stack.length) {
      const k = stack.pop()!
      const x = k % w, y = (k - x) / w
      b.area++
      b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x); b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y)
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx, yy = y + dy
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue
        const kk = yy * w + xx
        if (fg[kk] && !label[kk]) { label[kk] = b.id; stack.push(kk) }
      }
    }
    blobs.push(b)
  }
  if (blobs.length < 2) return false
  const main = blobs.reduce((a, b) => (b.area > a.area ? b : a))
  const apart = (b: (typeof blobs)[number]) => {
    for (let y = Math.max(0, b.y0 - 2); y <= Math.min(h - 1, b.y1 + 2); y++) {
      for (let x = Math.max(0, b.x0 - 2); x <= Math.min(w - 1, b.x1 + 2); x++) {
        if (label[y * w + x] === main.id) return false
      }
    }
    return true
  }
  const cx = w * 0.3, cy = h * 0.3
  return blobs.some((b) => {
    if (b.id === main.id || b.area < n * 0.0005 || b.area > n * 0.04) return false
    const inCorner = (b.x1 < cx || b.x0 > w - cx) && (b.y1 < cy || b.y0 > h - cy)
    return inCorner && apart(b)
  })
}

/** Per-channel white-balance multiplier for plain off-white studio backdrops (capped at 1.14x). */
export function whiteGain(bg: Rgb, plain: boolean): Rgb | null {
  if (!plain || bg.some((c) => c < 0xe0)) return null
  if (bg.every((c) => c >= 0xfd)) return null
  return bg.map((c) => Math.min(1.14, 255 / Math.max(1, c))) as Rgb
}

/** Ratio of fine detail (1px gradient) to medium detail (2px gradient) across a grayscale buffer. */
export function sharpnessOf(gray: Uint8Array, w: number, h: number): number {
  let fine = 0, med = 0
  for (let y = 2; y < h - 2; y++) {
    for (let x = 2; x < w - 2; x++) {
      const i = y * w + x
      fine += Math.abs(gray[i + 1]! - gray[i - 1]!) + Math.abs(gray[i + w]! - gray[i - w]!)
      med += Math.abs(gray[i + 2]! - gray[i - 2]!) + Math.abs(gray[i + 2 * w]! - gray[i - 2 * w]!)
    }
  }
  return med === 0 ? 0 : Math.round((fine / med) * 100) / 100
}

export function analyzeRgb(rgb: Uint8Array, w: number, h: number): PhotoLook {
  const { bg, plain } = borderOf(rgb, w, h)
  const badge = plain && cornerBadge(rgb, w, h, bg)
  const gray = new Uint8Array(w * h)
  for (let k = 0; k < w * h; k++) {
    gray[k] = Math.round(rgb[k * 3]! * 0.299 + rgb[k * 3 + 1]! * 0.587 + rgb[k * 3 + 2]! * 0.114)
  }
  return { bg: hex(bg), plain, badge, sharp: sharpnessOf(gray, w, h) }
}

export const heroWorthy = (width: number, look: PhotoLook): boolean =>
  look.plain && !look.badge && width >= HERO_MIN_WIDTH && look.sharp >= HERO_MIN_SHARP
