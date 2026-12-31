// origin: a partner's units, taken over as code and set on the box. Bought or sold by the box, kept by the piece: how many and at what price is always of one
// piece, so the shelf, the cost and what is owed read one number. `by` on a line only says that it was typed by the box of so many. Pure, but for `packOf`.
import type { Box } from '../base/box.ts'
import { num, read } from '../fields/values.ts'
import { stockOf, tidy } from './stock.ts'

/** A line that says how many pieces went in a box when it was written. */
export interface Boxed { count: number; by?: number }
/** How many of it come in a box, as the thing says itself; nothing when it goes by the piece only. */
export function packOf(box: Pick<Box, 'one'>, id: string | undefined): number | undefined {
  const row = box.one('row', id), table = row && box.one('table', row.table), field = table?.fields.find((one) => one.id === stockOf(table)?.pack), n = row && table && field ? num(read(box as Box, table, row, field)) : 0
  return Number.isInteger(n) && n > 1 ? n : undefined
}
/** So many boxes, in pieces. */
export const pieces = (boxes: number, by?: number) => (by ? tidy(boxes * by) : boxes)
/** What one costs when a box costs so much. A price that does not divide is nobody's price: it is said by the piece. */
export function eachOf(cents: number, by?: number): number | undefined { return !by ? cents : cents % by === 0 ? cents / by : undefined }
/** So many whole boxes, where it goes by the box and they are whole. */
export const boxesIn = ({ count, by }: Boxed): number | undefined => (by && count > 0 && Number.isInteger(count / by) ? count / by : undefined)
/** Whether a line stands on whole boxes, or goes by the piece. */
export const isWhole = (line: Boxed) => !line.by || (Number.isInteger(line.by) && line.by > 1 && Number.isInteger(tidy(line.count / line.by)))
/** Another way of counting the same line: by the box it is as many whole ones as hold it. */
export const goBy = (line: Boxed, by: number | undefined): { count: number; by?: number } => (by ? { count: Math.max(1, Math.ceil(line.count / by - 1e-9)) * by, by } : { count: line.count, by: undefined })
