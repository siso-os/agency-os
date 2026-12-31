// origin: a partner's rules, taken over as code. Estimate the range of future reports from past forecast errors.
import type { Net } from '../../base/model.ts'
import { sumOf, addDays, shareAt, weekdayOf, daysTo } from './stats.ts'

export type Of = 'spent' | 'earned' | 'got'
export interface Flow extends Record<Of, number> { day: string }
export interface Band { low: number; is: number; high: number }
export interface Series {
  of: Of; read: 'read' | 'few-days' | 'thin'; lastWeek: number
  all: Band; days: Array<Band & { day: string }>; off?: number; offSimple?: number
}
export interface Ahead { net: Net; series: Series[]; days: number; until: string }
export const AHEAD = { days: 7, least: 35, on: 0.5, level: 14, shape: 56, tries: 28, low: 0.1, high: 0.9 }
export type AheadRules = typeof AHEAD

function interval(ratios: number[], rules: AheadRules) {
  const lower = shareAt(ratios, rules.low), upper = shareAt(ratios, rules.high)
  return (value: number): Band => ({ low: Math.round(lower * value), is: Math.round(value), high: Math.round(upper * value) })
}

function project(values: number[], first: number, end: number, rules: AheadRules) {
  const weekday = (i: number) => (first + i) % 7
  const start = Math.max(0, end - rules.shape)
  const buckets = Array.from({ length: 7 }, () => ({ total: 0, count: 0 }))
  let total = 0
  for (let i = start; i < end; i++) {
    const bucket = buckets[weekday(i)]!
    bucket.count++
    bucket.total += values[i]!
    total += values[i]!
  }
  const mean = total / (end - start)
  // Give each weekday two observations at the overall mean to stabilise short histories.
  const weights = buckets.map(({ count, total }) => count && mean > 0 ? 1 + (total / count / mean - 1) * (count / (count + 2)) : 1)
  const average = sumOf(weights) / 7
  const factor = (i: number) => average > 0 ? weights[weekday(i)]! / average : 1
  const startLevel = Math.max(0, end - rules.level)
  const recent = values.slice(startLevel, end).map((amount, i) => amount / (factor(startLevel + i) || 1)).sort((a, b) => a - b)
  const sample = recent.length < 5 ? recent : recent.slice(1, -1)
  const baseline = sumOf(sample) / (sample.length || 1)
  return Array.from({ length: rules.days }, (_, i) => baseline * factor(end + i))
}

export function ahead(net: Net, flow: readonly Flow[], until: string, rules: AheadRules = AHEAD): Ahead {
  const reports = new Map<string, Flow>()
  let start: string | undefined
  for (const row of flow) {
    if (row.day > until) continue
    reports.set(row.day, row)
    if ((!start || start > row.day) && (row.earned > 0 || row.got > 0 || row.spent > 0)) start = row.day
  }
  const days = start ? daysTo(start, until) + 1 : 0, first = weekdayOf(start ?? until)
  const calendar = Array.from({ length: days }, (_, i) => reports.get(addDays(start!, i)))
  function estimate(of: Of): Series {
    const values = calendar.map(row => row?.[of] ?? 0)
    const empty: Series = { of, lastWeek: sumOf(values.slice(-7)), all: { is: 0, low: 0, high: 0 }, days: [], read: 'few-days' }
    if (days < rules.least) return empty
    const active = values.slice(-rules.shape).filter(value => value > 0).length
    if (active < rules.on * Math.min(days, rules.shape)) return { ...empty, read: 'thin' }
    const trials = Math.min(rules.tries, days - rules.days - 27)
    if (trials < 10) return empty
    const daily: number[] = [], totals: number[] = []
    let actual = 0, error = 0, repeat = 0
    for (let lag = 0; lag < trials; lag++) {
      const cutoff = days - rules.days - lag
      const forecast = project(values, first, cutoff, rules), total = sumOf(forecast)
      if (total > 0) totals.push(sumOf(values.slice(cutoff, cutoff + rules.days)) / total)
      forecast.forEach((prediction, i) => {
        const observed = values[cutoff + i]!
        if (prediction > 0) daily.push(observed / prediction)
        actual += observed
        error += Math.abs(prediction - observed)
        repeat += Math.abs(values[cutoff + i - 7]! - observed)
      })
    }
    const future = project(values, first, days, rules), bounds = interval(daily, rules)
    return { ...empty, read: 'read', all: interval(totals, rules)(sumOf(future)),
      days: future.map((value, i) => ({ day: addDays(until, i + 1), ...bounds(value) })),
      ...(actual > 0 ? { off: error / actual, offSimple: repeat / actual } : {}) }
  }
  return { net, until, days, series: [estimate('spent'), estimate('earned'), estimate('got')] }
}
