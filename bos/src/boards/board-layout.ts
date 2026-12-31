// origin: siso build (12-column adaptive packing & merge-safe layout engine, written clean for @siso-blocks/bos).
// Plain-object layout state, merge-safe registry reconciliation, and 12-column adaptive packing.
import type { ReactNode } from 'react'
import type { BosStatus } from '../core/types.ts'

export type BoardWidgetSize = 'S' | 'M' | 'L' | 'tall'
export type BoardWidgetShape = 'compact' | 'wide' | 'sheet'

export const BOARD_SIZE_SPANS: Record<BoardWidgetSize, number> = { S: 4, M: 6, L: 12, tall: 4 }
export const BOARD_SIZE_ROWS: Record<BoardWidgetSize, number> = { S: 1, M: 1, L: 1, tall: 2 }

export interface BoardWidgetContext {
  size: BoardWidgetSize
  span: number
  shape: BoardWidgetShape
  folded: boolean
  isPhone: boolean
}

export interface BoardWidgetDef {
  id: string
  title: string
  description?: string
  /** Optional small caption for source / refresh cadence. */
  source?: string
  /** Default size (S = 4 cols, M = 6 cols, L = 12 cols, tall = 4 cols x 2 rows). */
  size?: BoardWidgetSize
  /** Allowed sizes for the menu (defaults to ['S', 'M', 'L', 'tall']). */
  sizes?: readonly BoardWidgetSize[]
  /** Narrowest width in px at which the widget reads well before it changes shape / widens. */
  minWidth?: number
  /** Shown on a fresh layout (default true). */
  defaultOn?: boolean
  /** Cannot be hidden (default false). */
  locked?: boolean
  /** Can be folded to its title row (default true). */
  foldable?: boolean
  /** If set, widget is unavailable in the Add Gallery with this plain-language reason. */
  unavailable?: string
  /** Independent data state for this widget alone. */
  status?: BosStatus
  why?: string
  onRetry?: () => void
  /** Body renderer. Receives its resolved span, shape and fold state so it changes shape instead of squeezing. */
  render: (ctx: BoardWidgetContext) => ReactNode
  /** Optional small live preview renderer for the Add Gallery. Falls back to `render` in compact mode. */
  preview?: () => ReactNode
  /** Optional single control in the card header (e.g. a link or period switch). */
  action?: ReactNode
  /** Approximate body height in px for skeleton stability. */
  height?: number
}

/** Plain JSON-serialisable layout object for `value` / `onChange` and `store`. */
export interface BoardLayout {
  version: 1
  order: string[]
  hidden: string[]
  folded: string[]
  sizes: Partial<Record<string, BoardWidgetSize>>
}

/** Optional browser storage adapter. WidgetBoard never touches localStorage without a `store` prop. */
export interface BoardLayoutStore {
  read: () => unknown
  write: (layout: BoardLayout) => void
  clear?: () => void
}

/** Convenience helper to make a safe localStorage store for a caller-chosen key. */
export function localBoardStore(key: string): BoardLayoutStore {
  return {
    read: () => {
      try {
        if (typeof window === 'undefined') return null
        const raw = window.localStorage.getItem(key)
        return raw ? JSON.parse(raw) : null
      } catch {
        return null
      }
    },
    write: (layout) => {
      try {
        if (typeof window !== 'undefined') window.localStorage.setItem(key, JSON.stringify(layout))
      } catch {
        // private browsing or quota full: keep in memory only
      }
    },
    clear: () => {
      try {
        if (typeof window !== 'undefined') window.localStorage.removeItem(key)
      } catch {
        // ignore
      }
    },
  }
}

export function defaultBoardLayout(defs: readonly BoardWidgetDef[]): BoardLayout {
  return {
    version: 1,
    order: defs.map((d) => d.id),
    hidden: defs.filter((d) => d.defaultOn === false && !d.locked).map((d) => d.id),
    folded: [],
    sizes: {},
  }
}

/**
 * Reconciles a saved/external layout over the current registry:
 * - Unknown widget ids are dropped cleanly.
 * - Locked widgets are always shown.
 * - Newly added registry widgets are spliced back at their registry index, NEVER appended at the end or hidden silently.
 */
export function mergeBoardLayout(raw: unknown, defs: readonly BoardWidgetDef[]): BoardLayout {
  const base = defaultBoardLayout(defs)
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base
  const obj = raw as Record<string, unknown>
  const byId = new Map(defs.map((d) => [d.id, d]))
  const registryIds = defs.map((d) => d.id)

  const order: string[] = []
  const seen = new Set<string>()
  if (Array.isArray(obj.order)) {
    for (const id of obj.order) {
      if (typeof id === 'string' && byId.has(id) && !seen.has(id)) { order.push(id); seen.add(id) }
    }
  }
  // Splice every missing registry widget at its own registry index.
  registryIds.forEach((id, idx) => {
    if (!seen.has(id)) order.splice(Math.min(idx, order.length), 0, id)
  })

  const hidden = new Set<string>()
  if (Array.isArray(obj.hidden)) {
    for (const id of obj.hidden) {
      if (typeof id === 'string' && byId.has(id) && !byId.get(id)!.locked) hidden.add(id)
    }
  }
  // A brand-new widget (absent from the saved order) respects defaultOn and is never hidden silently by an older list.
  if (Array.isArray(obj.order)) {
    const savedSet = new Set(obj.order.filter((id): id is string => typeof id === 'string'))
    for (const d of defs) {
      if (!savedSet.has(d.id) && d.defaultOn === false && !d.locked) hidden.add(d.id)
    }
  }

  const folded = Array.isArray(obj.folded)
    ? [...new Set(obj.folded.filter((id): id is string => typeof id === 'string' && byId.has(id) && byId.get(id)!.foldable !== false))]
    : []

  const sizes: Partial<Record<string, BoardWidgetSize>> = {}
  if (obj.sizes && typeof obj.sizes === 'object' && !Array.isArray(obj.sizes)) {
    for (const [id, val] of Object.entries(obj.sizes as Record<string, unknown>)) {
      const def = byId.get(id)
      const allowed = def?.sizes ?? (['S', 'M', 'L', 'tall'] as const)
      if (def && (val === 'S' || val === 'M' || val === 'L' || val === 'tall') && allowed.includes(val)) sizes[id] = val
    }
  }

  return { version: 1, order, hidden: [...hidden], folded, sizes }
}

export interface PackedCell {
  id: string
  span: number
  rows: number
  shape: BoardWidgetShape
  /** True when the packer widened or reshaped this widget to honour its minWidth. */
  adapted: boolean
}

/** Determine reading shape from rendered pixel width and minWidth. */
export function widgetShapeFor(pxWidth: number, isPhone: boolean): BoardWidgetShape {
  if (isPhone || pxWidth < 460) return 'compact'
  if (pxWidth >= 760) return 'sheet'
  return 'wide'
}

/**
 * 12-column adaptive packer:
 * - Preserves reading order.
 * - Never squeezes a widget below its `minWidth`: borrows spare columns from wider row-mates first, then wraps.
 * - Supports `tall` (2 rows) reserving its columns into the following row when cards can stack beside it.
 */
export function packBoardLayout(
  ids: readonly string[],
  defs: readonly BoardWidgetDef[],
  sizes: Partial<Record<string, BoardWidgetSize>>,
  width: number,
  gap = 16,
): Record<string, PackedCell> {
  const byId = new Map(defs.map((d) => [d.id, d]))
  const isPhone = width > 0 && width <= 640
  const out: Record<string, PackedCell> = {}
  if (isPhone) {
    for (const id of ids) {
      out[id] = { id, span: 12, rows: 1, shape: 'compact', adapted: true }
    }
    return out
  }

  const colWidth = width > 0 ? (width - 11 * gap) / 12 : 0
  const spanPx = (span: number) => (colWidth > 0 ? span * colWidth + (span - 1) * gap : span * 90)
  const pref = (id: string) => {
    const def = byId.get(id)
    const size = sizes[id] ?? def?.size ?? 'M'
    return BOARD_SIZE_SPANS[size]
  }
  const rowsPref = (id: string) => {
    const def = byId.get(id)
    const size = sizes[id] ?? def?.size ?? 'M'
    return BOARD_SIZE_ROWS[size]
  }
  const minCols = (id: string) => {
    if (colWidth <= 0) return 1
    const def = byId.get(id)
    const px = def?.minWidth ?? 260
    return Math.min(12, Math.max(1, Math.ceil((px + gap) / (colWidth + gap))))
  }

  const settle = (row: string[], cap: number): string[] => {
    const carry: string[] = []
    while (row.length > 1 && row.reduce((sum, id) => sum + minCols(id), 0) > cap) carry.unshift(row.pop()!)
    const w = row.map((id) => Math.max(pref(id), minCols(id)))
    let over = w.reduce((sum, x) => sum + x, 0) - cap
    while (over > 0) {
      let best = -1
      let slack = 0
      w.forEach((val, i) => {
        const s = val - minCols(row[i]!)
        if (s > slack) { slack = s; best = i }
      })
      if (best === -1) break
      w[best]! -= 1
      over -= 1
    }
    if (over < 0 && row.length > 0) w[w.length - 1]! -= over
    row.forEach((id, i) => {
      const span = Math.min(cap, Math.max(1, w[i]!))
      const requested = pref(id)
      out[id] = { id, span, rows: 1, shape: widgetShapeFor(spanPx(span), false), adapted: span !== requested }
    })
    return carry
  }

  let tallIds: string[] = []
  const holdTall = (settled: readonly string[]) => {
    tallIds = settled.length > 1 ? settled.filter((id) => rowsPref(id) > 1 && (out[id]?.span ?? 12) < 12) : []
    for (const id of tallIds) out[id] = { ...out[id]!, rows: 2 }
    return tallIds.reduce((sum, id) => sum + (out[id]?.span ?? 0), 0)
  }
  const releaseTall = () => {
    for (const id of tallIds) if (out[id]) out[id] = { ...out[id]!, rows: 1 }
    tallIds = []
  }

  const queue = [...ids]
  let row: string[] = []
  let reserve = 0
  let used = 0

  while (queue.length > 0) {
    const id = queue.shift()!
    const p = pref(id)
    if (row.length === 0 && reserve > 0 && reserve + minCols(id) > 12) {
      releaseTall()
      reserve = 0
      used = 0
    }
    if (used + p > 12 && row.length > 0) {
      const settled = [...row]
      const carry = settle(row, 12 - reserve)
      queue.unshift(...carry, id)
      const kept = settled.filter((x) => !carry.includes(x))
      row = []
      reserve = reserve > 0 ? (tallIds = [], 0) : holdTall(kept)
      used = reserve
      continue
    }
    row.push(id)
    used += p
    if (used >= 12) {
      const settled = [...row]
      const carry = settle(row, 12 - reserve)
      const kept = settled.filter((x) => !carry.includes(x))
      row = []
      reserve = reserve > 0 ? (tallIds = [], 0) : holdTall(kept)
      used = reserve
      if (carry.length > 0) queue.unshift(...carry)
    }
  }

  if (row.length > 0) {
    const carry = settle(row, 12 - reserve)
    if (carry.length > 0) {
      Object.assign(out, packBoardLayout(carry, defs, sizes, width, gap))
    }
    if (reserve === 0) tallIds = []
  } else if (reserve > 0) {
    releaseTall()
  }

  return out
}

export function moveBoardItem(order: readonly string[], id: string, toIndex: number): string[] {
  const from = order.indexOf(id)
  if (from === -1) return [...order]
  const clamped = Math.max(0, Math.min(order.length - 1, toIndex))
  if (from === clamped) return [...order]
  const next = [...order]
  next.splice(from, 1)
  next.splice(clamped, 0, id)
  return next
}
