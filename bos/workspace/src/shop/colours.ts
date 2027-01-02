// origin: siso build. Pure colour detection and swatch lookup for the web storefront (cycle-free, canonical Vietnamese folding).
import { fold } from '../base/fold.ts'
import type { Product } from './goods.ts'

export interface ColourSwatch {
  hex: string
  light?: true
}

const COLOUR_FIELD_NAMES = new Set(['colour', 'color', 'mau', 'mau sac', 'mausac', 'tone', 'shade', 'finish'])

/** True when a table column name represents a product colour axis (EN or VI). */
export function isColourFieldName(name: string): boolean {
  const clean = fold(name).trim()
  if (!clean) return false
  if (COLOUR_FIELD_NAMES.has(clean)) return true
  return /\b(?:colour|color|mau sac|mau)\b/.test(clean)
}

/** Ordered longest-match first so multi-word Vietnamese and English colour names resolve accurately. */
const SWATCHES: readonly (readonly [string, ColourSwatch])[] = [
  ['xanh duong dam', { hex: '#1b365d' }],
  ['xanh duong nhat', { hex: '#7fb3d5' }],
  ['xanh nuoc bien', { hex: '#2874a6' }],
  ['xanh la dam', { hex: '#1e5631' }],
  ['xanh la nhat', { hex: '#7dcea0' }],
  ['xanh la cay', { hex: '#2e8b57' }],
  ['xanh co vit', { hex: '#006d77' }],
  ['xanh duong', { hex: '#2563eb' }],
  ['xanh ngoc', { hex: '#2a9d8f' }],
  ['xanh reu', { hex: '#4a5d23' }],
  ['xanh dam', { hex: '#1e3a5f' }],
  ['xanh den', { hex: '#172554' }],
  ['xanh lam', { hex: '#1d4ed8' }],
  ['xanh nhat', { hex: '#60a5fa' }],
  ['xanh la', { hex: '#2e8b57' }],
  ['navy blue', { hex: '#1e3a5f' }],
  ['dark blue', { hex: '#1e3a5f' }],
  ['light blue', { hex: '#7fb3d5' }],
  ['sky blue', { hex: '#38bdf8' }],
  ['dark green', { hex: '#1e5631' }],
  ['olive green', { hex: '#556b2f' }],
  ['dark grey', { hex: '#4b5563' }],
  ['dark gray', { hex: '#4b5563' }],
  ['light grey', { hex: '#d1d5db', light: true }],
  ['light gray', { hex: '#d1d5db', light: true }],
  ['off white', { hex: '#f5f2eb', light: true }],
  ['trang sua', { hex: '#f5f2eb', light: true }],
  ['trang nga', { hex: '#f7f3e8', light: true }],
  ['xam dam', { hex: '#4b5563' }],
  ['xam nhat', { hex: '#d1d5db', light: true }],
  ['vang dong', { hex: '#b8860b' }],
  ['vang nhat', { hex: '#fde68a', light: true }],
  ['hong nhat', { hex: '#f9a8d4', light: true }],
  ['hong phan', { hex: '#f9a8d4', light: true }],
  ['nau dam', { hex: '#5c3a21' }],
  ['nau nhat', { hex: '#b08968' }],
  ['do do', { hex: '#7f1d1d' }],
  ['do dam', { hex: '#991b1b' }],
  ['go soi', { hex: '#c8a165' }],
  ['oc cho', { hex: '#5c4033' }],
  ['bac ha', { hex: '#98d8c8', light: true }],
  ['san ho', { hex: '#f87171' }],
  ['black', { hex: '#1c1917' }],
  ['den', { hex: '#1c1917' }],
  ['white', { hex: '#fafaf9', light: true }],
  ['trang', { hex: '#fafaf9', light: true }],
  ['cream', { hex: '#f3ead8', light: true }],
  ['kem', { hex: '#f3ead8', light: true }],
  ['ivory', { hex: '#f7f3e8', light: true }],
  ['nga', { hex: '#f7f3e8', light: true }],
  ['beige', { hex: '#d8cbb8', light: true }],
  ['be', { hex: '#d8cbb8', light: true }],
  ['sand', { hex: '#d6c1a3', light: true }],
  ['cat', { hex: '#d6c1a3', light: true }],
  ['navy', { hex: '#1e3a5f' }],
  ['marine', { hex: '#1e3a5f' }],
  ['red', { hex: '#c62828' }],
  ['do', { hex: '#c62828' }],
  ['burgundy', { hex: '#7f1d1d' }],
  ['wine', { hex: '#722f37' }],
  ['coral', { hex: '#f06449' }],
  ['blue', { hex: '#2563eb' }],
  ['green', { hex: '#2e7d32' }],
  ['olive', { hex: '#556b2f' }],
  ['reu', { hex: '#556b2f' }],
  ['teal', { hex: '#0d9488' }],
  ['mint', { hex: '#86efac', light: true }],
  ['xanh', { hex: '#2563eb' }],
  ['grey', { hex: '#78716c' }],
  ['gray', { hex: '#78716c' }],
  ['xam', { hex: '#78716c' }],
  ['ghi', { hex: '#8c8c8c' }],
  ['charcoal', { hex: '#374151' }],
  ['than', { hex: '#374151' }],
  ['silver', { hex: '#cbd5e1', light: true }],
  ['bac', { hex: '#cbd5e1', light: true }],
  ['brown', { hex: '#7c4a2d' }],
  ['nau', { hex: '#7c4a2d' }],
  ['oak', { hex: '#c8a165' }],
  ['walnut', { hex: '#5c4033' }],
  ['wood', { hex: '#b68b58' }],
  ['go', { hex: '#b68b58' }],
  ['khaki', { hex: '#bdb76b' }],
  ['pink', { hex: '#ec4899' }],
  ['hong', { hex: '#ec4899' }],
  ['yellow', { hex: '#eab308', light: true }],
  ['vang', { hex: '#eab308', light: true }],
  ['gold', { hex: '#ca8a04' }],
  ['orange', { hex: '#ea580c' }],
  ['cam', { hex: '#ea580c' }],
  ['purple', { hex: '#7c3aed' }],
  ['violet', { hex: '#7c3aed' }],
  ['tim', { hex: '#7c3aed' }],
  ['copper', { hex: '#b87333' }],
  ['bronze', { hex: '#8c5a2b' }],
  ['dong', { hex: '#b87333' }],
]

/** Resolve a visual swatch for an English or Vietnamese colour label. */
export function swatchForColour(label: string): ColourSwatch | undefined {
  const clean = fold(label).replace(/[^a-z0-9]+/g, ' ').trim()
  if (!clean) return undefined
  for (const [key, swatch] of SWATCHES) {
    if (clean === key) return swatch
  }
  const tokens = new Set(clean.split(' '))
  for (const [key, swatch] of SWATCHES) {
    if (key.includes(' ')) {
      if (clean.includes(key)) return swatch
    } else if (tokens.has(key)) {
      return swatch
    }
  }
  return undefined
}

/** True when a product is a multi-colour family where each variant maps to a distinct colour value. */
export function isColourFamily(p: Pick<Product, 'variants' | 'colourAxis'>): boolean {
  if (!p.colourAxis || p.variants.length < 2) return false
  const seen = new Set<string>()
  for (const v of p.variants) {
    const key = fold(v.colour ?? '').trim()
    if (!key || seen.has(key)) return false
    seen.add(key)
  }
  return seen.size > 1
}
