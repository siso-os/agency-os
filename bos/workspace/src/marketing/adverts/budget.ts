import type { Campaign, CampaignDay } from './campaigns.ts'
import { addDays, daysTo, sumOf } from './stats.ts'

export const BUDGET = { confidence: .8, recent: 3, minDays: 5, spread: .20, cap: .30, change: .30, noise: 1, gap: .5 }
type Reason = 'late' | 'stopped' | 'changed' | 'few' | 'flat' | 'wide' | 'chance' | 'noOrders' | 'give' | 'receive'
interface Half { spent: number; sales: number }
export interface Suggestion {
  id: string; name: string; net: Campaign['net']; platform?: string; until: string; reason: Reason
  now: number; average: number; suggested: number; delta: number; percent: number; capped: boolean
  spent: number; sales: number; orders: number; margin?: number; profit?: number; poas?: number; breakEven?: number | null; warning?: boolean
  split?: { low: Half; high: Half }; marginal?: number; width?: number
}
const mean = (values: number[]) => sumOf(values) / values.length
/** Exact Student central probability for even degrees of freedom. Substitution
 * x = t / sqrt(df + t²) leaves a finite integral of (1 - x²)^(df/2 - 1). */
export function critical(confidence: number, df: number) {
  let lo = 0, hi = 1
  for (let n = 0; n < 52; n++) {
    const x = (lo + hi) / 2
    let term = x, probability = x
    for (let j = 1; j < df / 2; j++) {
      term *= (1 - x * x) * (2 * j - 1) / (2 * j)
      probability += term
    }
    if (probability < confidence) lo = x
    else hi = x
  }
  return hi * Math.sqrt(df / (1 - hi * hi))
}
function half(days: CampaignDay[]) {
  const sales = mean(days.map(day => day.sales)), spent = mean(days.map(day => day.spent))
  const variance = sumOf(days.map(day => (day.sales - sales) ** 2)) / (days.length - 1)
  return { sales, spent, variance, shown: { sales: Math.round(sales), spent: Math.round(spent) } }
}
export function budget(campaigns: Campaign[], end: string, step: number, settings = BUDGET) {
  if (!Number.isSafeInteger(step) || step < 1) throw new RangeError('step')
  const rows: Suggestion[] = [], candidates: { row: Suggestion; error: number; df: number }[] = []
  const cap = (row: Suggestion) => Math.floor(row.now * settings.cap / step) * step
  for (const { id, name, net, platform, days, until } of campaigns) {
    const paying = days.filter(day => day.spent > 0).sort((a,b) => a.day.localeCompare(b.day))
    const duration = paying.length ? 1 + daysTo(paying[0]!.day, until) : 1
    const spent = sumOf(days.map(day => day.spent)), sales = sumOf(days.map(day => day.sales)), orders = sumOf(days.map(day => day.orders))
    const recent = paying.filter(day => day.day >= addDays(until, 1 - settings.recent))
    const current = sumOf(recent.map(day => day.spent)) / Math.min(settings.recent, duration), average = spent / duration, now = Math.round(current)
    const row: Suggestion = { id, name, net, platform, until, spent, sales, orders, average: Math.round(average), now, suggested: now, delta: 0, percent: 0, capped: false, reason: 'chance' }
    if (days.length && days.every(day => day.margin !== undefined)) {
      row.margin = sumOf(days.map(day => day.margin!))
      row.profit = row.margin - spent
      if (spent) row.poas = row.margin / spent
      row.breakEven = row.margin > 0 ? sales / row.margin : null
    }
    rows.push(row)
    if (until < end) { row.reason = 'late'; continue }
    if (!recent.length) { row.reason = 'stopped'; continue }
    if (paying.length < settings.minDays) { row.reason = 'few'; continue }
    if (Math.abs(current / average - 1) > settings.change + Number.EPSILON) { row.reason = 'changed'; continue }
    paying.sort((a,b) => a.spent - b.spent)
    const k = Math.floor(paying.length / 2), low = half(paying.slice(0,k)), high = half(paying.slice(-k))
    row.split = { low: low.shown, high: high.shown }
    const spread = high.spent - low.spent
    if (spread <= 0 || spread < settings.spread * spent / paying.length) { row.reason = 'flat'; continue }
    row.marginal = (high.sales - low.sales) / spread
    const error = Math.sqrt((low.variance + high.variance) / k) / spread, df = 2 * k - 2
    row.width = critical(settings.confidence, df) * error
    if (row.width > settings.noise * Math.max(1, sales / spent)) { row.reason = 'wide'; continue }
    if (!orders) row.reason = 'noOrders'
    if (cap(row)) candidates.push({ row, error, df })
  }
  for (const { row, df, error } of candidates) row.width = critical(1 - (1 - settings.confidence) / candidates.length, df) * error
  const sorted = candidates.map(one => one.row).sort((a,b) => b.marginal! - a.marginal!)
  for (const to of sorted) {
    if (!to.orders || to.delta < 0) continue
    for (const from of [...sorted].reverse()) {
      if (from.delta > 0 || from === to || to.marginal! - from.marginal! < settings.gap) continue
      if (to.marginal! - to.width! <= from.marginal! + from.width!) continue
      const amount = Math.min(cap(from) + from.delta, cap(to) - to.delta)
      if (!amount) continue
      to.delta += amount
      from.delta -= amount
      to.reason = 'receive'
      from.reason = 'give'
    }
  }
  for (const row of rows) if (row.delta) {
    row.suggested += row.delta
    row.percent = row.delta / row.now
    row.capped = Math.abs(row.delta) === cap(row)
    if (row.delta > 0 && row.breakEven !== undefined) row.warning = row.breakEven === null || row.sales / row.spent < row.breakEven
  }
  const spent = sumOf(rows.map(row => row.spent))
  return { rows, now: sumOf(rows.map(row => row.now)), suggested: sumOf(rows.map(row => row.suggested)),
    moved: sumOf(rows.map(row => Math.max(row.delta, 0))), roas: spent ? sumOf(rows.map(row => row.sales)) / spent : undefined }
}
