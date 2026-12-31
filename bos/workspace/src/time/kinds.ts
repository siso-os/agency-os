// origin: siso build. Kinds owned by Time: shifts, days off (leave), and handed-in weeks.
import { defineModuleKinds, kind, to } from '../base/kind.ts'
import type { Abroad, PayOnce, PayPart, Share, Terms } from '../pay/kinds.ts'

/** Time worked. Without an `end` the clock is running. `rest` is minutes not worked in between, `on` the row it went to. */
export interface Shift { id: string; who: string; start: number; end?: number; rest?: number; on?: string; note?: string; /** Put right by whoever leads them, oldest first: what stood before each, and why. */ fixes?: Fix[] }
/** `was` is null when the shift was never written down. A shift that ends as it starts: they were not there. */
export interface Fix { id: string; by: string; at: number; why: string; was: Pick<Shift, 'start' | 'end' | 'rest'> | null }
/** Days off: asked for, then yes or no. The days are "2026-12-23", both counted. */
export interface Leave { id: string; who: string; from: string; until: string; kind: 'holiday' | 'sick' | 'other'; note?: string; /** Private sick note file id (`file.of === 'leave/' + id`), seen only by them, their manager/approver, and owners. */ noteFile?: string; state: 'asked' | 'yes' | 'no'; at: number; by?: string; /** When answered. Older records only have the request time. */ answeredAt?: number; why?: string; /** One day, and only this half of it. */ half?: 'am' | 'pm'; /** It is more than they have left, and they asked all the same. */ over?: true; /** Says yes and no for them meanwhile. */ cover?: string }
/** One person's week, handed in. `id` is `${who} ${monday}`. Handed in or agreed, its hours no longer change; sent back, they do. */
export interface Week { id: string; who: string; monday: string; state: 'sent' | 'yes' | 'back'; minutes: number; at: number; by?: string; why?: string
  /** The minutes of each day, and what they came to when it was handed in (`pay/week.ts`). Whoever keeps the book counts them; nobody writes them. */
  days?: number[]; pay?: WeekPay
  /** Set by whoever looks at it: their share of what they sold in this week, and what is put on or taken off. */ bps?: number; once?: PayOnce[]
  /** What stood there when it was agreed. */ saw?: { minutes: number; cents?: number }
  /** Paid before the month was: how much of each month. */ paid?: { on: string; of: Record<string, number>; by: string; at: number }
  /** Individual payments, advances, corrections and refunds against this week. Lines are only added, never edited or removed. */ payments?: WeekPayment[] }
/** One payment, advance, correction or refund against a week. Positive pays out; negative takes back. */
export interface WeekPayment { id: string; kind: 'advance' | 'part' | 'correction' | 'refund'; cents: number; on: string; by: string; at: number; of: Record<string, number>; note?: string; for?: string }
/** What a week is worth, and how it came to that. `terms` and `shares` as they held: a later change does not touch them. `months`: how much of it belongs to which month. */
export interface WeekPay { parts: PayPart[]; sum: number; months: Record<string, number>; terms: Pick<Terms, 'is' | 'cents' | 'from' | 'over' | 'pause'>[]; shares?: Pick<Share, 'id' | 'bps' | 'channel' | 'group' | 'kind' | 'earned'>[]
  /** What nobody has written down yet: how they are paid, or what their money is worth. */ wants?: 'terms' | 'rate'; in?: Abroad }

export const time = defineModuleKinds({
  id: 'time',
  page: { part: 'hours', group: 'team', sideGroup: 'team', after: 'rota' },
  asks: true,
  finds: true,
  kinds: {
    shift: kind<Shift>('hours'),
    leave: kind<Leave>('hours'),
    week: kind<Week>('hours', { href: (id) => to('time', 'week', ...id.split(' ')) }),
  },
})
