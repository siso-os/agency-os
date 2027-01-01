// origin: siso build. The front door of the order rules for a page that shows how money stands: the figures (`stands.ts`) and their words (`stands-say.ts`).
export type { Stop } from './order.ts'
export { owedOf, tillOf } from './pay.ts'
export { awayNow, NONE, NOTHING, oldDebtsOf, owedNetInBites, owedNetOf, owingOf, paysOf, standOfOrders, standsOf, sumsBy, type OldDebt, type Owing, type Pays, type Stand, type Stands } from './stands.ts'
export { factsOf, lateWords, oldWords, owesLine, owesWords, paysWords, type Owes } from './stands-say.ts'
