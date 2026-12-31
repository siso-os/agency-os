// origin: siso build. The kind Repeating bills keeps (`repeat`), and its page.
import { defineModuleKinds, kind, to } from '../base/kind.ts'
import type { Bill } from '../base/model.ts'

export type Every = 'week' | 'month' | 'quarter' | 'year'
/** `month`: what it was worth a month from then on, before tax, in whole cents. What came, grew, shrank and left is read from these and never guessed later. */
export interface RepeatStep { customer?: true; to: 'on' | 'changed' | 'rest' | 'end'; by: string; at: number; month: number; why?: string }
/** A bill that goes out again and again until somebody stops it. */
export interface Repeat {
  id: string
  who: string
  row?: string
  email?: string
  address?: string
  lines: Bill['lines']
  tax: string
  off?: Bill['off']
  taxIn?: Bill['taxIn']
  currency: string
  note?: string
  every: Every
  /** The day the rhythm is counted from: a rhythm from 31 January falls on the last day of shorter months and on the 31st again after them. */
  from: string
  /** The day the next bill goes out. */
  next: string
  /** The last day a bill may go out. */
  until?: string
  /** A first bill for the days before the rhythm begins: they pay for the part of the time they had. */
  part?: { from: string; until: string }
  /** The bill is for the time that has passed, not for the time ahead. */
  behind?: true
  /** On the next bill only: a set-up fee, or what a change in the middle of a month comes to. */
  once?: Bill['lines']
  /** So many days to pay. */
  due: number
  /** It goes to them by itself. Otherwise it lies ready as a draft and somebody looks at it first. */
  send: boolean
  /** It rests by itself while so many of its bills are late. */
  stopAt?: number
  state: 'on' | 'rest' | 'end'
  /** A proposed unit price, kept apart from the lines used by the bill writer. */
  proposal?: { id: string; at: number; row: string; line: string; was: number; price: number; answer?: { yes: boolean; by: string; at: number } }
  steps: RepeatStep[]
  by: string
  at: number
}

export const repeats = defineModuleKinds({
  id: 'repeats',
  page: { part: 'bills', few: true, group: 'purse', after: 'money' },
  asks: true,
  finds: true,
  kinds: {
    repeat: kind<Repeat>('bills', { href: (id) => to('repeats', id), name: (one) => one.who }),
  },
})
