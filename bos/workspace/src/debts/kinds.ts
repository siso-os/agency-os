// origin: siso build. The kinds of data Who owes keeps (`transit`, `odd`, `opening`) and the tiny facts the first page needs.
import { defineModuleKinds, kind } from '../base/kind.ts'
import type { PayWay } from '../base/model.ts'

/** Money that is on its way and not here yet: a transfer they say they made, or cash a carrier holds for us (`debts/way.ts`). It is not in the books:
 *  what comes of it is a payment, and that ends the wait by itself. It is only added to. `off`: it will not come after all. */
export interface Transit { collector?: 'supplier'; id: string; how: 'transfer' | 'carrier'; cents: number; currency: string; order?: string; bill?: string; /** Opening balance this transfer pays down. */ opening?: string; /** Who holds it. */ holder?: string; /** Their number for it. */ code?: string; /** The day it set out. */ on: string; /** Payments that already stood then, though their clock says the same moment or a later one: they are not this money arriving. */ before?: string[]; /** Expected day at the bank (YYYY-MM-DD); past this day the transfer is flagged late. */ expected?: string; by: string; at: number
  chased?: Chased[]; off?: { by: string; at: number; why: string } }
export interface Chased { id: string; by: string; at: number; how: 'app' | 'phone' | 'driver' | 'other'; words?: string; again?: string }
/** Something in the money that was let through without its paper: what about, why, and who looked at it since (`bank/odd.ts`). */
export interface Odd { id: string; on: { of: 'payment' | 'bill' | 'order' | 'entry' | 'row' | 'slip'; id: string }; /** Somebody did it without the second person that others need (`yes/gate.ts`). It says nothing about a paper. */ alone?: true; why: string; cents: number; currency: string; day: string; by: string; at: number; seen?: { by: string; at: number; words?: string }; off?: { by: string; at: number } }
/** A payment collected against an opening balance, or its reversal (`turns`). Append-only. */
export interface OpeningPay { id: string; amount: number; way: PayWay; on?: string; by: string; at: number; turns?: string; why?: string; /** No money moved: it was set against what we owed them (`trade/offset.ts`). */ offset?: string }
/** An opening balance from before this book began: its own counted row, never a dated invoice or sales revenue. */
export interface OpeningDebt { id: string; number: string; who: string; row?: string; cents: number; currency: string; on: string; /** Absent: nobody ever agreed on a day, so it is owed and never late. */ due?: string; words: string; paid?: OpeningPay[]; off?: { by: string; at: number; why: string }; by: string; at: number }

export const debts = defineModuleKinds({
  id: 'debts',
  page: { part: 'bills', group: 'purse', after: 'money' },
  kinds: {
    transit: kind<Transit>('bills'),
    odd: kind<Odd>('bills'),
    openingDebt: kind<OpeningDebt>('bills'),
  },
})

declare module '../base/kind.ts' {
  interface HouseFields {
    /** Days before an awaited bank transfer without an expected day is flagged late (1..60, default 3). */
    transferWaitDays?: number
  }
}
