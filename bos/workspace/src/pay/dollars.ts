// origin: siso build. What a dollar is worth to this house: AI and other outside services are billed in dollars, and the house keeps its own money.
import { useMemo } from 'react'
import { useAll, useBox, useHouse, type Box } from '../base/box.ts'
import type { Rate } from '../base/model.ts'
import { dayKey } from '../fields/values.ts'
import { abroad, rateOn, ratesOf } from './abroad.ts'

/** The dollar rate that holds today, followed as it is written. */
export function useDollarRate(): { today: string; now: Rate | undefined } {
  const box = useBox(), house = useHouse(), written = useAll('rate'), rates = useMemo(() => ratesOf(box), [box, house, written]), today = dayKey(Date.now())
  return { today, now: rateOn(rates, 'USD', today) }
}
/** Turns whole minor units of the house into whole dollar cents; null where nobody wrote down what a dollar is worth. */
export function dollarCents(box: Pick<Box, 'one' | 'all'>, at: number): ((minor: number) => number) | null {
  const home = box.one('house', 'house')?.currency ?? 'USD'
  if (home === 'USD') return (minor) => minor
  const rate = rateOn(ratesOf(box), 'USD', dayKey(at))
  return rate ? (minor) => abroad(minor, home, rate).cents : null
}
