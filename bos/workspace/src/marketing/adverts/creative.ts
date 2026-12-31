import type { Campaign } from './campaigns.ts'
import { defaults, naming, normalize } from './names.ts'
import { sumOf } from './stats.ts'

export const CREATIVE = { campaigns: 3, share: .03, coverage: .5, confidence: .90, transfer: .2, floor: .02, days: 28 }
const attributes = ['format', 'audience', 'angle', 'brand'] as const
type Attribute = typeof attributes[number]
export type Metric = 'sales' | 'results'
type Item = { spent: number; sales: number; orders: number; results: number; tags: Record<Attribute, string | null> }
type Status = 'better' | 'worse' | 'level' | 'insufficient'
interface Estimate { key: string; label: string; campaigns: number; spent: number; raw: number; adjusted?: number; low?: number; high?: number; status: Status; daily: number }
const total = (items: Item[], field: 'spent' | 'orders' | Metric) => sumOf(items.map(item => item[field]))

/** Invert the central normal probability by integration of its convergent series. */
function normal(probability: number) {
  let low = 0, high = 9
  for (let i = 0; i < 46; i++) {
    const x = (low + high) / 2
    let term = x, sum = x
    for (let j = 1; j < 150 && term > sum * Number.EPSILON; j++) {
      term *= x * x / (2 * j + 1)
      sum += term
    }
    if (Math.sqrt(2 / Math.PI) * Math.exp(-x * x / 2) * sum < probability) low = x
    else high = x
  }
  return high
}
function compare(items: Item[], attribute: Attribute, metric: Metric, options: typeof CREATIVE) {
  const spend = total(items, 'spent'), average = total(items, metric) / spend
  const groups = new Map<string, Item[]>(), unknown = { count: 0, spent: 0 }
  for (const item of items) {
    const value = item.tags[attribute]
    if (!value) { unknown.count++; unknown.spent += item.spent; continue }
    const key = normalize(value), group = groups.get(key) ?? []
    group.push(item)
    groups.set(key, group)
  }
  const values = [...groups].map(([key, group]) => {
    const spent = total(group, 'spent'), observations = total(group, metric)
    const raw = observations / spent
    const result: Estimate = { key, label: group[0]!.tags[attribute]!, campaigns: group.length, spent, raw, status: 'insufficient', daily: 0 }
    return { result, group, observations, qualified: group.length >= options.campaigns && spent >= options.share * spend, variance: 0 }
  })
  const qualified = values.filter(one => one.qualified)
  let residual = 0, df = 0
  for (const { group, result } of qualified) if (result.raw > 0) {
    df += group.length - 1
    for (const item of group) residual += (item[metric] / item.spent / result.raw - 1) ** 2
  }
  const dispersion = df ? residual / df : 0
  for (const one of qualified) {
    const { result, group, observations } = one
    const sample = sumOf(group.map(item => (item.spent / result.spent) ** 2))
    const counting = metric === 'sales' ? result.raw ** 2 / Math.max(total(group, 'orders'), 1) : observations / result.spent ** 2
    one.variance = Math.max(result.raw ** 2 * dispersion * sample, counting, (average * options.floor) ** 2)
  }
  // DerSimonian–Laird random effects. A campaign, even with many daily rows,
  // is only one independent observation.
  let tau2 = 0
  if (qualified.length > 1) {
    const weights = qualified.map(one => 1 / one.variance), sum = sumOf(weights)
    const center = sumOf(qualified.map((one,n) => one.result.raw * weights[n]!)) / sum
    const q = sumOf(qualified.map((one,n) => weights[n]! * (one.result.raw - center) ** 2))
    const divisor = sum - sumOf(weights.map(w => w * w)) / sum
    if (divisor > 0) tau2 = Math.max(0, (q - qualified.length + 1) / divisor)
  }
  const compared = qualified.length > 1 ? qualified.length : 0
  return { compared, finish(z: number) {
    if (compared) for (const { result, variance } of qualified) {
      const weight = tau2 / (tau2 + variance)
      result.adjusted = average + weight * (result.raw - average)
      const width = z * Math.sqrt(weight * variance), rawWidth = z * Math.sqrt(variance)
      result.low = result.adjusted - width
      result.high = result.adjusted + width
      result.status = result.low > average && result.raw - rawWidth > average ? 'better'
        : result.high < average && result.raw + rawWidth < average ? 'worse' : 'level'
      const movable = result.status === 'better' ? spend - result.spent : result.status === 'worse' ? result.spent : 0
      result.daily = Math.round(Math.abs(result.adjusted - average) / average * options.transfer * movable / options.days)
    }
    const rows = values.map(one => one.result).sort((a,b) => (b.adjusted ?? -1) - (a.adjusted ?? -1) || b.spent - a.spent)
    return { attribute, metric, average, unknown, rows, tau2, winner: rows[0]?.status === 'better' ? rows[0].key : null }
  } }
}
export function creative(campaigns: Campaign[], dictionary = defaults, options = CREATIVE) {
  const parse = naming(dictionary)
  const items = campaigns.map(({ name, days }) => {
    const sum = (key: 'spent' | 'orders' | Metric) => sumOf(days.map(day => day[key]))
    return { tags: parse(name), spent: sum('spent'), sales: sum('sales'), orders: sum('orders'), results: sum('results') }
  }).filter(item => item.spent > 0)
  const metrics = (['sales', 'results'] as const).filter(key => items.filter(item => item[key] > 0).length >= Math.max(2 * options.campaigns, options.coverage * items.length))
  const tables = metrics.flatMap(metric => attributes.map(attr => compare(items, attr, metric, options)))
  const comparisons = sumOf(tables.map(table => table.compared))
  const z = normal(1 - (1 - options.confidence) / Math.max(1, comparisons))
  return tables.map(table => table.finish(z))
}
