// A statement is saved once. A bookkeeper may leave matched lines ready for their chief or an owner.
import type { Box } from '../base/box.ts'
import { newId, type Payment, type Report, type ReportLine } from '../base/model.ts'
import { newBill } from '../money/sums.ts'
import { draftParts, writeParts } from '../order-rules/acts.ts'
import { tillOf } from '../order-rules/pay.ts'
import { dayKey } from '../fields/values.ts'
import { code, mayGo, move } from './acts.ts'
import { heldBy } from './held.ts'
import { matches, parts, paymentKey, validSettlement } from './posting.ts'
import { isOpen, tally } from './report.ts'
import { canPost, roleOf } from './review.ts'
import type { Step } from './statement.ts'

export const wasRead = (box: Pick<Box, 'all'>, mark: string): Report | undefined => box.all('report').find((one) => one.mark === mark)
export interface Said { carrier: string; from: string; file: string; mark: string; bill?: string; paid?: string; words: string; steps: readonly Step[] }

/** Prepare every payment before moving a parcel or writing a single entry. */
function prepare(box: Box, carrier: string, mark: string, steps: readonly Step[], on: string) {
  const till = tillOf(box), held = new Map(heldBy(box, on).map(one => [one.parcel.id, one.left])), all = new Map<string, Payment[]>()
  for (const { line, to, on: day, code: said } of steps) {
    if (line.is !== 'right') continue
    const parcel = box.one('parcel', line.parcel), order = box.one('order', line.order)
    if (!parcel || !order || parcel.carrier !== carrier || all.has(order.id) || !matches(line, parcel, till.order(order).owes)) return
    if (to ? to !== 'over' || mayGo(box, parcel.id, to, { on: day, code: said }) : held.get(parcel.id) !== parcel.cod) return
    const split = parts(line), made = draftParts(box, { order: order.id, parts: split.map(({ amount }) => ({ id: newId(), amount, way: 'transfer', on })) })
    if (!Array.isArray(made)) return
    all.set(order.id, made.map((pay, n) => ({ ...pay, key: paymentKey(mark, line, split[n]!.name) })))
  }
  return all
}
function post(box: Box, report: Report, payments: Map<string, Payment[]>, who: string, words: string, number = '') {
  for (const [order, paid] of payments) writeParts(box, { order }, paid)
  const { fees } = tally(report.lines)
  if (!fees) return report
  const kept = newBill(box.all('bill'), 'out', report.currency, box.me, { who, number, lines: [{ id: newId(), words, count: 1, price: fees }], tax: '0', sent: report.on, due: report.on, paid: report.on, state: 'paid', note: report.file, key: 'cod/' + report.mark })
  box.put('bill', kept)
  return { ...report, fees, bill: kept.id }
}
export function settle(box: Box, { carrier, from, file, mark, bill, paid, words, steps }: Said): Report | undefined {
  const role = roleOf(box, box.one('person', box.me)), today = dayKey(Date.now()), on = paid ?? today
  if (!role || wasRead(box, mark) || !validSettlement(on)) return
  const payments = prepare(box, carrier, mark, steps, on)
  if (!payments) return
  const lines: ReportLine[] = [], currency = box.one('house', 'house')!.currency
  let report: Report | undefined
  box.quietly(() => {
    for (const { line, to, on: day, code: said } of steps) {
      const parcel = box.one('parcel', line.parcel)
      if (parcel) {
        const stop = (said && code(box, parcel.id, said)) || (to && move(box, parcel.id, to, { on: day, from: 'file' }))
        if (stop) { lines.push({ ...line, is: 'refused', why: stop }); continue }
        if (line.is === 'right' && line.fee) box.patch('parcel', parcel.id, { fee: line.fee })
      }
      lines.push(line.is === 'right' && !canPost(role) ? { ...line, is: 'ready' } : line)
    }
    const one: Report = { id: newId(), of: 'carrier', from: carrier, file, mark, on, currency, lines, by: box.me, at: Date.now(), ...(bill ? { reference: bill } : {}) }
    report = box.put('report', canPost(role) ? post(box, one, payments, from, words, bill) : one)
  })
  return report
}
export function submitReady(box: Box, id: string, from: string, words: string) {
  const report = box.one('report', id)
  if (report?.of !== 'carrier' || !canPost(roleOf(box, box.one('person', box.me))) || !report.lines.some(one => one.is === 'ready')) return false
  const lines = report.lines.map(one => one.is === 'ready' ? { ...one, is: 'right' as const } : one)
  const payments = prepare(box, report.from, report.mark, lines.map(line => ({ line })), report.on)
  if (!payments) return false
  box.quietly(() => box.patch('report', id, post(box, { ...report, lines }, payments, from, words, report.reference)))
  return true
}

export type Closing = NonNullable<ReportLine['closed']>['how']
/** Marketplace lines retain their existing one-note close. Courier lines require review. */
export const mayClose = (box: Pick<Box, 'one' | 'me'>, report: Pick<Report, 'by' | 'of'>) => { const me = box.one('person', box.me); return report.of !== 'carrier' && !!me && !me.agent && (me.access === 'owner' || report.by !== me.id) }
export function close(box: Box, id: string, row: number, how: Closing, why: string): 'why' | 'name' | 'gone' | undefined {
  const report = box.one('report', id), line = report?.lines.find(one => one.row === row)
  if (!report || !line || !isOpen(line)) return 'gone'
  if (!why.trim()) return 'why'
  if (!mayClose(box, report)) return 'name'
  box.quietly(() => box.patch('report', id, { lines: report.lines.map(one => one === line ? { ...one, closed: { how, why: why.trim(), by: box.me, at: Date.now() } } : one) }))
}
