// origin: ours/csv-export/csv.ts (BOM, CRLF, quoting, monthEnd, dueBy), extended with formula-injection guard and export reconciliation.
// One safe CSV writer for every Agency OS export: UTF-8 BOM for spreadsheets, CRLF line endings with a trailing CRLF,
// RFC-4180 quote doubling, and leading single-quote neutralisation on text cells starting with =, +, -, @, tab or CR.

const BOM = '\uFEFF'

export type CsvScalar = string | number | bigint | boolean | null | undefined

/** True when text is a plain signed decimal or integer number that spreadsheets should keep numeric (e.g. "-42", "+3.5"). */
const PLAIN_NUMBER = /^[+-]?\d+(?:\.\d+)?$/

/** True when a text cell could be executed as a formula by Excel / Sheets / Calc. */
export function isFormulaLike(text: string): boolean {
  if (!text) return false
  if (!/^[=+\-@\t\r]/.test(text)) return false
  return !PLAIN_NUMBER.test(text)
}

/** Format one CSV cell safely: numbers and bigints stay raw, formula-like strings get a leading apostrophe, RFC-4180 quoted. */
export function csvCell(value: CsvScalar): string {
  if (value == null) return ''
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : ''
  if (typeof value === 'bigint') return value.toString()
  if (typeof value === 'boolean') return value ? 'true' : 'false'
  const safe = isFormulaLike(value) ? `'${value}` : value
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe
}

export interface CsvOptions {
  /** Optional comment/draft line placed above the header row. */
  draft?: string
}

/** Write a complete CSV file: UTF-8 BOM, CRLF line endings, trailing CRLF, formula-safe text cells. */
export function toCsv(
  header: readonly CsvScalar[],
  rows: readonly (readonly CsvScalar[])[],
  opts?: string | CsvOptions,
): string {
  const draft = typeof opts === 'string' ? opts : opts?.draft
  const lines = [
    ...(draft === undefined ? [] : [csvCell(draft)]),
    header.map(csvCell).join(','),
    ...rows.map((row) => row.map(csvCell).join(',')),
  ]
  return BOM + lines.join('\r\n') + '\r\n'
}

export interface ExportReconciliation {
  ok: boolean
  expectedRows: number
  exportedRows: number
  expectedSum: number
  exportedSum: number
  rowDiff: number
  sumDiff: number
}

/** Verify exported row count and integer money sum match the source summary (catches silent 1,000-row truncation). */
export function reconcileCsv(
  exportedCount: number,
  exportedSum: number,
  expectedCount: number,
  expectedSum: number,
): ExportReconciliation {
  const rowDiff = exportedCount - expectedCount
  const sumDiff = exportedSum - expectedSum
  return {
    ok: rowDiff === 0 && sumDiff === 0,
    expectedRows: expectedCount,
    exportedRows: exportedCount,
    expectedSum,
    exportedSum,
    rowDiff,
    sumDiff,
  }
}

function parseMonth(month: string): { year: number; mon: number } {
  const m = /^(\d{4})-(\d{2})$/.exec(month)
  const mon = m ? Number(m[2]) : 0
  if (!m || mon < 1 || mon > 12) throw new Error(`csv: bad month "${month}", expected YYYY-MM`)
  return { year: Number(m[1]), mon }
}

const pad2 = (n: number) => String(n).padStart(2, '0')

/** Last calendar day of a YYYY-MM month as YYYY-MM-DD (handles leap years). */
export function monthEnd(month: string): string {
  const { year, mon } = parseMonth(month)
  const last = new Date(Date.UTC(year, mon, 0)).getUTCDate()
  return `${year}-${pad2(mon)}-${pad2(last)}`
}

/** Day a monthly return is due: `afterMonths` months after the month's end. */
export function dueBy(month: string, afterMonths = 1): string {
  const { year, mon } = parseMonth(month)
  const d = new Date(Date.UTC(year, mon + afterMonths, 0))
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`
}

/** Trigger a browser download of a UTF-8 CSV file. Safe no-op outside a DOM. */
export function downloadCsv(filename: string, csvText: string): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return
  const safeName = filename.toLowerCase().endsWith('.csv') ? filename : `${filename}.csv`
  const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = safeName
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
