// origin: siso build. The kinds of data Made to order keeps (`commission`) and the tiny facts the first page needs.
import { defineModuleKinds, kind, saidAt, to } from '../base/kind.ts'

/** Something made to order for one customer (`bespoke/`): their wish, who makes it, each version of it and who said yes to that. What it costs and what is paid of
 *  it stands on its `order` and nowhere else, and so does the part that has to be here before anybody begins. */
export interface Commission { id: string; number: string; who: string; row?: string; phone?: string; email?: string; /** The talk with them. */ thread?: string; title: string; words: string; /** Written on it, or said in it, letter by letter. */ exact?: string; /** What must not be. */ avoid?: string; pics?: string[]
  sort?: string; size?: string; fast?: true; /** The day they hope for. */ wants?: string; /** The day we said. */ day?: string; maker?: string; state: CommissionState; steps: CommissionStep[]; order?: string; /** Nothing is asked for it. */ free?: true
  tries: CommissionTry[]; marks: CommissionMark[]; whose?: string; /** Their page of it. */ key: string; /** They asked for it themselves. */ web?: true; by: string; at: number }
export type CommissionState = 'asked' | 'agreed' | 'making' | 'check' | 'ready' | 'over' | 'off'
/** `past`: it went on without that money, because somebody who leads said so, and why. */
export interface CommissionStep { id: string; to: CommissionState; by: string; at: number; why?: string; past?: 'first' | 'rest' }
/** One version of it. `seen`: when they looked at it. `said`: their answer; `by` is who of us heard it, and empty when they gave it on their own page. */
export interface CommissionTry { id: string; file: string; film?: true; words?: string; by: string; at: number; seen?: number; said?: { yes: boolean; by: string; at: number; why?: string } }
/** A place on a version: across and down from 0 to 1, or a second of the film. */
export interface CommissionMark { id: string; try: string; x?: number; y?: number; sec?: number; words: string; by: string; at: number; done?: { by: string; at: number } }

export const bespoke = defineModuleKinds({
  id: 'bespoke',
  page: { part: 'orders', few: true, group: 'sell', after: 'after' },
  asks: true,
  finds: true,
  kinds: {
    commission: kind<Commission>('orders', {
      href: (id, _box, at) => saidAt(to('bespoke', id), at),
      name: (one) => one.title,
    }),
  },
})
