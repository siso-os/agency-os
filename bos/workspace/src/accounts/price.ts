// origin: siso build. What we pay for an account, as an owner wrote it down, for a workspace that has no Spend book behind it. Pure.
import type { Cost } from './contract.ts'

/** `cents` each month or year. `renews` is a day it renews on; the next one is counted on from there, so nobody has to write it again. */
export interface Price { cents: number; currency: string; every: 'month' | 'year'; renews?: string }

const DAY = /^\d{4}-(0[1-9]|1[012])-(0[1-9]|[12]\d|3[01])$/
export const rightPrice = (one: Price): boolean => !!one && typeof one === 'object' && Object.keys(one).every((key) => ['cents', 'currency', 'every', 'renews'].includes(key)) && Number.isSafeInteger(one.cents) && one.cents > 0
  && /^[A-Z]{3}$/.test(one.currency) && (one.every === 'month' || one.every === 'year')
  && (one.renews === undefined || (DAY.test(one.renews) && new Date(`${one.renews}T00:00:00Z`).toISOString().slice(0, 10) === one.renews))

/** The first day from today on that it renews. One that renews on the 31st does so on the last day of a shorter month, and on the 31st again after it. */
export function nextRenewal({ renews, every }: Pick<Price, 'renews' | 'every'>, today: string): string | null {
  if (!renews) return null
  if (renews >= today) return renews
  const [year, month, day] = renews.split('-').map(Number) as [number, number, number], step = every === 'year' ? 12 : 1
  const at = (n: number) => { const first = new Date(Date.UTC(year, month - 1 + n * step, 1)), last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate(); first.setUTCDate(Math.min(day, last)); return first.toISOString().slice(0, 10) }
  const [thisYear, thisMonth] = today.split('-').map(Number) as [number, number], gone = Math.max(0, Math.floor(((thisYear - year) * 12 + thisMonth - month) / step))
  return at(gone) >= today ? at(gone) : at(gone + 1)
}
export const costOf = (id: string, price: Price, today: string): Cost => ({ id: `own:${id}`, currency: price.currency, monthly: price.every === 'year' ? Math.round(price.cents / 12) : price.cents, renew: nextRenewal(price, today) })
