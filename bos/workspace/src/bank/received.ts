// A carrier column is a document in its own right. It never invents a bank line.
import { minorDigits } from '@siso-blocks/bos'
import type { Box } from '../base/box.ts'
import { newId, type Bill, type Report } from '../base/model.ts'
import { inDays } from '../money/sums.ts'
import { draftParts, writeParts } from '../order-rules/acts.ts'
import { papers, type Paper } from './check.ts'
import { figure, pointOf } from './figures.ts'
import { waiting } from './books.ts'

export const canReceive = (one: Paper) => one.state === 'open' && one.owes > 0 && (!one.away || one.away.carrier === true)
type Fill = { paper: Paper; cents: number; row: number }
export function previewReceived(visible: Paper[], text: string) {
  const rows = visible.filter(canReceive), cells = text.split(/\r?\n/).map(cell => cell.trim())
  if (/^(received|thực nhận)$/iu.test(cells[0] ?? '')) cells.shift()
  const lines: Fill[] = [], invalid: number[] = [], currency = rows[0]?.currency ?? '', digits = minorDigits(currency)
  let received = 0, shortfall = 0, extra = 0
  for (const [i, cell] of cells.entries()) {
    if (!cell) continue
    const paper = rows[i], row = i + 1
    if (!paper) { extra++; continue }
    const cents = /^[\d., \u00a0]+$/.test(cell) && figure(cell, pointOf([cell], digits) ?? '.', digits)?.cents
    if (!cents || paper.currency !== currency || cents > paper.owes || !Number.isSafeInteger(received + cents) || !Number.isSafeInteger(shortfall + (paper.owes - cents))) { invalid.push(row); continue }
    lines.push({ paper, cents, row })
    received += cents
    shortfall += paper.owes - cents
  }
  return { lines, invalid, received, shortfall, extra, currency }
}
type Preview = ReturnType<typeof previewReceived>
export function approveReceived(box: Box, preview: Preview, on: string): boolean {
  const { lines, invalid, currency, shortfall } = preview
  if (!lines.length || invalid.length || !on || on > inDays(0)) return false
  const current = new Map(papers(box, waiting(box), on).filter(canReceive).map(one => [one.key, one]))
  const id = newId(), at = Date.now(), by = box.me, vi = box.one('house', 'house')?.lang === 'vi'
  const file = vi ? 'Cột Thực nhận' : 'Received column', fee = vi ? 'Phí vận chuyển' : 'Carrier fees'
  const report: Report = { id, of: 'carrier', mark: 'received/' + id, on, by, at, file, from: lines[0]!.paper.away?.holder || file, currency, lines: [] }
  const writes: (() => void)[] = []
  let fees = 0
  for (const { paper, cents, row } of lines) {
    const now = current.get(paper.key)
    if (!now || now.id !== paper.id || now.of !== paper.of || now.number !== paper.number || now.currency !== currency || now.owes !== paper.owes || now.day > on || !Number.isSafeInteger(cents) || cents < 1 || cents > now.owes) return false
    current.delete(paper.key)
    const forOne = { [now.of]: now.id }, made = draftParts(box, { ...forOne, parts: [{ id: newId(), way: 'transfer', amount: now.owes, on }] })
    if (!Array.isArray(made)) return false
    const payment = made[0]!
    payment.key = report.mark + '/' + row
    fees += now.owes - cents
    report.lines.push({ row, name: now.number, order: payment.order, cents, should: now.owes, fee: now.owes - cents, is: 'right' })
    writes.push(() => writeParts(box, forOne, made))
  }
  if (fees !== shortfall || !Number.isSafeInteger(fees)) return false
  const expense: Bill = { id: newId(), by, at, currency, way: 'out', number: '', who: report.from, heap: fee, key: report.mark,
    lines: [{ id: newId(), words: file, count: 1, price: fees }], tax: '0', sent: on, due: on, paid: on, state: 'paid' }
  box.quietly(() => {
    for (const write of writes) write()
    if (fees) { report.fees = fees; report.bill = expense.id; box.put('bill', expense) }
    box.put('report', report)
  })
  return true
}
