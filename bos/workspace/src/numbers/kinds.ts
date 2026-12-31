// origin: siso build. Kinds and menu metadata for Numbers. Browser-safe, zero React/server imports.
import { defineModuleKinds, kind, to } from '../base/kind.ts'
import type { Test } from '../base/model.ts'

/** How facts are boiled down into one number. Left out: the source's natural default (sum or count). */
export type Calc = 'count' | 'sum' | 'avg' | 'median' | 'share'
/** A filter shared by a whole report page or kept on one question. */
export interface BoardFilter {
  /** Only the last N business days (in `house.zone`). */
  days?: number
  from?: string
  until?: string
  shop?: string
  who?: string
  channel?: string
  product?: string
  group?: string
  customer?: string
  state?: string
  currency?: string
  wire?: string
}
/** What a card, a goal or an alarm asks of what is already here (`numbers/facts.ts` answers it). */
export interface Question {
  of: 'table' | 'money' | 'hours' | 'customers' | 'checks' | 'agents' | 'orders' | 'lines' | 'buyers' | 'payments' | 'stock'
  /** Which table, or which checklist. */
  table?: string
  /** Only the rows this view shows, and only those that pass these too. */
  view?: string
  tests?: Test[]
  any?: boolean
  /** Plain filters across any source (shop, person, channel, product, group, customer, state, currency, days/from/until). */
  only?: BoardFilter
  /** A field of the table; for the others a word such as `in`, `late`, `wait`, `total`, `qty`. Left out: default figure or count. */
  figure?: string
  average?: boolean
  calc?: Calc
  /** A field, or `who`, `shop`, `channel`, `product`, `group`, `customer`, `way`, `do`, `state`, `wire`, `list`, `row`, `team`: one part for each. */
  by?: string
  /** Second split for a crosswise (pivot) table. */
  then?: string
  /** The date a row counts on (`made`: the day it was put in), by which stretch of time, and how many of them back. */
  date?: string
  step?: 'day' | 'week' | 'month'
  many?: number
  /** Compare with the stretch before (`prev`) or the same stretch last year (`year`). */
  compare?: 'prev' | 'year'
}
export type Drawn = 'number' | 'line' | 'bars' | 'stack' | 'stream' | 'lines' | 'slope' | 'lying' | 'ring' | 'hundred' | 'nest' | 'spread' | 'ridge' | 'year' | 'list' | 'table' | 'pivot'
/** A board of numbers. Its cards say themselves which one they stand on, so two people can work on one board. */
export interface Panel { id: string; name: string; order: number; by: string; at: number }
/** `wide` is of twelve; `tall` stands as high as two low ones. */
export interface Card { id: string; panel: string; order: number; ask: Question; as?: Drawn; name?: string; wide: number; tall?: boolean; /** It shows how this goal stands. */ goal?: string; by: string; at: number }
/** A figure somebody wants to reach. With `until` once, by that day; with `every` again each week or month. `who` looks after it. */
export interface Goal { id: string; name: string; ask: Question; from: string; until?: string; every?: 'week' | 'month'; /** Where it stood at the start. */ start: number; to: number; who: string; by: string; at: number
  /** Reached: when, what it stood at, and whose work it was. It stays so whatever comes after. */
  won?: { at: number; value: number; who: string[] } }
/** A scheduled report email: every day, week or month, to chosen people, with figures in the text and a CSV or XLSX attached. */
export interface Digest {
  id: string; name: string
  /** Which board (`panel`), ready page (`ready`), or single `card` to send. */
  panel?: string; ready?: string; card?: string
  /** Optional board filter kept on the schedule. */
  filter?: BoardFilter
  every: 'day' | 'week' | 'month'
  /** Local hour in `house.zone` (0..23, default 8). */
  hour?: number
  /** Day of the week (1 is Monday) for `week`, day of the month for `month` (31: its last). */
  onDay?: number
  /** Whom it goes to. What each of them may see is asked again before every mail. */
  to: string[]
  file: 'csv' | 'xlsx'
  on: boolean
  /** The day it was last due and went. */
  last?: string
  by: string; at: number
}
/** A threshold alert: tell chosen people once whenever a figure crosses over or under `bound`. */
export interface Alarm {
  id: string; name: string
  ask: Question
  card?: string
  way: 'over' | 'under'
  bound: number
  currency?: string
  to: string[]
  mail?: boolean
  on: boolean
  /** It is past its line, and was told. */
  crossed?: boolean
  firedAt?: number
  firedValue?: number
  by: string; at: number
}

export const numbers = defineModuleKinds({
  id: 'numbers',
  page: { part: 'numbers', group: 'keep', sideGroup: 'alone' },
  finds: true,
  kinds: {
    panel: kind<Panel>('numbers'),
    card: kind<Card>('numbers', { href: (id) => to('numbers', 'card', id) }),
    goal: kind<Goal>('numbers', { href: (id) => to('numbers', 'goal', id), name: (one) => one.name }),
    digest: kind<Digest>('numbers', { href: (id) => to('numbers', 'send', id), name: (one) => one.name }),
    alarm: kind<Alarm>('numbers', { href: (id) => to('numbers', 'send', id), name: (one) => one.name }),
  },
})
