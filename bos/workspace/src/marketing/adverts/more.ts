// origin: a partner's rules, taken over as code. Estimate diminishing returns and propose budget-neutral transfers.
import type { Net } from '../../base/model.ts'
import type { Sure } from './odd.ts'
import { die, seedOf, addDays, sumOf, shareAt, middle } from './stats.ts'

export const MORE = {
  days: 60, now: 3, least: 21, sureDays: 42, results: 0.4, moved: 0.3,
  hold: 0.9, draws: 400, most: 0.2, marginSales: 0.5, margin: 0.25,
}
export type MoreRules = typeof MORE
export type Counts = 'sales' | 'results'
export type Read = 'read' | 'stopped' | 'same-spend' | 'few-results' | 'few-days'
export interface Coins { least: number; step: number }
export interface Curve { half: number; top: number }
interface Campaign { id: string; net: Net; name: string }
export interface Spender extends Campaign { until?: string; days: readonly { day: string; spent: number; y: number }[] }
type Range = [low: number, high: number]
export interface Line extends Campaign {
  read: Read; spentDays: number; now: number; most: number; then: number; role?: 'takes' | 'gives'
  top?: number; next?: number; share?: number; nextRange?: Range; topRange?: Range
}
export interface Move {
  from: string; to: string; fromName: string; toName: string
  money: number; low: number; high: number; more: number; sure: Sure
}
export interface Moves { counts: Counts; moves: Move[]; lines: Line[] }
interface Known { n: number; curve: Curve; draws: Curve[]; y: number; spent: number }
interface One { line: Line; known?: Known }

const remaining = (half: number, spend: number) => Math.exp(-spend / half)
export const at = ({ top, half }: Curve, spent: number) => top * (1 - remaining(half, spent))
export const nextAt = ({ top, half }: Curve, spent: number) => (top / half) * remaining(half, spent)

// Bracket the minimum on a logarithmic scale. Keep both endpoints as candidates.
function minimize(loss: (x: number) => number, start: number, end: number) {
  const point = (i: number) => start + (end - start) * i / 59
  let index = 0, best = loss(point(0))
  for (let i = 1; i <= 59; i++) {
    const score = loss(point(i))
    if (score < best) { index = i; best = score }
  }
  let left = point(Math.max(0, index - 1)), right = point(Math.min(59, index + 1))
  const ratio = (Math.sqrt(5) - 1) / 2
  for (let pass = 40; pass > 0; pass--) {
    const distance = ratio * (right - left), x = right - distance, y = left + distance
    if (loss(x) >= loss(y)) left = x
    else right = y
  }
  return (left + right) / 2
}

export function fit(spent: readonly number[], y: readonly number[], weight?: readonly number[]): Curve {
  const weights = weight ?? spent.map(() => 1)
  const energy = spent.reduce((acc, _, i) => acc + weights[i]! * y[i]! * y[i]!, 0)
  function solve(logScale: number) {
    const half = Math.exp(logScale)
    let cross = 0, norm = 0
    for (let i = 0; i < spent.length; i++) {
      const response = 1 - remaining(half, spent[i]!), weighted = weights[i]! * response
      cross += weighted * y[i]!
      norm += weighted * response
    }
    const top = norm > 0 ? Math.max(0, cross / norm) : 0
    return { curve: { half, top }, loss: energy - top * (2 * cross - top * norm) }
  }
  const optimum = minimize(x => solve(x).loss, Math.log(Math.max(1, middle(spent) * 0.05)), Math.log(Math.max(...spent) * 50))
  return solve(optimum).curve
}

export function fitted(spent: readonly number[], y: readonly number[], power: number) {
  const minimum = 1e-9 + 0.05 * (sumOf(y) / Math.max(y.length, 1))
  let curve = fit(spent, y), weight: number[] = []
  for (let pass = 1; pass <= 3; pass++) {
    weight = spent.map(cost => Math.max(minimum, at(curve, cost)) ** (-power))
    curve = fit(spent, y, weight)
  }
  return { weight, curve }
}

const range = (values: number[]): Range => [shareAt(values, 0.1), shareAt(values, 0.9)]
function model(campaign: Spender, end: string, counts: Counts, rules: MoreRules): One {
  const { id, net, name } = campaign, start = addDays(end, 1 - rules.now)
  const days = campaign.days.filter(day => day.day <= end)
  const now = Math.round(sumOf(days.filter(day => day.day >= start).map(day => day.spent)) / rules.now)
  const paid = days.filter(day => day.spent > 0), spent = paid.map(day => day.spent), y = paid.map(day => day.y)
  const line: Line = { id, name, net, now, then: now, most: Math.max(0, ...spent), spentDays: paid.length, read: 'read' }
  const skip = (read: Read): One => ({ line: { ...line, read } })
  if (now <= 0) return skip('stopped')
  if (spent.length < rules.least) return skip('few-days')
  const [low, high] = range(spent)
  if (high - low < middle(spent) * rules.moved) return skip('same-spend')
  if (y.filter(n => n > 0).length < paid.length * rules.results) return skip('few-results')
  const random = die(seedOf(id)), { curve, weight } = fitted(spent, y, counts === 'sales' ? 2 : 1)
  const draws = Array.from({ length: rules.draws }, () => {
    const indices = paid.map(() => Math.floor(random() * paid.length))
    const sample = (series: number[]) => indices.map(i => series[i]!)
    return fit(sample(spent), sample(y), sample(weight))
  })
  line.top = curve.top
  line.next = nextAt(curve, now)
  line.topRange = range(draws.map(sample => sample.top))
  line.nextRange = range(draws.map(sample => nextAt(sample, now)))
  if (curve.top > 0) line.share = at(curve, now) / curve.top
  return { line, known: { n: spent.length, spent: sumOf(spent), y: sumOf(y), curve, draws } }
}

const cache = new Map<string, One>()
export function lineOf(one: Spender, until: string, counts: Counts, rules: MoreRules = MORE): One {
  const end = one.until && one.until < until ? one.until : until
  const key = JSON.stringify([one.id, one.name, one.net, end, counts, rules, one.days.map(d => [d.day, d.spent, d.y])])
  const result = cache.get(key) ?? model(one, end, counts, rules)
  cache.delete(key)
  cache.set(key, result)
  if (cache.size > 256) cache.delete(cache.keys().next().value!)
  return result
}

interface Budget extends Known { line: Line; room: number; spare: number }
function offer(buyer: Budget, seller: Budget, margin: number, confidence: number, coins: Coins, rules: MoreRules): Move | undefined {
  const a = buyer.line.then, b = seller.line.then
  const advantage = (amount: number) => nextAt(buyer.curve, a + amount) - nextAt(seller.curve, b - amount)
  if (advantage(0) < margin) return
  const wins = buyer.draws.filter((draw, i) => nextAt(draw, a) > nextAt(seller.draws[i]!, b))
  if (wins.length / rules.draws < confidence) return
  let upper = Math.min(buyer.room, seller.spare), lower = 0
  if (advantage(upper) >= 0) lower = upper
  else for (let pass = 0; pass < 60; pass++) {
    const mid = (lower + upper) / 2
    if (advantage(mid) > 0) lower = mid
    else upper = mid
  }
  const money = coins.step * Math.floor(lower / coins.step)
  if (money < coins.least) return
  const gain = (x: Curve, y: Curve) => at(x, a + money) - at(x, a) + at(y, b - money) - at(y, b)
  const gains = buyer.draws.map((draw, i) => gain(draw, seller.draws[i]!)), [low, high] = range(gains)
  const chance = gains.filter(n => n > 0).length / rules.draws
  const sure = chance >= 0.975 && Math.min(buyer.n, seller.n) >= rules.sureDays ? 'sure' : chance >= 0.9 ? 'fairly' : 'not'
  return { from: seller.line.id, fromName: seller.line.name, to: buyer.line.id, toName: buyer.line.name,
    money, low, high, more: gain(buyer.curve, seller.curve), sure }
}

export function moves(adverts: readonly Spender[], until: string, counts: Counts, coins: Coins, rules: MoreRules = MORE): Moves {
  const lines: Line[] = [], moves: Move[] = [], pool: Budget[] = []
  for (const advert of adverts) {
    const result = lineOf(advert, until, counts, rules), line = { ...result.line }
    lines.push(line)
    if (!result.known) continue
    const spare = rules.most * line.now
    pool.push({ ...result.known, line, spare, room: Math.max(0, Math.min(spare, line.most - line.now)) })
  }
  const total = sumOf(pool.map(item => item.spent)), average = total > 0 ? sumOf(pool.map(item => item.y)) / total : 0
  const margin = Math.max(counts === 'sales' ? rules.marginSales : 0, average * rules.margin)
  const pairs = pool.length * (pool.length - 1) / 2, confidence = 1 - (1 - rules.hold) / Math.max(1, pairs)
  pool.sort((a, b) => b.line.next! - a.line.next! || a.line.id.localeCompare(b.line.id))
  for (const [index, buyer] of pool.entries()) {
    if (buyer.line.role === 'gives') continue
    for (let j = pool.length - 1; j > index && buyer.room >= coins.least; j--) {
      const seller = pool[j]!
      if (seller.line.role === 'takes' || seller.spare < coins.least) continue
      const move = offer(buyer, seller, margin, confidence, coins, rules)
      if (!move) continue
      moves.push(move)
      buyer.line.role = 'takes'
      buyer.line.then += move.money
      buyer.room -= move.money
      seller.line.role = 'gives'
      seller.line.then -= move.money
      seller.spare -= move.money
    }
  }
  const change = (line: Line) => Math.abs(line.then - line.now)
  lines.sort((a, b) => Number(b.read === 'read') - Number(a.read === 'read') || change(b) - change(a) || b.now - a.now || a.id.localeCompare(b.id))
  return { lines, moves, counts }
}
