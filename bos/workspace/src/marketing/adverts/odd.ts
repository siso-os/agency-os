// origin: a partner's rules, taken over as code. Compare campaigns on their latest available reporting date.
import type { Net, AdvertDay } from '../../base/model.ts'
import { weekdayOf, spread, middle, daysTo, addDays } from './stats.ts'

export type Sure = 'not' | 'fairly' | 'sure'
export type What = 'spent' | 'each' | 'back' | 'rate'
export const WHATS: readonly What[] = ['spent', 'each', 'back', 'rate']
export const ODD = {
  least: { spent: 0.1, each: 0.12, back: 0.15, rate: 0.08 } as Record<What, number>,
  days: 21, back: 56, perWeekday: 3, got: 3, shown: 300, sold: 0.7,
  far: 3.5, fairlyDays: 28, sureDays: 42, sureFar: 6, most: 5,
}
export type OddRules = typeof ODD
export interface Running { id: string; net: Net; name: string; until?: string; days: readonly AdvertDay[] }
interface Evaluation {
  what: What; is: number; low: number; usual: number; high: number
  bad: boolean; up: boolean; far: number; from: number; money: number; sure: Sure
}
export interface Odd extends Evaluation { id: string; name: string; net: Net; day: string }
export interface Odds { adverts: number; checked: number; more: number; odd: Odd[] }

function distribution(history: AdvertDay[], measure: (row: AdvertDay) => number | undefined, rules: OddRules) {
  const groups = Array.from({ length: 7 }, () => [] as number[])
  const readings: number[] = []
  for (const row of history) {
    const value = measure(row)
    if (value === undefined) continue
    groups[weekdayOf(row.day)]!.push(value)
    readings.push(value)
  }
  if (readings.length < rules.days) return
  const global = middle(readings)
  const offsets = groups.map(group => group.length < rules.perWeekday ? 0 : middle(group) - global)
  const residuals = groups.flatMap((group, i) => group.map(value => value - offsets[i]!))
  const center = middle(residuals)
  return { offsets, center, deviation: spread(residuals, center), from: readings.length }
}

export function against(advert: Running, day: string, what: What, coin: number, rules: OddRules = ODD): Evaluation | null {
  const start = addDays(day, -rules.back)
  const history = advert.days.filter(row => row.spent > 0 && start <= row.day && row.day < day)
  if (history.length < rules.days) return null
  const row: AdvertDay = advert.days.find(item => item.day === day) ?? { day, pressed: 0, shown: 0, spent: 0, got: 0 }
  let padding = 0
  if (what === 'back') {
    const sales = history.map(item => item.earned ?? 0).filter(amount => amount > 0)
    if (!sales.length || sales.length < rules.sold * history.length) return null
    padding = middle(sales) * 0.1
  }
  if (what === 'each' && middle(history.map(item => item.got)) < rules.got) return null
  function measure(item: AdvertDay) {
    if (what !== 'spent' && item.spent <= 0) return
    switch (what) {
      case 'each': return Math.log(item.spent / (0.5 + item.got))
      case 'rate': return item.shown >= rules.shown ? Math.log((0.5 + item.pressed) / item.shown) : undefined
      case 'spent': return Math.log(Math.max(coin, item.spent))
      case 'back': return Math.log((padding + (item.earned ?? 0)) / item.spent)
    }
  }
  const observed = measure(row)
  if (observed === undefined) return null
  const stats = distribution(history, measure, rules)
  if (!stats) return null
  const { center, offsets, from, deviation } = stats, offset = offsets[weekdayOf(day)]!
  const scale = Math.max(deviation, rules.least[what]), distance = (observed - offset - center) / scale
  const value = (z: number) => Math.max(0, Math.exp(center + offset + z * scale) - (what === 'back' ? padding / row.spent : 0))
  const usual = value(0), up = distance >= 0
  const is = { spent: row.spent, each: row.spent / Math.max(1, row.got), back: (row.earned ?? 0) / row.spent, rate: row.pressed / row.shown }[what]
  const exposure = { spent: row.spent - usual, each: row.spent - row.got * usual, rate: row.spent * (1 - is / usual), back: (usual - is) * row.spent }[what]
  const confident = from >= rules.sureDays && Math.abs(distance) >= rules.sureFar
  return { what, from, up, is, usual, low: value(-rules.far), high: value(rules.far), far: Math.round(distance * 10) / 10,
    money: Math.round(Math.abs(exposure)), bad: what === 'spent' || (what === 'each' ? up : !up),
    sure: confident ? 'sure' : from >= rules.fairlyDays ? 'fairly' : 'not' }
}

export function odds(adverts: readonly Running[], until: string, coin: number, rules: OddRules = ODD): Odds {
  const result: Odds = { odd: [], more: 0, checked: 0, adverts: 0 }
  for (const campaign of adverts) {
    const { id, name, net } = campaign, day = campaign.until && campaign.until < until ? campaign.until : until
    if (!campaign.days.some(row => row.spent > 0 && [0, 1, 2].includes(daysTo(row.day, day)))) continue
    result.adverts++
    for (const metric of WHATS) {
      const score = against(campaign, day, metric, coin, rules)
      if (!score) continue
      result.checked++
      if (Math.abs(score.far) >= rules.far) result.odd.push({ id, name, net, day, ...score })
    }
  }
  result.odd.sort((a, b) => a.bad !== b.bad ? (a.bad ? -1 : 1) : b.money - a.money || a.id.localeCompare(b.id))
  result.more = Math.max(0, result.odd.length - rules.most)
  result.odd = result.odd.slice(0, rules.most)
  return result
}
