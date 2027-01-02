// origin: siso build. The kinds of data Buying keeps (`buy`, `invoice`, `rate`) and the tiny facts the first page needs.
import { defineModuleKinds, kind, to } from '../base/kind.ts'
import type { Abroad, PaperAt, PayWay } from '../base/model.ts'

/** Why this supplier was picked for what only a supplier has (`supply/sells.ts`): the only one of `of` who had it, had enough, was the cheapest, brought it last, or stood first on the lists. */
export interface SellsFrom { by: 'only' | 'enough' | 'price' | 'last' | 'list'; of: number; /** Written by itself for a sale beyond the stock. Without it somebody bought it for that one sale. */ itself?: true; /** The number of that sale. One that is over is not on everybody's device, and whoever says yes must see what it is for. */ sale?: string }
export type SupplierCreditKind = 'rebate' | 'volume_bonus' | 'credit_note' | 'allowance' | 'return'
/** One settlement (positive) or its reversal (negative, naming `reverses`) mirrored on a purchase (`buying/credits.ts`). */
export interface BuyCredit { id: string; credit: string; creditNumber: string; kind: SupplierCreditKind; cents: number; day: string; by: string; at: number; reverses?: string }
export interface CreditSettlement { id: string; buy: string; buyNumber: string; cents: number; day: string; by: string; at: number; note?: string; reverses?: string }
/** A supplier rebate, volume bonus or credit note (`buying/credits.ts`). Never auto-netted and never moves cash; settled explicitly against open purchases and reversible. */
export interface SupplierCredit {
  id: string; number: string; kind: SupplierCreditKind; from?: string; who: string; currency: string; day: string; cents: number
  ref?: string; note?: string; settlements: CreditSettlement[]; voided?: { by: string; at: number; why?: string }; by: string; at: number
}

/** Something bought: from whom, what, and for how much. A draft is only written down; `in`, its goods lie on the shelves, each line a batch, and it
 *  is owed. What it comes to: `buying/sums.ts`; what is still owed: `buying/owed.ts`. Every price is in whole cents. */
export interface Buy {
  /** Forward link to the outstanding purchase created by a partial receipt. */
  remainingBuy?: string
  /** Carried-over non-payable entries (`du/*` overpayment credit, `coc/*` preorder deposit, or `da_nhap` receipt with no supplier) — never supplier payable debt. */
  holdKind?: 'customerCredit' | 'preorderDeposit' | 'noSupplier'
  id: string; number: string; /** The supplier: their row, and what they are called. */ from?: string; who: string; state: 'draft' | 'in' | 'off'; /** The day it came, "2026-12-24". */ day: string; /** To be paid by. */ due?: string; /** The number on their own invoice. */ bill?: string; note?: string; currency: string
  /** Freight ties go by receipt order on old purchases (absent or 1), by line ID on new ones. */
  freightRuleVersion?: 1 | 2
  lines: BuyLine[]; /** Off all of it, and what came on top: the van, the customs. */ off?: number; extra?: number; /** What came on top one by one, each shared out its own way (`buying/tops.ts`). Together they are `extra`, to the cent. */ tops?: BuyTop[]; /** The tax on their invoice: owed to them, and no part of what the goods cost. */ vat?: number; /** Paid at once. */ paid?: { cents: number; way: PayWay }
  /** Supplier rebates / credit notes applied against this purchase (`buying/credits.ts`). Server-managed, no cash moved. */ credits?: BuyCredit[]
  /** Bought for this order, which waits for it. */ order?: string; /** It was ordered from them: from then on it is awaited. `for`: the day they said. */ placed?: { at: number; by: string; for?: string }; /** What did not come of this other purchase, and is still awaited. */ rest?: string; /** Written by the night (`buying/night.ts`) of this day: it waits for a yes. */ night?: string; /** Written by itself for an order that sold what only a supplier has, and why from them: it waits for a yes too. */ sells?: SellsFrom; steps: BuyStep[]; /** What was put right after it was in: never the goods themselves. */ fixes?: BuyFix[]; papers?: PaperAt[]; again?: string; by: string; at: number }
/** `percent` is in hundredths of one, `off` is off the whole line. Without a price nobody has said yet what it costs. `batch`: where it lies since it came. */
export interface BuyLine { colour?: string; supplierCode?: string; id: string; stock: string; words: string; count: number; /** Bought by the box of so many (`stock/boxes.ts`); how many and the price are of one piece all the same. */ by?: number; price?: number; percent?: number; off?: number; /** The numbers on the pieces. */ codes?: string[]; until?: string; batch?: string; /** What one weighs, in kilos, as it stood when a cost was shared out by weight. */ kg?: number }
/** One cost on top of the goods. `cents` in the money of the purchase; `of`: what was really paid, in another money and at the rate of its day. */
export interface BuyTop { id: string; words: string; cents: number; by: 'value' | 'count' | 'weight'; of?: Abroad }
export interface BuyStep { to: Buy['state']; by: string; at: number; why?: string }
export interface BuyFix { by: string; at: number; why: string; was: Pick<Buy, 'day' | 'due' | 'bill' | 'note' | 'off' | 'extra' | 'tops' | 'vat'> & { prices: Record<string, number | undefined>; /** What was on it, when the goods themselves were put right. */ lines?: Pick<BuyLine, 'id' | 'words' | 'count'>[] }; /** What had gone already cost so much more, or less: it is in no sale, only here and on the day it was put right. */ gone?: number }
/** A supplier's paper as it was read (`buying/papers.ts`): their invoice, or a list of what is in the parcels. It stays as they wrote it; what we take
 *  each line for stands beside it. Nothing is bought by it before somebody says so, and never twice. */
export interface Invoice { id: string; /** The file it came in. */ name: string; file?: string; read?: InvoiceRead
  /** Why there is nothing to read: a picture nobody has read yet, or words nobody finds an invoice in. */ wrong?: 'unread' | 'layout'
  /** Whose it is, once somebody said so, and what their paper left out. */ from?: string; number?: string; day?: string; total?: number
  /** Which of our things a line is, by the line; `cost`: no goods, but the van. */ took?: Record<string, string>; /** The tax counts in what the goods cost. */ taxed?: boolean
  /** The purchase it became. */ buy?: string; /** Put aside. */ off?: boolean; by: string; at: number }
/** `list`: how many and no more. Every sum in whole cents, without the tax. */
export interface InvoiceRead { kind: 'bill' | 'list'; who: string; tax?: string; number: string; day: string; currency: string; lines: InvoiceLine[]; off?: number; extra?: number; vat?: number; /** What it all comes to. */ all?: number; /** It says what things cost. */ priced?: boolean }
export interface InvoiceLine { id: string; code?: string; bars?: string; name: string; unit?: string; count: number; /** The whole line. */ sum?: number }
/** What one money is worth in another from a day on: 1 of it is so much of ours, or 1 of ours so much of it. `rate` as somebody typed it, so nothing of it is lost. */
export interface Rate { id: string; currency: string; rate: string; per: 'ours' | 'theirs'; from: string; by: string; at: number; /** Where it was read, when nobody typed it. */ source?: string }

export interface SupplierBank {
  id: string; revision: string; by: string; at: number; days: number; changedAt?: number; primary?: string; last?: string
  accounts: { id: string; bank: string; last: string; active: boolean; createdBy: string; createdAt: number }[]
}

export type ShipmentCostKind = 'freight' | 'duty' | 'port' | 'insurance' | 'customs' | 'inland' | 'other'
export interface ShipmentCost {
  id: string; kind: ShipmentCostKind; words: string; cents: number; by: BuyTop['by']; of?: Abroad; day: string
  state: 'pending' | 'posted' | 'removed'; byWho: string; at: number
}
export interface ShipmentAdjustment {
  id: string; costId: string; buy: string; buyNumber: string; cents: number
  lines: { lineId: string; stock: string; cents: number }[]
  state: 'proposed' | 'approved' | 'rejected'; by: string; at: number; decidedBy?: string; decidedAt?: number; why?: string
}
/** One import shipment grouping several purchases with shared freight, duty and port costs (`buying/shipments.ts`). */
export interface Shipment {
  id: string; number: string; name: string; state: 'open' | 'closed' | 'cancelled'; day: string; currency: string
  rate?: { rate: string; per: Rate['per']; on: string }; buys: string[]; weights?: Record<string, number>
  costs: ShipmentCost[]; adjustments: ShipmentAdjustment[]; note?: string
  steps: { to: 'open' | 'closed' | 'cancelled'; by: string; at: number; why?: string }[]; by: string; at: number
}

export const buying = defineModuleKinds({
  id: 'buying',
  source: ({ get, raw }) => ({
    nightOrders: () => get('/modules/buying/night'),
    supplierBank: (body) => raw('/modules/buying/supplier-bank', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
    supplierCredits: (body) => raw('/modules/buying/credits', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
    shipments: (body) => raw('/modules/buying/shipments', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
  }),
  page: { group: 'shelf', after: 'stock' },
  asks: true,
  finds: true,
  kinds: {
    supplierBank: kind<SupplierBank>(null),
    supplierCredit: kind<SupplierCredit>('rows'),
    shipment: kind<Shipment>('rows'),
    buy: kind<Buy>('rows', { href: (id) => to('buying', id) }),
    invoice: kind<Invoice>('rows'),
    rate: kind<Rate>(null),
  },
})

declare module '../base/kind.ts' {
  interface HouseFields {
    /** Before the shop opens a draft order for each supplier with things running low, in the name of `by` (`buying/night.ts`). Off unless somebody says so. */ nightBuys?: { by: string; last?: string }
  }
  interface SourceFields {
    nightOrders?(): Promise<{ due: boolean; lines: number }>
    supplierBank?(body: object): Promise<Response>
    supplierCredits?(body: object): Promise<Response>
    shipments?(body: object): Promise<Response>
  }
}
