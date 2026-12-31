// origin: siso build
// Shared live CSS token palette sampler for WebGL grounds.
import type { ShaderPalette } from './types.ts'

type ColorSampler = (el: HTMLElement, expr: string) => [number, number, number]
let cachedSampler: ColorSampler | null | undefined

function getColorSampler(): ColorSampler | null {
  if (cachedSampler !== undefined) return cachedSampler
  const probeCanvas = document.createElement('canvas')
  probeCanvas.width = 1
  probeCanvas.height = 1
  const pCtx = probeCanvas.getContext('2d', { willReadFrequently: true })
  if (!pCtx) {
    cachedSampler = null
    return null
  }
  const probeEl = document.createElement('span')
  probeEl.style.cssText = 'position:absolute;inline-size:0;block-size:0;overflow:hidden;pointer-events:none;visibility:hidden'

  cachedSampler = (el: HTMLElement, expr: string): [number, number, number] => {
    el.appendChild(probeEl)
    probeEl.style.color = ''
    probeEl.style.color = expr
    const resolved = getComputedStyle(probeEl).color
    probeEl.remove()
    pCtx.clearRect(0, 0, 1, 1)
    pCtx.fillStyle = resolved
    pCtx.fillRect(0, 0, 1, 1)
    const data = pCtx.getImageData(0, 0, 1, 1).data
    return [data[0]! / 255, data[1]! / 255, data[2]! / 255]
  }
  return cachedSampler
}

export function readGroundPalette(el: HTMLElement): ShaderPalette {
  const sample = getColorSampler()
  if (!sample) {
    return {
      surface: [0.98, 0.98, 0.99],
      canvas: [0.95, 0.96, 0.97],
      sunken: [0.92, 0.93, 0.95],
      action: [0.22, 0.36, 0.78],
      actionSoft: [0.89, 0.92, 0.98],
      actionDeep: [0.11, 0.14, 0.24],
      ink: [0.11, 0.13, 0.16],
      muted: [0.36, 0.4, 0.46],
      line: [0.88, 0.9, 0.92],
      gold: [0.78, 0.65, 0.36],
      isDark: 0,
    }
  }
  const surface = sample(el, 'var(--sys-surface)')
  const lum = 0.2126 * surface[0] + 0.7152 * surface[1] + 0.0722 * surface[2]
  return {
    surface,
    canvas: sample(el, 'var(--sys-canvas)'),
    sunken: sample(el, 'var(--sys-surface-sunken)'),
    action: sample(el, 'var(--sys-action)'),
    actionSoft: sample(el, 'color-mix(in oklab, var(--sys-action) 20%, var(--sys-surface))'),
    actionDeep: sample(el, 'color-mix(in oklab, oklch(from var(--sys-action) min(l, .46) calc(c * .95) h) 70%, var(--sys-shade))'),
    ink: sample(el, 'var(--sys-ink)'),
    muted: sample(el, 'var(--sys-ink-muted)'),
    line: sample(el, 'var(--sys-line-strong)'),
    gold: sample(el, 'var(--metal-gold, var(--sys-warn))'),
    isDark: lum < 0.45 ? 1 : 0,
  }
}
