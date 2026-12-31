// origin: siso build. What we write about a customer who buys all year: the record under their row, their addresses, how many days they have.
import { minorDigits } from '@siso-blocks/bos'
import type { Box } from '../base/box.ts'
import { newId, type Buyer, type BuyerPlace, type Order, type PartPlan } from '../base/model.ts'
import { samePhone } from '../base/phones.ts'
import { newLine } from '../order-rules/new.ts'
import { setValues } from '../fields/values.ts'
import { newCode } from './note.ts'
import { spreadOf } from './parts.ts'
import { daysField } from './price.ts'
import { FEE } from './versions.ts'
import { sumOf } from '../order-rules/api.ts'

/** Their record, made the first time something is said of them. */
export function setBuyer(box: Box, row: string, part: Partial<Omit<Buyer, 'id' | 'code' | 'by' | 'at'>>): Buyer {
  if (box.one('buyer', row)) { box.patch('buyer', row, part); return box.one('buyer', row)! }
  return box.put('buyer', { id: row, code: newCode(new Set(box.all('buyer').map((one) => one.code))), ...part, by: box.me, at: Date.now() })
}
export const newPlace = (): BuyerPlace => ({ id: newId(), kind: 'shop', name: '', place: '' })
/** Their own days stand in a column of their table, where a list can be sorted by them. Nothing: their group says it. */
export function setDays(box: Box, row: string, days: number | undefined, name: string) {
  const one = box.one('row', row), table = one && box.one('table', one.table); if (!one || !table) return
  const field = daysField(table) ?? { id: newId(), name, type: 'number' as const }
  box.together(() => { if (!table.fields.some((each) => each.id === field.id)) { if (days === undefined) return; box.patch('table', table.id, { fields: [...table.fields, field] }) } setValues(box, one, { ...one.values, [field.id]: days }) })
}
/** Somebody else can be reached the same way, so a code would let one of them in as the other. */
export function sharesWay(box: Box, id: string): 'shared' | 'none' | undefined {
  const waysOf = (row: string) => { const one = box.one('row', row); return (one && box.one('table', one.table)?.fields.filter((each) => each.type === 'email' || each.type === 'phone').flatMap((each) => { const value = one.values[each.id]; return typeof value === 'string' && value.trim() ? [{ type: each.type, value: value.trim() }] : [] })) ?? [] }, mine = waysOf(id)
  if (!mine.length) return 'none'
  return box.all('buyer').some((one) => one.id !== id && one.page && waysOf(one.id).some((each) => mine.some((own) => own.type === each.type && (own.type === 'email' ? own.value.toLowerCase() === each.value.toLowerCase() : samePhone(own.value, each.value))))) ? 'shared' : undefined
}
/** Paid by this plan, or in one payment: the fee is a line anybody can read, worked out again whenever the plan or the goods change. */
export function planned(order: Order, plan: PartPlan | undefined, words: string): Pick<Order, 'lines' | 'quote'> {
  const lines = order.lines.filter((one) => one.id !== FEE), sum = plan && spreadOf(sumOf({ ...order, lines }).all, plan, order.currency)
  return { lines: sum?.fee ? [...lines, { ...newLine({ words: order.lines.find((one) => one.id === FEE)?.words ?? words, price: sum.fee }), id: FEE }] : lines, quote: { ...order.quote!, plan: sum ? plan!.id : undefined, ...(sum ? { deposit: undefined } : {}) } }
}
export const wholeOf = (typed: string): number | undefined => { const said = typed.trim(); return /^\d{1,4}$/.test(said) ? Number(said) : undefined }
export const major = (cents: number, currency: string) => cents / 10 ** minorDigits(currency)
