// origin: siso build. Pure TSV copy/paste, Excel/Sheets parsing, paste validation with refusal reasons, and safe CSV export.
import { currencyDigits, formatMoney, parseNumber, parseVnDate, toDateKey } from '@siso-blocks/ui'
import { bosT } from './say.ts'
import { getCellValue, getEditLockReason, type CellRange, type GridColumn, type GridLinkValue, type GridPerson } from './types.ts'

/** Neutralize spreadsheet formula injection while preserving plain signed numbers like "-12.5". */
export function safeSpreadsheetCell(raw: string): string {
  if (!raw) return ''
  const trimmed = raw.trimStart()
  if (/^[=+\-@\t\r]/.test(trimmed)) {
    const isPlainNumber = /^[-+]?\d+(?:[.,]\d+)?$/.test(trimmed)
    if (!isPlainNumber) return `'${raw}`
  }
  return raw
}

function escapeCsvCell(text: string): string {
  const safe = safeSpreadsheetCell(text)
  return /[",\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe
}

function escapeTsvCell(text: string): string {
  if (/[\t\n\r"]/.test(text)) return `"${text.replaceAll('"', '""')}"`
  return text
}

/** Convert a cell value to plain clipboard text that Excel/Google Sheets understand. */
export function cellValueToText<T>(value: unknown, column: GridColumn<T>): string {
  if (value == null) return ''
  switch (column.type) {
    case 'boolean':
      return value ? 'yes' : 'no'
    case 'money':
      return typeof value === 'number' ? String(Math.round(value)) : String(value)
    case 'number':
      return typeof value === 'number' ? String(value) : String(value)
    case 'date':
      return String(value)
    case 'choice': {
      const opt = column.options?.find((o) => o.value === value)
      return opt ? opt.label : String(value)
    }
    case 'multiChoice': {
      const arr = Array.isArray(value) ? value : []
      return arr
        .map((v) => column.options?.find((o) => o.value === v)?.label ?? String(v))
        .join(', ')
    }
    case 'person': {
      const p = value as GridPerson
      return typeof p === 'object' && p ? p.name : String(value)
    }
    case 'link': {
      const l = value as GridLinkValue
      return typeof l === 'object' && l ? l.label : String(value)
    }
    default:
      return String(value)
  }
}

/** Format a rectangular range of cells as TSV for clipboard copy. */
export function formatTsv<T>(
  rows: readonly T[],
  columns: readonly GridColumn<T>[],
  range: CellRange,
): string {
  const lines: string[] = []
  for (let r = range.start.row; r <= range.end.row && r < rows.length; r++) {
    const row = rows[r]!
    const cells: string[] = []
    for (let c = range.start.col; c <= range.end.col && c < columns.length; c++) {
      const col = columns[c]!
      cells.push(escapeTsvCell(cellValueToText(getCellValue(row, col), col)))
    }
    lines.push(cells.join('\t'))
  }
  return lines.join('\n')
}

/** Format visible rows and columns as RFC 4180 CSV with formula-injection protection. */
export function formatCsv<T>(rows: readonly T[], columns: readonly GridColumn<T>[]): string {
  const header = columns.map((c) => escapeCsvCell(c.header)).join(',')
  const body = rows.map((row) =>
    columns
      .map((col) => {
        const val = getCellValue(row, col)
        const text = col.type === 'money' && typeof val === 'number' ? formatMoney(val, { symbol: false }) : cellValueToText(val, col)
        return escapeCsvCell(text)
      })
      .join(','),
  )
  return [header, ...body].join('\r\n')
}

/** Parse TSV text from Excel or Google Sheets into a 2D array of strings. */
export function parseTsv(text: string): string[][] {
  if (!text) return []
  const cleaned = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n')
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let inQuotes = false

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i]!
    if (inQuotes) {
      if (ch === '"') {
        if (cleaned[i + 1] === '"') {
          cell += '"'
          i++
        } else {
          inQuotes = false
        }
      } else {
        cell += ch
      }
      continue
    }
    if (ch === '"' && cell.length === 0) {
      inQuotes = true
    } else if (ch === '\t') {
      row.push(cell)
      cell = ''
    } else if (ch === '\n') {
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else {
      cell += ch
    }
  }
  // Ignore trailing single empty line added by Excel/Sheets copy
  if (cell.length > 0 || row.length > 0) {
    row.push(cell)
    rows.push(row)
  }
  return rows
}

export type ParseCellResult =
  | { ok: true; value: unknown }
  | { ok: false; reason: string }

/** Parse a pasted or typed raw string into the typed value expected by `column`. */
export function parseCellText<T>(raw: string, column: GridColumn<T>): ParseCellResult {
  const trimmed = raw.trim()

  switch (column.type) {
    case 'calculated':
      return { ok: false, reason: bosT('grid.calculated') }
    case 'text':
    case 'longText':
      return { ok: true, value: raw }
    case 'number': {
      if (trimmed === '') return { ok: true, value: null }
      const n = parseNumber(trimmed)
      return n === null ? { ok: false, reason: bosT('grid.notNumber', { text: trimmed }) } : { ok: true, value: n }
    }
    case 'money': {
      if (trimmed === '') return { ok: true, value: null }
      // Money is kept in the smallest unit of the business's currency: whole đồng, or cents.
      const amount = parseNumber(trimmed)
      return amount === null ? { ok: false, reason: bosT('grid.notMoney', { text: trimmed }) } : { ok: true, value: Math.round(amount * 10 ** currencyDigits()) }
    }
    case 'date': {
      if (trimmed === '') return { ok: true, value: null }
      if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
        const d = new Date(`${trimmed}T12:00:00Z`)
        if (Number.isNaN(d.getTime())) return { ok: false, reason: bosT('grid.notDate', { text: trimmed }) }
        return { ok: true, value: trimmed }
      }
      const parsed = parseVnDate(trimmed)
      if (!parsed) return { ok: false, reason: bosT('grid.notDate', { text: trimmed }) }
      return { ok: true, value: toDateKey(parsed) }
    }
    case 'boolean': {
      if (trimmed === '') return { ok: true, value: false }
      const lower = trimmed.toLowerCase()
      if (['yes', 'true', '1', 'x', 'có', 'co', 'y'].includes(lower)) return { ok: true, value: true }
      if (['no', 'false', '0', 'không', 'khong', 'n'].includes(lower)) return { ok: true, value: false }
      return { ok: false, reason: bosT('grid.notYesNo', { text: trimmed }) }
    }
    case 'choice': {
      if (trimmed === '') return { ok: true, value: null }
      const lower = trimmed.toLowerCase()
      const match = column.options?.find(
        (o) => o.value.toLowerCase() === lower || o.label.toLowerCase() === lower,
      )
      if (!match) return { ok: false, reason: bosT('grid.notChoice', { text: trimmed }) }
      return { ok: true, value: match.value }
    }
    case 'multiChoice': {
      if (trimmed === '') return { ok: true, value: [] }
      const parts = trimmed.split(',').map((s) => s.trim()).filter(Boolean)
      const values: string[] = []
      for (const part of parts) {
        const lower = part.toLowerCase()
        const match = column.options?.find(
          (o) => o.value.toLowerCase() === lower || o.label.toLowerCase() === lower,
        )
        if (!match) return { ok: false, reason: bosT('grid.notChoice', { text: part }) }
        if (!values.includes(match.value)) values.push(match.value)
      }
      return { ok: true, value: values }
    }
    case 'person': {
      if (trimmed === '') return { ok: true, value: null }
      const lower = trimmed.toLowerCase()
      const match = column.people?.find(
        (p) => p.id.toLowerCase() === lower || p.name.toLowerCase() === lower,
      )
      if (!match) return { ok: false, reason: bosT('grid.notChoice', { text: trimmed }) }
      return { ok: true, value: match }
    }
    case 'link': {
      if (trimmed === '') return { ok: true, value: null }
      if (column.links?.length) {
        const lower = trimmed.toLowerCase()
        const match = column.links.find(
          (l) => l.id.toLowerCase() === lower || l.label.toLowerCase() === lower,
        )
        if (!match) return { ok: false, reason: bosT('grid.notChoice', { text: trimmed }) }
        return { ok: true, value: match }
      }
      return { ok: true, value: { id: trimmed, label: trimmed } }
    }
  }
}

export interface PlannedPasteChange {
  rowId: string
  rowIndex: number
  colId: string
  before: unknown
  after: unknown
}

export interface PlannedPasteRefusal {
  rowId: string
  rowIndex: number
  colId: string
  colLabel: string
  raw: string
  reason: string
}

export interface PastePlan {
  changes: PlannedPasteChange[]
  refused: PlannedPasteRefusal[]
  outOfBounds: number
}

/**
 * Plan a rectangular TSV paste onto the grid.
 * Returns every valid change to apply as one undo step, plus every refused cell with why.
 */
export function planPaste<T>(
  matrix: readonly (readonly string[])[],
  startRow: number,
  startCol: number,
  rows: readonly T[],
  columns: readonly GridColumn<T>[],
  rowKey: (row: T) => string,
  getCurrent: (rowId: string, colId: string, row: T, col: GridColumn<T>) => unknown,
  opts: {
    readOnly?: boolean
    lockedReason?: string
    calculatedReason?: string
  } = {},
): PastePlan {
  const changes: PlannedPasteChange[] = []
  const refused: PlannedPasteRefusal[] = []
  let outOfBounds = 0
  const lockedReason = opts.lockedReason ?? bosT('grid.locked')
  const calculatedReason = opts.calculatedReason ?? bosT('grid.calculated')

  for (let rOff = 0; rOff < matrix.length; rOff++) {
    const rIdx = startRow + rOff
    const line = matrix[rOff]!
    if (rIdx < 0 || rIdx >= rows.length) {
      outOfBounds += line.length
      continue
    }
    const row = rows[rIdx]!
    const rowId = rowKey(row)
    for (let cOff = 0; cOff < line.length; cOff++) {
      const cIdx = startCol + cOff
      const raw = line[cOff] ?? ''
      if (cIdx < 0 || cIdx >= columns.length) {
        outOfBounds++
        continue
      }
      const col = columns[cIdx]!
      const lock = getEditLockReason(row, col, opts.readOnly, lockedReason, calculatedReason)
      if (lock) {
        refused.push({ rowId, rowIndex: rIdx, colId: col.id, colLabel: col.header, raw, reason: lock })
        continue
      }
      const parsed = parseCellText(raw, col)
      if (!parsed.ok) {
        refused.push({ rowId, rowIndex: rIdx, colId: col.id, colLabel: col.header, raw, reason: parsed.reason })
        continue
      }
      const before = getCurrent(rowId, col.id, row, col)
      if (Object.is(before, parsed.value)) continue
      changes.push({ rowId, rowIndex: rIdx, colId: col.id, before, after: parsed.value })
    }
  }

  return { changes, refused, outOfBounds }
}
