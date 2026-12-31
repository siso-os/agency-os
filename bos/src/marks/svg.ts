// One mark as a file of its own, for a page, a letter or a slide that has no React and no look: `node bos/bin/mark.mjs till --colour '#6b3fd4' > till.svg`.
import { DRAWN, type Go, type Part } from './drawn.ts'

export interface SvgColours { /** The line and what is solid. */ colour: string; /** What it stands on. */ ground?: string }
const moves = ({ x = 0, y = 0, turn = 0, wide = 1, tall = 1, at = [24, 24] }: Go) => `transform-origin:${at[0]}px ${at[1]}px;--go:translate(${x}px,${y}px) rotate(${turn}deg) scale(${wide},${tall})`
export function markSvg(name: keyof typeof DRAWN, { colour, ground = '#fff' }: SvgColours, size = 48): string {
  const light = `color-mix(in oklab,${colour} 52%,white)`, tone = `color-mix(in oklab,${colour} 18%,${ground})`
  const wears: Record<Part[0], string> = { body: `fill="${tone}"`, wash: `fill="${tone}" stroke="none"`, line: '', fine: '', solid: `fill="${colour}"`, point: `fill="${light}" stroke="${light}"`, light: `stroke="${light}"`, cut: `stroke="${ground}"`, hole: `fill="${ground}" stroke="none"`, gap: `fill="${ground}" stroke="${ground}" stroke-width="6"` }
  const drawn: readonly Part[] = DRAWN[name], moving = drawn.some(([, , go]) => go && !go.write)
  const css = moving ? `<style>@media(prefers-reduced-motion:no-preference){.g{transition:transform .3s}svg:hover .g{transform:var(--go)}}</style>` : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="${size}" height="${size}" fill="none" stroke="${colour}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${css}${drawn.map(([ink, d, go]) => `<path d="${d}"${wears[ink] ? ` ${wears[ink]}` : ''}${go && !go.write ? ` class="g" style="${moves(go)}"` : ''}/>`).join('')}</svg>`
}
