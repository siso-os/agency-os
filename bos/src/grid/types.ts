// origin: siso build. Types for RecordGrid: column schema, edit rules, save patches, conflicts, grouping and bulk actions.
import type { ReactNode } from 'react'
import type { BosCommon } from '../core/types.ts'

export type GridColumnType =
  | 'text'
  | 'longText'
  | 'number'
  | 'money'
  | 'date'
  | 'choice'
  | 'multiChoice'
  | 'person'
  | 'boolean'
  | 'link'
  | 'calculated'

export type GridTone = 'neutral' | 'ok' | 'warn' | 'crit' | 'info' | 'action'

export interface GridChoiceOption {
  value: string
  label: string
  tone?: GridTone
}

export interface GridPerson {
  id: string
  name: string
  src?: string
}

export interface GridLinkValue {
  id: string
  label: string
  href?: string
}

/** Per-column edit rule: true = editable, false = locked, fn(row) => string locks with that reason. */
export type GridEditRule<T> = boolean | ((row: T) => boolean | string | null | undefined)

export interface GridColumn<T> {
  id: string
  header: string
  type: GridColumnType
  /** Default pixel width for this column (used by virtualizer and resize handle). */
  width?: number
  /** Minimum pixel width when dragging to resize. */
  minWidth?: number
  /** Read value from row; defaults to (row as Record<string, unknown>)[id]. */
  value?: (row: T) => unknown
  /** For `calculated` columns: compute a read-only display/numeric value from the row. */
  compute?: (row: T) => string | number | null | undefined
  /** For `choice` and `multiChoice` columns. */
  options?: GridChoiceOption[]
  /** For `person` columns: selectable people. */
  people?: GridPerson[]
  /** For `link` columns: selectable target records or open handler. */
  links?: GridLinkValue[]
  onOpenLink?: (value: GridLinkValue, row: T) => void
  /** Editable rule: true (default unless calculated), false, or (row) => reason | boolean. */
  edit?: GridEditRule<T>
  /** What the total line says under this column: the sum, or how many are filled in. Left out: nothing, for a sum of prices
   *  or of rates means nothing. */
  total?: 'sum' | 'count'
  /** Allow sorting on this column (defaults to true). */
  sortable?: boolean
  /** Initially hidden. */
  hidden?: boolean
  /** Right-align tabular figures (defaults to true for number/money). */
  numeric?: boolean
  /** Placeholder when empty or in the new-row line. */
  placeholder?: string
  /** Optional custom format override for read-only display. */
  format?: (value: unknown, row: T) => ReactNode
}

export interface GridPatch<T = unknown> {
  rowId: string
  colId: string
  value: unknown
  previousValue: unknown
  version?: string | number
  idempotencyKey: string
  row?: T
}

export type GridSaveResult =
  | { ok: true; value?: unknown; version?: string | number }
  | { ok: false; kind?: 'refused'; reason: string }
  | { ok: false; kind: 'conflict'; serverValue: unknown; serverVersion?: string | number; reason?: string }

export interface GridBulkAction<T> {
  id: string
  label: string
  icon?: ReactNode
  danger?: boolean
  run: (rows: T[]) => void | Promise<void>
}

export interface GridSort {
  id: string
  dir: 'asc' | 'desc'
}

export interface CellCoord {
  row: number
  col: number
}

export interface CellRange {
  start: CellCoord
  end: CellCoord
}

export interface RecordGridProps<T> extends BosCommon {
  rows: T[]
  columns: GridColumn<T>[]
  rowKey: (row: T) => string
  /** Accessible name for the grid ("Parts stock list"). */
  label: string
  /** Row version accessor for optimistic concurrency checks. */
  rowVersion?: (row: T) => string | number | undefined
  /** Number of leading visible columns pinned sticky-left. */
  pinnedCount?: number
  /** Controlled or initial column widths keyed by column id. */
  columnWidths?: Record<string, number>
  onColumnWidthsChange?: (widths: Record<string, number>) => void
  /** Called whenever a cell edit is committed (optimistic UI + ordered per-cell queue). */
  onChange?: (patch: GridPatch<T>) => Promise<GridSaveResult | void>
  /** Called when a user types into the bottom new-row line. */
  onCreateRow?: (draft: Record<string, unknown>) => Promise<{ id?: string; row?: T } | void>
  /** Initial sort state. */
  initialSort?: GridSort | null
  /** Initial choice column id to group by. */
  initialGroupBy?: string | null
  /** Optional bulk actions shown when rows are ticked. */
  bulkActions?: GridBulkAction<T>[]
  /** Viewport max height for scrolling (default 'min(72vh, 560px)'). */
  maxHeight?: number | string
  /** Show totals row sticky at the bottom (default true). */
  showTotals?: boolean
  /** Show the blank new-row line at the bottom (default true when onCreateRow is provided and not readOnly). */
  showNewRow?: boolean
  /** Show the toolbar (group, columns, undo/redo, copy hint). Default true. */
  showToolbar?: boolean
  /** Custom noun for row counts (e.g. "items", "entries", "dishes"). */
  rowNoun?: string
  /** Force phone card+form layout (useful for narrow demos/testing). */
  compact?: boolean
}

export function getCellValue<T>(row: T, column: GridColumn<T>): unknown {
  if (column.type === 'calculated' && column.compute) return column.compute(row)
  if (column.value) return column.value(row)
  return (row as Record<string, unknown>)[column.id]
}

/** Returns null if the cell is editable, or a plain-English/localized lock reason if not. */
export function getEditLockReason<T>(
  row: T,
  column: GridColumn<T>,
  readOnly: boolean | undefined,
  defaultLocked: string,
  calculatedReason: string,
): string | null {
  if (readOnly) return defaultLocked
  if (column.type === 'calculated') return calculatedReason
  if (column.edit === false) return defaultLocked
  if (typeof column.edit === 'function') {
    const res = column.edit(row)
    if (res === false) return defaultLocked
    if (typeof res === 'string' && res.trim().length > 0) return res
  }
  return null
}

/** Column default width matching DataTable's proportions. */
export function defaultColumnWidth(type: GridColumnType): number {
  switch (type) {
    case 'boolean': return 76
    case 'number': return 110
    case 'money': return 140
    case 'date': return 132
    case 'choice': return 148
    case 'multiChoice': return 190
    case 'person': return 176
    case 'link': return 176
    case 'longText': return 260
    case 'calculated': return 140
    case 'text':
    default: return 190
  }
}

export function isNumericColumn<T>(col: GridColumn<T>): boolean {
  return col.numeric ?? (col.type === 'number' || col.type === 'money')
}

export const GRID_ROW_HEIGHT = 44
export const GRID_GROUP_HEIGHT = 38
export const GRID_HEADER_HEIGHT = 40
export const GRID_TOTAL_HEIGHT = 42
export const GRID_SELECT_WIDTH = 40
