// origin: siso build. Luminance sampling and WCAG 4.5:1 scrim math for backdrop pictures.
import type { BackdropSide } from './types.ts'

export interface ScrimResult {
  /** Which ink side reads cleanly: 'dark' background takes light words, 'light' takes dark words. */
  side: BackdropSide
  /** Minimum extra veil opacity (0..0.92) needed to reach 4.5:1 body text contrast. */
  scrim: number
  /** Weighted relative luminance of the sampled region (0..1). */
  luminance: number
}

const TARGET_CONTRAST = 4.5
const DARK_INK_L = 0.015 // approx --sys-ink / near-black
const LIGHT_INK_L = 0.99 // approx --sys-sheen / near-white
const DARK_SCRIM_L = 0.01 // approx --sys-shade
const LIGHT_SCRIM_L = 0.99 // approx --sys-sheen

function toLinear(channel: number): number {
  const s = channel / 255
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
}

export function relativeLuminance(r: number, g: number, b: number): number {
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b)
}

export function contrastRatio(l1: number, l2: number): number {
  const hi = Math.max(l1, l2)
  const lo = Math.min(l1, l2)
  return (hi + 0.05) / (lo + 0.05)
}

/**
 * Computes the side ('light' | 'dark') and minimum scrim opacity to guarantee >= 4.5:1 contrast.
 * When `forcedSide` is provided, we keep it and compute just enough veil for that side.
 */
export function contrastScrim(
  avgLuminance: number,
  worstLuminance: number = avgLuminance,
  forcedSide?: BackdropSide,
): ScrimResult {
  const l = Math.min(1, Math.max(0, Number.isFinite(avgLuminance) ? avgLuminance : 0.5))
  const worst = Math.min(1, Math.max(0, Number.isFinite(worstLuminance) ? worstLuminance : l))

  const darkNeeded = (base: number): number => {
    const need = (LIGHT_INK_L + 0.05) / TARGET_CONTRAST - 0.05 // ~0.181
    if (base <= need) return 0
    return Math.min(0.92, Math.max(0, (base - need) / Math.max(0.01, base - DARK_SCRIM_L)))
  }

  const lightNeeded = (base: number): number => {
    const need = TARGET_CONTRAST * (DARK_INK_L + 0.05) - 0.05 // ~0.2425
    if (base >= need) return 0
    return Math.min(0.92, Math.max(0, (need - base) / Math.max(0.01, LIGHT_SCRIM_L - base)))
  }

  const side: BackdropSide = forcedSide ?? (l < 0.44 ? 'dark' : 'light')
  // Blend the mean with the challenging luminance (brightest spot on dark side, darkest on light side)
  // so busy photos still keep body words legible across the whole frame.
  const blended = side === 'dark' ? l * 0.45 + Math.max(l, worst) * 0.55 : l * 0.45 + Math.min(l, worst) * 0.55
  const raw = side === 'dark' ? darkNeeded(blended) : lightNeeded(blended)
  // Apply a subtle minimum veil (0.14) whenever contrast margin is tight.
  const scrim = raw > 0 ? Math.max(0.14, Math.ceil(raw * 100) / 100) : 0.08
  return { side, scrim, luminance: Math.round(l * 1000) / 1000 }
}

const sampleCache = new Map<string, ScrimResult>()

/**
 * Samples an already-loaded HTMLImageElement on a tiny 24x24 offscreen canvas.
 * Falls back gracefully on CORS-tainted images or headless environments without 2D canvas.
 */
export function sampleImageScrim(
  image: HTMLImageElement,
  focus: [number, number] = [0.5, 0.5],
  forcedSide?: BackdropSide,
): ScrimResult | null {
  const key = `${image.currentSrc || image.src}|${focus[0].toFixed(2)},${focus[1].toFixed(2)}|${forcedSide ?? ''}`
  const hit = sampleCache.get(key)
  if (hit) return hit
  if (typeof document === 'undefined' || !image.complete || !image.naturalWidth) return null

  try {
    const size = 24
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return null
    ctx.drawImage(image, 0, 0, size, size)
    const data = ctx.getImageData(0, 0, size, size).data
    const fx = focus[0] * (size - 1)
    const fy = focus[1] * (size - 1)

    let totalWeight = 0
    let weightedL = 0
    const samples: number[] = []
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = (y * size + x) * 4
        const alpha = (data[i + 3] ?? 255) / 255
        if (alpha < 0.05) continue
        const lum = relativeLuminance(data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0)
        // Slight focus bias without ignoring the outer band where text sits.
        const dist = Math.hypot((x - fx) / size, (y - fy) / size)
        const weight = alpha * (1 + Math.max(0, 0.8 - dist) * 0.6)
        weightedL += lum * weight
        totalWeight += weight
        samples.push(lum)
      }
    }
    if (!totalWeight || !samples.length) return null
    samples.sort((a, b) => a - b)
    const avg = weightedL / totalWeight
    const p80 = samples[Math.min(samples.length - 1, Math.floor(samples.length * 0.8))] ?? avg
    const p20 = samples[Math.min(samples.length - 1, Math.floor(samples.length * 0.2))] ?? avg
    const sideHint = forcedSide ?? (avg < 0.44 ? 'dark' : 'light')
    const result = contrastScrim(avg, sideHint === 'dark' ? p80 : p20, forcedSide)
    sampleCache.set(key, result)
    return result
  } catch {
    return null
  }
}

/** Safe fallback when an image cannot be sampled (e.g. CORS block or loading). */
export function fallbackScrim(side: BackdropSide = 'dark'): ScrimResult {
  return side === 'dark'
    ? { side: 'dark', scrim: 0.48, luminance: 0.22 }
    : { side: 'light', scrim: 0.52, luminance: 0.78 }
}
