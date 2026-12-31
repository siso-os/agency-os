// origin: siso build. Kinds owned by Pay: wages, pay terms, commission shares, and monthly pay runs.
import { defineModuleKinds, kind, to } from '../base/kind.ts'

/** What an hour of somebody costs, by their id, in whole cents. `week` is what a week of all of them may cost. */
export interface Wage { id: string; cents: number; by: string; at: number }
/** What somebody is paid, from a day on, until the day of the next one (`pay/run.ts`). `cents` is for an hour or for a month; one who is paid by what they sell
 *  has none. `always`: more or less every month, whatever they did. */
export interface Terms { id: string; who: string; from: string; is: 'hour' | 'month' | 'sales'; cents: number; always?: { id: string; words: string; cents: number }[]
  /** By the hour: what is worked past so many hours of a week is paid at so much of the rate, in hundredths of a percent. */ over?: { after: number; bps: number }
  /** A shift longer than so many minutes that has no break written down loses so many. */ pause?: { over: number; takes: number }
  /** They are paid in this money, at the rate of the house for the day (`House.rates`). Left out: in the money of the house. */ in?: string
  by: string; at: number }
/** An amount as it goes out in another money, with the rate it was counted at. */
export interface Abroad { currency: string; rate: string; per: 'ours' | 'theirs'; on: string; cents: number }
/** A share of what was sold, from a day on: `bps` in hundredths of a percent. A later one for the same people and the same things takes its place, and one without
 *  `bps` ends it. Nobody named: everybody who sells. `kind` is the kind of customer. */
export interface Share { id: string; from: string; bps?: number; who?: string; channel?: string; group?: string; kind?: string; /** Of what it earned, not of what it sold for. */ earned?: true
  /** Standalone client invoices, optionally credited to someone other than their author. */
  invoice?: true; recipient?: string
  /** Source owners and the sales percentage are effective from the same date as this rule. */
  owners?: { source: string; who: string }[]; sales?: number; allSources?: true; trial?: number
  /** A large line gives more: from so many cents of it on, this much. */ steps?: { over: number; bps: number }[]; by: string; at: number }
/** One month's pay for everybody. `id` is `${month}.${n}`: once it is agreed nothing in it changes, and what was wrong is put right by the next one of that month.
 *  Everybody sees their own line of an agreed one, and nobody else's. */
export interface PayRun { id: string; month: string; n: number; state: 'draft' | 'asked' | 'yes' | 'no'; once: PayOnce[]; lines: PayLine[]; /** Why there is another one. */ why?: string; by: string; at: number; said?: { by: string; at: number; why?: string }; paid?: { on: string; by: string; at: number }; /** Individual payments, advances, corrections and refunds against this run. Append-only: paid lines are never edited or removed. */ payments?: PayRunPayment[] }
/** One payment, advance, correction or refund against a person in a month's pay run. Positive pays out; negative takes back. */
export interface PayRunPayment { id: string; who: string; kind: 'advance' | 'part' | 'correction' | 'refund'; cents: number; on: string; by: string; at: number; note?: string; for?: string }
/** More or less, this month only. */
export interface PayOnce { id: string; who: string; words: string; cents: number }
export interface PayLine { who: string; parts: PayPart[]; sum: number; /** What was agreed for this month already. */ before: number; /** What was paid for it by the week already. */ weeks?: number; due: number; in?: Abroad }
/** How a line came to its sum. `n`: hours in hundredths, or days; `of`: the days of the whole month; `off`: minutes
 *  taken off for breaks nobody wrote down. `over`: hours past the usual ones, at `bps` of the rate. */
export interface PayPart { is: 'hours' | 'over' | 'off' | 'month' | 'always' | 'once' | 'share' | 'back'; cents: number; n?: number; of?: number; rate?: number; words?: string; base?: number; bps?: number; many?: number; share?: string; channel?: string; group?: string; kind?: string; off?: number
  split?: { role: 'sales' | 'marketing'; percent: number }; trial?: number
  /** The agreed sale claim this `once` pays. */ claim?: string
  /** Of what it earned. */ earned?: true }

export const pay = defineModuleKinds({
  id: 'pay',
  page: { part: 'wages', group: 'team', sideGroup: 'team', after: 'time' },
  asks: true,
  kinds: {
    wage: kind<Wage>('wages'),
    terms: kind<Terms>('wages'),
    share: kind<Share>('wages'),
    payrun: kind<PayRun>('wages', { href: (id) => to('pay', id) }),
  },
})
