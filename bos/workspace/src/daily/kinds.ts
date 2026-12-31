// origin: siso build. The kinds of data Day report keeps (`daily`) and the tiny facts the first page needs.
import { defineModuleKinds, kind } from '../base/kind.ts'

/** The report of one person's day. `id` is `${who}.${day}`. What was seen, when it came and whether it was late is written by whoever keeps the book (`daily/day.ts`). */
export interface Daily { id: string; who: string; day: string; saw: Seen[]; good?: string; hard?: string; at: number; late?: true }
export type SeenIs = 'minutes' | 'sold' | 'answers' | 'calls' | 'lists' | 'steps' | 'rows' | 'waits'
/** Of what was sold: `cents` without tax, `back` what came back that day, both by the rule of the pay page (`pay/sold.ts`). A report without `back` is an old one: it
 *  counted what was ordered that day, with tax, and took no return off. */
export interface Seen { is: SeenIs; n: number; cents?: number; back?: number }

export const daily = defineModuleKinds({
  id: 'daily',
  page: { part: 'hours', group: 'team', after: 'pay' },
  asks: true,
  kinds: {
    daily: kind<Daily>('hours'),
  },
})
