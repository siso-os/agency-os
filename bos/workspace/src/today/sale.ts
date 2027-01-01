// origin: siso build. Whether an invoice is a sale of its own. It stands alone because the frame asks it before any page is open, to know what the first page is:
// everything else about sales is in ./sales.ts, and brings the rules of the orders with it.
import type { Box } from '../base/box.ts'
import type { Bill } from '../base/model.ts'

/** A bill is a sale of its own when no order stands behind it. One whose order is gone still is. Money that came in under a heading (`heap`) was no sale. */
export const isSale = (here: Pick<Box, 'one'>, bill: Bill): boolean => bill.way === 'in' && (bill.state === 'sent' || bill.state === 'paid') && !bill.heap && !(bill.order && here.one('order', bill.order))
