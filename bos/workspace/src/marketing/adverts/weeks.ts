// origin: siso build. The one figure over the adverts: what came back for each coin in the last four weeks, against the eight weeks before them, and the same
// week by week. Where nobody counts sales it is what one result costs, and then less is better.
import type { Advert } from '../../base/model.ts'
import { addDays } from './stats.ts'
import { cameOf, countsOf, lastDay } from './today.ts'

export const LAST = 28, WEEKS = 12
export interface Back { of: 'back' | 'each'; is: number; /** The eight weeks before; nothing where they have too few days to say. */ usual?: number; spent: number; earned: number; got: number; until: string; /** The oldest first, each by its last day; a week without spending has no figure. */ weeks: { at: string; n?: number }[] }
/** `adverts`: those paid in one kind of money. */
export function backOf(adverts: readonly Advert[]): Back | undefined {
  const until = lastDay(adverts); if (!until) return
  const days = adverts.flatMap((one) => one.days), of = countsOf(adverts, until) === 'sales' ? 'back' : 'each', now = cameOf(days, addDays(until, 1 - LAST), until), is = now[of]; if (is === undefined) return
  const from = addDays(until, 1 - WEEKS * 7), had = new Set(days.filter((one) => one.day >= from && one.day <= addDays(until, -LAST) && one.spent > 0).map((one) => one.day)).size, usual = had >= LAST ? cameOf(days, from, addDays(until, -LAST))[of] : undefined
  const weeks = Array.from({ length: WEEKS }, (_, n) => { const at = addDays(until, (n + 1 - WEEKS) * 7), figure = cameOf(days, addDays(at, -6), at)[of]; return { at, ...(figure === undefined ? {} : { n: figure }) } }), first = weeks.findIndex((one) => one.n !== undefined)
  return { of, is, ...(usual === undefined ? {} : { usual }), spent: now.spent, earned: now.earned, got: now.got, until, weeks: weeks.slice(first) }
}
/** How far it lies from the usual, in hundredths; nothing worth a word under three. */
export function apart({ of, is, usual }: Pick<Back, 'of' | 'is' | 'usual'>): { by: number; up: boolean; good: boolean } | undefined { if (!usual) return; const by = Math.round((is / usual - 1) * 100); return Math.abs(by) < 3 ? { by: 0, up: false, good: true } : { by: Math.abs(by), up: by > 0, good: by > 0 === (of === 'back') } }
