// origin: siso build. The rules of a table's column filters, with no screen in them: which kind of filter a
// column gets (words to find, values to pick, a range of numbers, a range of dates), whether a row passes it, and how
// an active filter reads in one short line. Kept apart from the drawing so a test can ask every rule on its own.
import { matches } from '@siso-blocks/ui'
import type { ColumnFilterState } from './table-memory.ts'

export type FilterKind = 'text' | 'select' | 'number' | 'date'
export type Cell = string | number | null | undefined

/** A select filter lists at most this many different values; a column with more is searched by words instead. */
export const MAX_CHOICES = 12
/** Under this many rows a table is read at a glance; the filter bar shows only when something is filtered already. */
export const MIN_ROWS_FOR_FILTERS = 6
/** What a select filter calls an empty cell. */
export const BLANK = ''

/** A number from a cell or from what a person typed: "1.200.000", "1 200 000 đ", "12,5", "-3". null when it is not one. */
export function parseNumber(v: Cell): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (typeof v !== 'string') return null
  const s = v.replace(/[\s₫đ]|VND|vnd/g, '')
  if (!/^-?[\d.,]+$/.test(s) || !/\d/.test(s)) return null
  // "1.200.000" or "1,200,000": groups of three are thousands, not decimals ("0.500" stays a decimal).
  const n = /^-?[1-9]\d{0,2}([.,]\d{3})+$/.test(s) ? s.replace(/[.,]/g, '') : s.replace(',', '.')
  const out = Number(n)
  return Number.isFinite(out) ? out : null
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}([T ]|$)/

/** The kind of filter a column gets from what its cells hold; `forced` is the page's own choice. */
export function filterKind(values: readonly Cell[], numeric: boolean | undefined, forced?: FilterKind): FilterKind {
  if (forced) return forced
  const filled = values.filter((v) => v != null && v !== '')
  if (!filled.length) return 'text'
  if (filled.every((v) => typeof v === 'number')) return 'number'
  if (numeric && filled.every((v) => parseNumber(v) != null)) return 'number'
  if (filled.every((v) => typeof v === 'string' && ISO_DAY.test(v))) return 'date'
  const distinct = new Set(filled.map(String))
  // A few values that repeat (a state, a brand, a supplier) are picked; names and codes that rarely repeat are searched.
  return distinct.size >= 2 && distinct.size <= MAX_CHOICES && filled.length >= distinct.size * 2 ? 'select' : 'text'
}

export const isActive = (f: ColumnFilterState | undefined): boolean =>
  !!f && (!!f.text?.trim() || !!f.pick?.length || !!f.min?.trim() || !!f.max?.trim())

/** True when `value` passes the filter `f` of kind `kind`. A filter that is not set lets everything through. */
export function passes(f: ColumnFilterState, kind: FilterKind, value: Cell): boolean {
  if (kind === 'text') return !f.text?.trim() || matches(f.text, value)
  if (kind === 'select') return !f.pick?.length || f.pick.includes(value == null ? BLANK : String(value))
  if (kind === 'number') {
    const lo = parseNumber(f.min ?? ''), hi = parseNumber(f.max ?? '')
    if (lo == null && hi == null) return true
    const n = parseNumber(value)
    return n != null && (lo == null || n >= lo) && (hi == null || n <= hi)
  }
  const lo = f.min?.trim(), hi = f.max?.trim()
  if (!lo && !hi) return true
  const day = typeof value === 'string' && ISO_DAY.test(value) ? value.slice(0, 10) : null
  return day != null && (!lo || day >= lo) && (!hi || day <= hi)
}

/** The distinct values of a column with how many rows hold each, the empty one last. */
export function choices(values: readonly Cell[]): { value: string; count: number }[] {
  const count = new Map<string, number>()
  for (const v of values) { const k = v == null ? BLANK : String(v); count.set(k, (count.get(k) ?? 0) + 1) }
  const collator = new Intl.Collator('vi', { numeric: true, sensitivity: 'base' })
  return [...count].map(([value, n]) => ({ value, count: n }))
    .sort((a, b) => (a.value === BLANK ? 1 : b.value === BLANK ? -1 : collator.compare(a.value, b.value)))
}

/** One short line for an active filter, for its chip: `words`, `a, b`, `từ 5`, `đến 9`, `từ 5 đến 9`. */
export function describe(f: ColumnFilterState, kind: FilterKind, words: { from: string; to: string; blank: string }): string {
  if (kind === 'text') return `“${f.text?.trim() ?? ''}”`
  if (kind === 'select') return (f.pick ?? []).map((v) => v || words.blank).join(', ')
  const lo = f.min?.trim(), hi = f.max?.trim()
  return [lo ? `${words.from} ${lo}` : '', hi ? `${words.to} ${hi}` : ''].filter(Boolean).join(' ')
}
