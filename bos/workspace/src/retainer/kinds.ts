// origin: siso build. The kinds of data agreed work by the month keeps (`deal`), and its tiny first-page metadata.
import { defineModuleKinds, kind, to } from '../base/kind.ts'

/** Work agreed by the month (`retainer/`): whose it is, who leads it, and the terms, each from its day on. The latest that has begun holds; one that is over is
 *  never written over. What was done for them is read off hours, tasks, visits and pieces, and is kept here only once a month was sent. */
export interface Monthly {
  id: string
  /** This schedule already invoices the monthly base. */
  repeat?: string
  /** The client checklist round created with this agreement, if any. */
  onboarding?: string
  who: string
  /** The customer it is. */
  row?: string
  /** Who leads it. */
  whose: string
  terms: MonthlyTerm[]
  /** Half days a week that somebody keeps free for it. Nobody named: whoever leads it does all of it. */
  crew?: Record<string, number>
  /** Work that does not count, and why. */
  aside: MonthlyAside[]
  months: MonthlySent[]
  asks: MonthlyAsk[]
  /** Its last day, and why when somebody said so. */
  ends?: { day: string; why?: string; by: string; at: number }
  /** Their own page of it, and whether it can be opened. */
  key: string
  open?: true
  by: string
  at: number
}
/** `hours`: `many` is minutes. `care`: nothing is counted. */
export type MonthlyUnit = 'hours' | 'pieces' | 'visits' | 'care'
/** `many` and `cents` are for a whole month. `word`: what a piece is called here. `rest`: what is left over is gone, stays for one more month, or is saved up. `more`: what an
 *  hour or a piece over it costs; left out, they are asked first. `notice`: so many days before it can end. */
export interface MonthlyTerm { id: string; from: string; unit: MonthlyUnit; many: number; word?: string; cents: number; rest: 'gone' | 'once' | 'saved'; more?: number; notice: number; by: string; at: number }
export interface MonthlyAside { id: string; /** What it is about, as `retainer/work.ts` calls it. */ item: string; why: string; by: string; at: number; /** It counts after all. */ back?: { by: string; at: number } }
/** A month as they got it. It stays so: hours somebody agrees to afterwards stand on the next one. `did` is what they read; `items` is all that was counted. */
export interface MonthlySent { id: string; month: string; unit: MonthlyUnit; base: number; came: number; used: number; left: number; over: number; cents: number; /** What was over, in cents. */ extra: number; items: string[]; did: MonthlyDid[]; note?: string; bill?: string; by: string; at: number }
export interface MonthlyDid { words: string; day: string; many?: number }
/** Something new they asked for, and what it would use up. `by` is empty when they asked on their own page. */
export interface MonthlyAsk { id: string; words: string; many: number; by: string; at: number; said?: { yes: boolean; by: string; at: number; why?: string }; /** The task it became. */ row?: string }

export const retainer = defineModuleKinds({
  id: 'retainer',
  page: { part: 'customers', few: true, group: 'purse', after: 'debts' },
  asks: true,
  finds: true,
  kinds: {
    deal: kind<Monthly>('customers', {
      href: (id) => to('retainer', id),
      name: (one) => one.who,
    }),
  },
})
