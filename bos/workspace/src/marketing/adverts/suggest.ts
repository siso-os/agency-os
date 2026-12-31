import { minorDigits } from '@siso-blocks/bos'
import type { World } from '../../base/line.ts'
import { campaigns } from './campaigns.ts'
import { creative, CREATIVE } from './creative.ts'
import { budget } from './budget.ts'
import { addDays } from './stats.ts'

function period(here: World, at: number) {
  const { zone, currency } = here.one('house', 'house')!
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at)
  const end = addDays(today, -1)
  return { end, currency }
}
export function suggest(here: World, who: string, length: 7 | 14, at = Date.now()) {
  const { end, currency } = period(here, at)
  const groups = campaigns(here, who, length, end)
  if (!groups) return
  return { ...budget(groups, end, 10 ** minorDigits(currency)), end, currency }
}

export function compareNames(here: World, who: string, at = Date.now()) {
  const { end, currency } = period(here, at)
  const groups = campaigns(here, who, CREATIVE.days, end, 'fixed')
  if (!groups) return
  const dictionary = here.one('adNames', 'adverts')
  return { end, currency, tables: creative(groups, dictionary) }
}
