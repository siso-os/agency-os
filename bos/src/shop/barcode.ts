// origin: local:packages/ui/ours/price-label/barcode.ts, sheets.ts & barcode-input/scan.ts (ported & combined).
// Code 128 B/C auto-switch (ISO/IEC 15417), EAN-13 (ISO/IEC 15420), keyboard scanner burst detection, and label sheet layouts.

/** Bar and space widths (modules) for Code 128 values 0..106; 103-105 start A/B/C, 106 stop. */
export const CODE128: readonly string[] = (
  '212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 '
  + '123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 '
  + '131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 '
  + '311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 '
  + '142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 '
  + '111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112'
).split(' ')

const START_B = 104, START_C = 105, CODE_B = 100, CODE_C = 99, STOP = 106

/** Code 128 values for printable ASCII: switches to set C for digit runs (4+ at edges, 6+ inside), set B otherwise. */
export function code128Values(text: string): number[] {
  if (!/^[\x20-\x7e]+$/.test(text)) throw new RangeError('code128: printable ASCII only')
  const digitsAt = (i: number) => { let n = 0; while (i + n < text.length && /\d/.test(text[i + n]!)) n++; return n }
  const vals: number[] = []
  let set: 'B' | 'C' | null = null
  let i = 0
  while (i < text.length) {
    const run = digitsAt(i)
    const atEdge = i === 0 || i + run === text.length
    const useC = run >= (atEdge ? 4 : 6)
    if (useC) {
      if (run % 2 && i === 0) {
        vals.push(START_B); set = 'B'
        vals.push(text.charCodeAt(i) - 32); i++
      }
      const n = digitsAt(i) - (digitsAt(i) % 2)
      if (set !== 'C') { vals.push(set === null ? START_C : CODE_C); set = 'C' }
      for (let k = 0; k < n; k += 2) vals.push(Number(text.slice(i + k, i + k + 2)))
      i += n
    } else {
      if (set !== 'B') { vals.push(set === null ? START_B : CODE_B); set = 'B' }
      vals.push(text.charCodeAt(i) - 32); i++
    }
  }
  const check = vals.reduce((s, v, k) => s + v * (k === 0 ? 1 : k), 0) % 103
  return [...vals, check, STOP]
}

/** The module pattern ('1' bar, '0' space) of Code 128 values, without quiet zone. */
export function code128Modules(text: string): string {
  return code128Values(text).map((v) => CODE128[v]!.split('').map((w, k) => (k % 2 ? '0' : '1').repeat(+w)).join('')).join('')
}

const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011']
const G = L.map((c) => [...c].map((b) => (b === '0' ? '1' : '0')).reverse().join(''))
const R = L.map((c) => [...c].map((b) => (b === '0' ? '1' : '0')).join(''))
const PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL']

/** The EAN-13 check digit for 12 digits. */
export function ean13Check(d12: string): number {
  const s = [...d12].reduce((acc, c, i) => acc + Number(c) * (i % 2 ? 3 : 1), 0)
  return (10 - (s % 10)) % 10
}

/** The 95-module EAN-13 pattern; 12 digits receive their check digit, 13 must match the check digit. */
export function ean13Modules(code: string): string {
  if (!/^\d{12,13}$/.test(code)) throw new RangeError('ean13: 12 or 13 digits')
  const full = code.length === 12 ? code + ean13Check(code) : code
  if (Number(full[12]) !== ean13Check(full.slice(0, 12))) throw new RangeError('ean13: wrong check digit')
  const p = PARITY[Number(full[0])]!
  const left = [...full.slice(1, 7)].map((c, i) => (p[i] === 'L' ? L : G)[Number(c)]!).join('')
  const right = [...full.slice(7)].map((c) => R[Number(c)]!).join('')
  return '101' + left + '01010' + right + '101'
}

export type Symbology = 'ean13' | 'code128'

/** EAN-13 for a valid 12- or 13-digit GTIN, Code 128 for everything else. */
export function pickSymbology(code: string): Symbology {
  if (/^\d{12}$/.test(code)) return 'ean13'
  return /^\d{13}$/.test(code) && Number(code[12]) === ean13Check(code.slice(0, 12)) ? 'ean13' : 'code128'
}

/** Bars as [x, width] runs in modules, for crisp SVG path drawing. */
export function runs(modules: string): [number, number][] {
  const out: [number, number][] = []
  for (let i = 0; i < modules.length;) {
    if (modules[i] === '1') { let j = i; while (modules[j] === '1') j++; out.push([i, j - i]); i = j } else i++
  }
  return out
}

// ---- Keyboard barcode scanner burst detection ------------------------------------------------------------------------

export interface ScanOptions { gapMs?: number; minLength?: number; enders?: readonly string[] }
export const SCAN_DEFAULTS = { gapMs: 35, minLength: 4, enders: ['Enter', 'Tab'] } as const
export interface ScanState { buf: string; last: number }
export const emptyScan = (): ScanState => ({ buf: '', last: -Infinity })

/** Feed one key event; returns the next state and, when a fast burst ends with Enter/Tab, the scanned code. */
export function feedKey(s: ScanState, key: string, at: number, o: ScanOptions = {}): { state: ScanState; code?: string } {
  const gap = o.gapMs ?? SCAN_DEFAULTS.gapMs
  const min = o.minLength ?? SCAN_DEFAULTS.minLength
  const enders = o.enders ?? SCAN_DEFAULTS.enders
  const fresh = at - s.last <= gap
  if (enders.includes(key)) {
    const code = s.buf
    return { state: emptyScan(), ...(fresh && code.length >= min ? { code } : {}) }
  }
  if (key.length !== 1) return { state: s }
  return { state: { buf: (fresh ? s.buf : '') + key, last: at } }
}

export const normaliseCode = (raw: string): string => raw.trim().replace(/[\s-]+/g, '').toUpperCase()

/** GTIN check digit (EAN-8, UPC-A, EAN-13, GTIN-14). Non-GTIN codes return null. */
export function checkGtin(code: string): boolean | null {
  if (!/^\d{8}$|^\d{12,14}$/.test(code)) return null
  const d = code.split('').map(Number)
  const check = d.pop()!
  const sum = d.reverse().reduce((s, n, i) => s + n * (i % 2 === 0 ? 3 : 1), 0)
  return (10 - (sum % 10)) % 10 === check
}

export function lookupCode<T extends { barcode?: string; sku?: string }>(items: readonly T[], code: string): T | undefined {
  const c = normaliseCode(code)
  if (!c) return undefined
  return items.find((i) => i.barcode && normaliseCode(i.barcode) === c) ?? items.find((i) => i.sku && normaliseCode(i.sku) === c)
}

// ---- Label sheet layouts ---------------------------------------------------------------------------------------------

export interface LabelStock {
  id: string
  label: string
  paper: 'A4' | 'roll'
  cols: number
  rows: number
  w: number
  h: number
  top: number
  left: number
  gapX: number
  gapY: number
}

export const LABEL_STOCKS: readonly LabelStock[] = [
  { id: 'a4-3x8', label: 'A4 · 3 × 8 (70 × 37 mm)', paper: 'A4', cols: 3, rows: 8, w: 70, h: 37, top: 0.5, left: 0, gapX: 0, gapY: 0 },
  { id: 'a4-3x7', label: 'A4 · 3 × 7 (63.5 × 38.1 mm)', paper: 'A4', cols: 3, rows: 7, w: 63.5, h: 38.1, top: 15.15, left: 7.2, gapX: 2.5, gapY: 0 },
  { id: 'a4-5x13', label: 'A4 · 5 × 13 (38.1 × 21.2 mm)', paper: 'A4', cols: 5, rows: 13, w: 38.1, h: 21.2, top: 10.7, left: 4.75, gapX: 2.5, gapY: 0 },
  { id: 'roll-50x30', label: '50 × 30 mm', paper: 'roll', cols: 1, rows: 1, w: 50, h: 30, top: 0, left: 0, gapX: 0, gapY: 0 },
  { id: 'roll-40x30', label: '40 × 30 mm', paper: 'roll', cols: 1, rows: 1, w: 40, h: 30, top: 0, left: 0, gapX: 0, gapY: 0 },
]

export const stockById = (id: string, list: readonly LabelStock[] = LABEL_STOCKS): LabelStock => list.find((s) => s.id === id) ?? list[0]!

/** The @page rule for a label stock. */
export function sheetPageCss(s: LabelStock): string {
  return s.paper === 'A4' ? '@page{size:A4;margin:0}' : `@page{size:${s.w}mm ${s.h}mm;margin:0}`
}

/** Page-by-page label positions in mm; `skip` skips already-peeled labels on the first A4 sheet. */
export function layoutLabels<T>(items: readonly T[], s: LabelStock, skip = 0): { x: number; y: number; item: T | null }[][] {
  const per = s.cols * s.rows
  const first = s.paper === 'A4' ? Math.min(Math.max(0, Math.floor(skip)), per - 1) : 0
  const slots: (T | null)[] = [...Array(first).fill(null), ...items]
  const pages: { x: number; y: number; item: T | null }[][] = []
  for (let i = 0; i < slots.length; i += per) {
    pages.push(slots.slice(i, i + per).map((item, k) => ({
      x: s.left + (k % s.cols) * (s.w + s.gapX),
      y: s.top + Math.floor(k / s.cols) * (s.h + s.gapY),
      item,
    })))
  }
  return pages
}

/** Repeat each label item by its `copies` count (default 1). */
export function expandCopies<T extends { copies?: number }>(items: readonly T[]): T[] {
  return items.flatMap((it) => Array(Math.max(0, Math.floor(it.copies ?? 1))).fill(it))
}
