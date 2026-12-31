// origin: siso build. Pure bill sum maths, without formatting or month-summary helpers.
import { mulRate, parseDecimal, sumMinor, taxMinor } from '@siso-blocks/bos'
import type { Bill } from './model.ts'
import { sumOf } from './order-sum.ts'

/** A count or a rate as typed: "2.5", "20". Anything else is 0. */
export const rate = (typed: string) => { const text = typed.replace(/%/g, '').replace(',', '.').trim(); try { parseDecimal(text || '0'); return text || '0' } catch { return '0' } }
/** "20" percent is "0.20", moved by its digits so nothing is lost on the way. */
const hundredth = (percent: string) => { const [whole = '0', part = ''] = percent.split('.'), digits = whole.padStart(3, '0'); return `${digits.slice(0, -2)}.${digits.slice(-2)}${part}` }
/** Half a cent, written by code that took whole euros for cents, is rounded and does not take the page down (`server/sound.ts` finds it). */
export const lineSum = (line: Bill['lines'][number]) => mulRate(Math.round(line.price), line.count)
/** An invoice with discounts, tax inside its prices or more than one rate comes to what the order it was made from comes to, to the cent. */
export const billParts = (bill: Pick<Bill, 'lines' | 'tax' | 'off' | 'taxIn'>) => (bill.off || bill.taxIn || bill.lines.some((one) => one.off || one.tax !== undefined) ? sumOf({ ...bill, lines: bill.lines.map((one) => ({ ...one, tax: one.tax ?? bill.tax })) }) : undefined)
export function billSum(bill: Pick<Bill, 'lines' | 'tax' | 'off' | 'taxIn'>) { const parts = billParts(bill); if (parts) return { net: parts.net, tax: parts.tax, all: parts.all }; const net = sumMinor(bill.lines.map(lineSum)), tax = taxMinor(net, hundredth(rate(bill.tax))); return { net, tax, all: net + tax } }
