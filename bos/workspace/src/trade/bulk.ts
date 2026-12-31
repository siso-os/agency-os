// origin: siso build. Bulk spreadsheet paste for a trade buyer: parses CSV/TSV rows, merges duplicate codes, and matches each row against only this
// buyer's own price list. Returns both what was understood and every line that needs fixing so the buyer can correct it before ordering. Pure.
import { plainCode } from '../base/code.ts'
import { fold } from '../base/fold.ts'
import type { Lang } from '../base/model.ts'
import { pricesOf, type Price } from './mine.ts'
import type { Here } from './price.ts'

export const BULK_MAX_BYTES = 100 * 1024
export const BULK_MAX_ITEMS = 200
export const BULK_MAX_QTY = 1_000_000

export type BulkWhy = 'format' | 'sku' | 'qty' | 'huge' | 'unknown' | 'ambiguous' | 'many'
export interface BulkLine { id: string; sku: string; name: string; count: number; price: number; list?: number; all: number; lines: number[] }
export interface BulkIssue { line: number; raw: string; sku?: string; qty?: string; why: BulkWhy }
export interface BulkCheck { ok: BulkLine[]; bad: BulkIssue[]; total: number; currency: string; text: string; tooBig?: true; empty?: true }

const HEAD_A = /^(sku|code|item|product|ma|ma hang|san pham|ten|ten hang|mat hang)$/
const HEAD_B = /^(qty|quantity|count|amount|so luong|so_luong|sl)$/

/** Split one CSV/TSV row, keeping quoted commas intact and picking tab > semicolon > comma. */
function splitRow(raw: string): string[] {
  let sep = ',', inQ = false, hasTab = false, hasSemi = false, hasComma = false
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i]!
    if (ch === '"') { if (inQ && raw[i + 1] === '"') i += 1; else inQ = !inQ }
    else if (!inQ) { if (ch === '\t') hasTab = true; else if (ch === ';') hasSemi = true; else if (ch === ',') hasComma = true }
  }
  sep = hasTab ? '\t' : hasSemi && !hasComma ? ';' : ','
  const out: string[] = []; let cur = ''; inQ = false
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i]!
    if (ch === '"') { if (inQ && raw[i + 1] === '"') { cur += '"'; i += 1 } else inQ = !inQ }
    else if (ch === sep && !inQ) { out.push(cur.trim()); cur = '' }
    else cur += ch
  }
  out.push(cur.trim())
  return out
}

const isHeader = (cells: string[]) => cells.length === 2 && HEAD_A.test(fold(cells[0]!)) && HEAD_B.test(fold(cells[1]!))

/** Parse spreadsheet text and price every matched product strictly from this buyer's own price list. */
export function readBulk(here: Here, row: string, rawText: string): BulkCheck {
  const currency = here.one('house', 'house')!.currency, text = rawText.replace(/^\uFEFF/, '')
  if (new TextEncoder().encode(rawText).length > BULK_MAX_BYTES) return { ok: [], bad: [], total: 0, currency, text: text.slice(0, 4000), tooBig: true }
  const rows = text.split(/\r?\n/), prices = pricesOf(here, row)
  const byCode = new Map<string, Price[]>(), byName = new Map<string, Price[]>()
  const add = (map: Map<string, Price[]>, key: string, one: Price) => { if (!key) return; const had = map.get(key); if (had) { if (!had.some((each) => each.id === one.id)) had.push(one) } else map.set(key, [one]) }
  for (const one of prices) {
    for (const code of one.codes ?? []) add(byCode, plainCode(code), one)
    add(byName, fold(one.name), one)
  }
  const found = new Map<string, BulkLine>(), bad: BulkIssue[] = []
  let seenFirst = false, dataRows = 0
  for (let i = 0; i < rows.length; i += 1) {
    const raw = rows[i]!, trimmed = raw.trim()
    if (!trimmed) continue
    const line = i + 1, cells = splitRow(trimmed)
    if (!seenFirst) { seenFirst = true; if (isHeader(cells)) continue }
    dataRows += 1
    if (cells.length !== 2) { bad.push({ line, raw: trimmed.slice(0, 120), why: 'format' }); continue }
    const [sku = '', qtyRaw = ''] = cells
    if (!sku || sku.length > 64) { bad.push({ line, raw: trimmed.slice(0, 120), sku, qty: qtyRaw, why: 'sku' }); continue }
    if (!/^\d+$/.test(qtyRaw)) { bad.push({ line, raw: trimmed.slice(0, 120), sku, qty: qtyRaw, why: 'qty' }); continue }
    const qty = Number(qtyRaw)
    if (!Number.isSafeInteger(qty) || qty < 1) { bad.push({ line, raw: trimmed.slice(0, 120), sku, qty: qtyRaw, why: 'qty' }); continue }
    if (qty > BULK_MAX_QTY) { bad.push({ line, raw: trimmed.slice(0, 120), sku, qty: qtyRaw, why: 'huge' }); continue }
    const codeHits = byCode.get(plainCode(sku)), hits = codeHits ?? byName.get(fold(sku))
    if (!hits?.length) { bad.push({ line, raw: trimmed.slice(0, 120), sku, qty: qtyRaw, why: 'unknown' }); continue }
    if (hits.length > 1) { bad.push({ line, raw: trimmed.slice(0, 120), sku, qty: qtyRaw, why: 'ambiguous' }); continue }
    const item = hits[0]!, prev = found.get(item.id)
    if (!prev && found.size >= BULK_MAX_ITEMS) { bad.push({ line, raw: trimmed.slice(0, 120), sku, qty: qtyRaw, why: 'many' }); continue }
    const nextCount = (prev?.count ?? 0) + qty, nextAll = nextCount * item.price
    if (!Number.isSafeInteger(nextCount) || nextCount > BULK_MAX_QTY || !Number.isSafeInteger(nextAll)) { bad.push({ line, raw: trimmed.slice(0, 120), sku, qty: qtyRaw, why: 'huge' }); continue }
    if (prev) { prev.count = nextCount; prev.all = nextAll; prev.lines.push(line) }
    else found.set(item.id, { id: item.id, sku: item.codes?.[0] ?? sku, name: item.name, count: nextCount, price: item.price, ...(item.list !== undefined ? { list: item.list } : {}), all: nextAll, lines: [line] })
  }
  if (!dataRows) return { ok: [], bad: [], total: 0, currency, text, empty: true }
  const ok = [...found.values()], total = ok.reduce((sum, one) => sum + one.all, 0)
  return { ok, bad, total, currency, text }
}

const ISSUES: Record<BulkWhy, [en: string, vi: string]> = {
  format: ['Expected two columns: code (or product name) and quantity.', 'Cần hai cột: mã (hoặc tên sản phẩm) và số lượng.'],
  sku: ['Code or name is missing or too long.', 'Thiếu mã/tên sản phẩm hoặc quá dài.'],
  qty: ['Quantity must be a whole number (1 or more).', 'Số lượng phải là số nguyên từ 1 trở lên.'],
  huge: ['Quantity is over the limit for one line.', 'Số lượng vượt quá giới hạn cho một dòng.'],
  unknown: ['Not found in your price list.', 'Không có trong bảng giá của bạn.'],
  ambiguous: ['Matches more than one product; use the product code.', 'Trùng nhiều sản phẩm; hãy dùng mã sản phẩm.'],
  many: [`Limit is ${BULK_MAX_ITEMS} distinct products per paste.`, `Giới hạn ${BULK_MAX_ITEMS} sản phẩm khác nhau mỗi lần dán.`],
}
export const bulkIssueWords = (why: BulkWhy, lang: Lang) => ISSUES[why][lang === 'vi' ? 1 : 0]
