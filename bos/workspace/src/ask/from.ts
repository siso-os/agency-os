// origin: siso build. What Ask reads from the other modules, in one list: a question is answered with their own sums, never with a second one of ours. Whoever moves one of these changes it here.
import type { Box } from '../base/box.ts'
import { stockOf } from '../stock/stock.ts'
export { dayAt, dayKey, dayWords } from '../fields/values.ts'
export { customerKeyOf, orderThread, tillOf } from '../order-rules/pay.ts'
export { asMuchOf, dayOn, monthsIn, periodAt, periodOf, soFar, step, yearBefore, type Period, type Span as Days } from '../profit/period.ts'
export { linesOf, textOf } from '../docs/write.ts'
export { readableDocs, readableName } from '../docs/readable.ts'
export { changeOf, ownMoney, soldAt, takingsOf, type Best, type Sold, type Span } from '../today/board.ts'
export { stockOf } from '../stock/stock.ts'
export { daysFrom, shortOf, toOrder, type Item } from '../stock/shelf.ts'
export { bySoon, isLate, needOf } from '../order-rules/heaps.ts'
export { answerTo, said } from '../ways/answer.ts'
export type { Told } from '../chat/around.ts'
export { heapOf, tooLong, turnsOf } from '../inbox/threads.ts'
export { sellerOf, standWords, worthOf } from '../order-rules/api.ts'
export { payables, type Payable } from '../cash/payables.ts'
export { bookOf, both } from '../cash/book.ts'
export { buyersOf, peopleTables } from '../customers/who.ts'

/** The tables that things are kept count of in. */
export const shelvesOf = (box: Box): string[] => box.all('table').filter((one) => stockOf(one)).map((one) => one.id)
