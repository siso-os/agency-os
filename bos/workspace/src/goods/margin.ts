// Category minimum margin floors over buying cost and provisional price math (`goods/` + `supply/`).
// Pure helpers — no server imports, safe for both browser and server.
import { minorDigits } from '@siso-blocks/bos'
import { fold } from '../base/fold.ts'
import type { House, Row, Table } from '../base/model.ts'
import type { MarginFloors } from './kind.ts'

export const DEFAULT_MARGIN_FLOOR_PCT = 15
export const DEFAULT_OVERDUE_DAYS = 3
export const MAX_MARGIN_FLOOR_PCT = 500

export interface ResolvedMarginFloor {
  pct: number
  source: 'product' | 'category' | 'default'
  categoryId?: string
  categoryLabel?: string
}

export interface MarginCheck {
  kind: 'ok' | 'low_margin' | 'below_cost' | 'no_cost'
  floorPct: number
  /** Actual markup % over buying cost, rounded to 1 decimal place. */
  actualPct?: number
}

const cleanPct = (n: unknown, fallback: number): number =>
  typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= MAX_MARGIN_FLOOR_PCT ? Math.round(n * 10) / 10 : fallback

export function marginFloorsOf(house: Pick<House, 'marginFloors'> | undefined): Required<Omit<MarginFloors, 'warns'>> {
  const raw = house?.marginFloors
  const byCategory: Record<string, number> = {}
  if (raw?.byCategory && typeof raw.byCategory === 'object') {
    for (const [k, v] of Object.entries(raw.byCategory)) {
      const key = k.trim()
      if (key && typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= MAX_MARGIN_FLOOR_PCT) {
        byCategory[key] = Math.round(v * 10) / 10
      }
    }
  }
  const overdueDays = typeof raw?.overdueDays === 'number' && Number.isInteger(raw.overdueDays) && raw.overdueDays >= 1 && raw.overdueDays <= 90
    ? raw.overdueDays
    : DEFAULT_OVERDUE_DAYS
  return {
    defaultPct: cleanPct(raw?.defaultPct, DEFAULT_MARGIN_FLOOR_PCT),
    byCategory,
    overdueDays,
  }
}

export function categoryOf(table: Table, row: Row): { id?: string; label?: string } {
  const fieldId = table.sell?.group
  if (!fieldId) return {}
  const field = table.fields.find((f) => f.id === fieldId)
  if (!field) return {}
  const raw = row.values[fieldId]
  if (raw === undefined || raw === null || raw === '') return {}
  const value = String(Array.isArray(raw) ? raw[0] ?? '' : raw).trim()
  if (!value) return {}
  if (field.type === 'choice') {
    const opt = field.options?.find((o) => o.id === value || fold(o.label) === fold(value))
    if (opt) return { id: opt.id, label: opt.label }
  }
  return { id: value, label: value }
}

/** Resolve the lowest allowed markup % over buying cost: product override -> category setting -> house default. */
export function marginFloorFor(house: Pick<House, 'marginFloors'> | undefined, table: Table, row: Row): ResolvedMarginFloor {
  const floors = marginFloorsOf(house)
  const cat = categoryOf(table, row)
  if (typeof row.marginFloorPct === 'number' && Number.isFinite(row.marginFloorPct) && row.marginFloorPct >= 0 && row.marginFloorPct <= MAX_MARGIN_FLOOR_PCT) {
    return { pct: Math.round(row.marginFloorPct * 10) / 10, source: 'product', ...(cat.id ? { categoryId: cat.id } : {}), ...(cat.label ? { categoryLabel: cat.label } : {}) }
  }
  if (cat.id || cat.label) {
    if (cat.id && cat.id in floors.byCategory) {
      return { pct: floors.byCategory[cat.id]!, source: 'category', categoryId: cat.id, ...(cat.label ? { categoryLabel: cat.label } : {}) }
    }
    const foldedId = cat.id ? fold(cat.id) : ''
    const foldedLabel = cat.label ? fold(cat.label) : ''
    for (const [k, v] of Object.entries(floors.byCategory)) {
      const fk = fold(k)
      if ((foldedId && fk === foldedId) || (foldedLabel && fk === foldedLabel)) {
        return { pct: v, source: 'category', ...(cat.id ? { categoryId: cat.id } : {}), ...(cat.label ? { categoryLabel: cat.label } : {}) }
      }
    }
  }
  return { pct: floors.defaultPct, source: 'default', ...(cat.id ? { categoryId: cat.id } : {}), ...(cat.label ? { categoryLabel: cat.label } : {}) }
}

/** Provisional selling price computed from buying cost + minimum margin %, rounded UP (never below cost). */
export function provisionalPrice(costCents: number | undefined, floorPct: number, currency: string): number | undefined {
  if (costCents === undefined || !Number.isSafeInteger(costCents) || costCents <= 0) return undefined
  const bps = BigInt(Math.round(Math.max(0, floorPct) * 100))
  // Exact ceiling of cost * (10000 + bps) / 10000
  const num = BigInt(costCents) * (10_000n + bps)
  const minMinor = Number((num + 9_999n) / 10_000n)
  const step = minorDigits(currency) === 0 ? (minMinor >= 1000 ? 1000 : 1) : (minMinor >= 100 ? 100 : 1)
  if (step === 1) return minMinor
  const rem = minMinor % step
  return rem === 0 ? minMinor : minMinor + (step - rem)
}

/** Check a candidate selling price against buying cost and the resolved category minimum markup %. */
export function marginCheck(sellCents: number, costCents: number | undefined, floorPct: number): MarginCheck {
  if (costCents === undefined || !Number.isSafeInteger(costCents) || costCents <= 0) {
    return { kind: 'no_cost', floorPct }
  }
  const actualPct = Math.round(((sellCents - costCents) * 1000) / costCents) / 10
  if (sellCents < costCents) return { kind: 'below_cost', floorPct, actualPct }
  const bps = BigInt(Math.round(Math.max(0, floorPct) * 100))
  if (BigInt(sellCents - costCents) * 10_000n < bps * BigInt(costCents)) {
    return { kind: 'low_margin', floorPct, actualPct }
  }
  return { kind: 'ok', floorPct, actualPct }
}
