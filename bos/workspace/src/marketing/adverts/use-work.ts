// origin: a partner's screen, taken over as code and set on the box. What to do about the adverts, worked out in this browser. One curve costs a tenth of a
// second, so they are drawn one at a time between two frames; after that the same days cost nothing.
import { useEffect, useMemo, useState } from 'react'
import { minorDigits } from '@siso-blocks/bos'
import { getLocale, intlLocale } from '@siso-blocks/ui'
import type { Advert } from '../../base/model.ts'
import { minor } from '../../money/sums.ts'
import { lineOf } from './more.ts'
import { coinsOf, countsOf, lastDay, spendersOf, workOf, type Work } from './today.ts'
import type { Back } from './weeks.ts'

export function useWork(adverts: Advert[], currency: string, on = true): Work | undefined {
  const [ready, setReady] = useState<Advert[]>()
  useEffect(() => {
    if (!on || ready === adverts) return
    const those = adverts.filter((one) => one.currency === currency && !one.off), until = lastDay(those), counts = countsOf(those, until), left = until ? spendersOf(those, until, counts) : []; let timer = 0
    const step = () => { const one = left.shift(); if (!one) { setReady(adverts); return } lineOf(one, until, counts); timer = window.setTimeout(step, 0) }
    timer = window.setTimeout(step, 0); return () => window.clearTimeout(timer)
  }, [adverts, currency, on, ready])
  return useMemo(() => (ready ? workOf(ready, currency) : undefined), [ready, currency])
}
/** A figure with so many places after its mark: "2,1". */
export const upTo = (n: number, digits = 1) => new Intl.NumberFormat(intlLocale(getLocale()), { maximumFractionDigits: digits }).format(n)
/** An amount in as few signs as it can be read in: "1,4 triệu", "843 nghìn", "$140", "£12.40". */
export function short(cents: number, currency: string, places?: number): string {
  const n = cents / 10 ** minorDigits(currency), size = Math.abs(n), vi = getLocale() === 'vi', say = (value: number, digits: number) => new Intl.NumberFormat(intlLocale(getLocale()), { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value)
  if (currency === 'VND' && vi) return size >= 1e9 ? `${say(n / 1e9, 1)} tỷ` : size >= 1e6 ? `${say(n / 1e6, 1)} triệu` : size >= 1e3 ? `${say(Math.round(n / 1e3), 0)} nghìn` : minor(Math.round(cents), currency, true)
  if (size >= 1e5) return new Intl.NumberFormat(intlLocale(getLocale()), { style: 'currency', currency, currencyDisplay: 'narrowSymbol', notation: 'compact', maximumFractionDigits: 1 }).format(n)
  const digits = places ?? (size >= 20 || Number.isInteger(n) ? 0 : minorDigits(currency)); return new Intl.NumberFormat(intlLocale(getLocale()), { style: 'currency', currency, currencyDisplay: 'narrowSymbol', minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n)
}
/** Amounts that stand under each other: all whole, or all exact when one of them is so small that it needs its cents. */
export function evenly(all: readonly (number | undefined)[], currency: string): (cents: number) => string { const unit = 10 ** minorDigits(currency), exact = all.some((one) => one !== undefined && one > 0 && one < 10 * unit) && all.every((one) => (one ?? 0) < 1000 * unit); return (cents) => short(cents, currency, exact ? minorDigits(currency) : 0) }
/** What came back, as money for one round step of it; or what one result costs. */
export function backWords(back: Pick<Back, 'of'>, n: number, currency: string): string { return back.of === 'each' ? short(Math.round(n), currency) : minor(Math.round(n * coinsOf(currency).step), currency, true) }
export const coin = (currency: string) => minor(coinsOf(currency).step, currency, true)
