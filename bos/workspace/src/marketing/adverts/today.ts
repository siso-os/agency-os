// origin: a partner's rules, taken over as code. Compare suggested actions by their daily value in the selected currency.
import { minorDigits } from '@siso-blocks/bos'
import type { Advert, AdvertDay, Net } from '../../base/model.ts'
import { AHEAD, ahead, type Ahead } from './ahead.ts'
import { MORE, moves, type Coins, type Counts, type Move, type Moves, type Spender } from './more.ts'
import { ODD, odds, type Odd, type Odds, type Running, type Sure } from './odd.ts'
import { addDays, sumOf } from './stats.ts'

export const MOST = 5
/** What a small step of money is: the same worth everywhere, in whole coins. */
const STEP: Record<string, number> = { VND: 10_000, IDR: 10_000, KRW: 1_000, JPY: 100, HUF: 20_000, THB: 1_000, PHP: 2_000, INR: 5_000 }
export const coinsOf = (currency: string): Coins & { floor: number } => { const step = STEP[currency] ?? 10 ** minorDigits(currency); return { step, least: step * 5, floor: Math.max(1, Math.round(step / 10)) } }

export type Thing = { id: string; money: number; sure: Sure } & ({ is: 'move'; move: Move } | { is: 'odd'; odd: Odd } | { is: 'ahead'; net: Net; spent: number; earned: { is: number; low: number; high: number } })
export interface Work { until: string; counts: Counts; /** What a result costs now: it says what a gain in results is worth. */ each: number; things: Thing[]; more: number; moves: Moves; odds: Odds; ahead: Ahead[] }

/** The newest day with figures, of one network or of all. */
export const lastDay = (adverts: readonly Advert[]) => adverts.reduce((last, one) => one.days.reduce((day, each) => (each.day > day ? each.day : day), last), '')
/** Sales are counted when somebody gives them for enough days; else results are. */
export const countsOf = (adverts: readonly Advert[], until: string): Counts => { if (!until) return 'results'; const from = addDays(until, -MORE.days), days = adverts.flatMap((one) => one.days.filter((each) => each.day > from && each.spent > 0)); return days.length && days.filter((each) => (each.earned ?? 0) > 0).length >= MORE.results * days.length ? 'sales' : 'results' }
const untilOf = (adverts: readonly Advert[], until: string) => { const nets = new Map<Net, string>(); for (const net of new Set(adverts.map((one) => one.net))) nets.set(net, lastDay(adverts.filter((one) => one.net === net)) || until); return nets }
export function spendersOf(adverts: readonly Advert[], until: string, counts: Counts): Spender[] {
  const from = addDays(until, 1 - MORE.days), ends = untilOf(adverts, until)
  return adverts.map((one) => ({ id: one.id, name: one.name, net: one.net, until: ends.get(one.net)!, days: one.days.filter((each) => each.day >= from && each.day <= until).map((each) => ({ day: each.day, spent: each.spent, y: counts === 'sales' ? (each.earned ?? 0) : each.got })) }))
}
/** `currency`: only adverts paid in it are set against each other; the rest has a list of its own. */
function forecastLoss(report: Ahead): Thing | undefined {
  const spend = report.series.find(s => s.of === 'spent' && s.read === 'read')
  const income = report.series.find(s => s.of === 'earned' && s.read === 'read')
  if (!spend || !income) return
  const spent = spend.all.is, earned = income.all
  if (spent <= earned.is) return
  return { is: 'ahead', net: report.net, id: 'ahead ' + report.net, spent, earned,
    money: Math.round((spent - earned.is) / AHEAD.days), sure: earned.high < spent ? 'sure' : 'not' }
}

export function workOf(all: readonly Advert[], currency: string): Work {
  const active = all.filter(ad => !ad.off && ad.currency === currency)
  const until = lastDay(active), counts = countsOf(active, until), coins = coinsOf(currency)
  const ends = untilOf(active, until), queue: Thing[] = [], reports: Ahead[] = []
  const running = active.map((ad): Running => ({ ...ad, until: ends.get(ad.net)! }))
  const anomalies = odds(running, until, coins.floor)
  for (const odd of anomalies.odd) {
    if (odd.bad) queue.push({ odd, is: 'odd', money: odd.money, sure: odd.sure, id: ['odd', odd.id, odd.what].join(' ') })
  }
  if (until) for (const [net, date] of ends) {
    const report = ahead(net, flowOf(active.filter(ad => ad.net === net)), date)
    reports.push(report)
    const item = forecastLoss(report)
    if (item) queue.push(item)
  }
  const cutoff = until && addDays(until, -28)
  const recent = active.flatMap(ad => ad.days.filter(row => row.day > cutoff))
  const results = sumOf(recent.map(row => row.got)), each = results ? sumOf(recent.map(row => row.spent)) / results : 0
  const proposals = moves(until ? spendersOf(active, until, counts) : [], until, counts, coins)
  for (const move of proposals.moves) {
    const money = Math.round(move.more * (counts === 'sales' ? 1 : each))
    queue.push({ move, is: 'move', money, sure: move.sure, id: ['move', move.from, move.to].join(' ') })
  }
  queue.sort((a, b) => b.money - a.money || a.id.localeCompare(b.id))
  const things = queue.slice(0, MOST)
  return { until, counts, each, things, more: queue.length - things.length, moves: proposals, odds: anomalies, ahead: reports }
}
function flowOf(adverts: readonly Advert[]) {
  const by = new Map<string, { day: string; spent: number; got: number; earned: number }>()
  for (const one of adverts) for (const each of one.days) { const had = by.get(each.day) ?? { day: each.day, spent: 0, got: 0, earned: 0 }; had.spent += each.spent; had.got += each.got; had.earned += each.earned ?? 0; by.set(each.day, had) }
  return [...by.values()]
}
/** What each rule read, for the days when it has nothing to say. */
export interface Because { moves: { read: number; running: number }; odds: { checked: number; adverts: number }; ahead: { read: Net[] } }
export const becauseOf = (work: Work): Because => ({ moves: { read: work.moves.lines.filter((one) => one.read === 'read').length, running: work.moves.lines.filter((one) => one.read !== 'stopped').length }, odds: { checked: work.odds.checked, adverts: work.odds.adverts }, ahead: { read: work.ahead.filter((one) => one.series.some((each) => each.read === 'read')).map((one) => one.net) } })
/** What came of one advert over the last days. */
export interface Came { spent: number; shown: number; pressed: number; got: number; earned: number; each?: number; back?: number }
export function cameOf(days: readonly AdvertDay[], from: string, until: string): Came {
  const those = days.filter((one) => one.day >= from && one.day <= until), sum = (read: (one: AdvertDay) => number) => sumOf(those.map(read)), spent = sum((one) => one.spent), got = sum((one) => one.got), earned = sum((one) => one.earned ?? 0)
  return { spent, shown: sum((one) => one.shown), pressed: sum((one) => one.pressed), got, earned, ...(got ? { each: spent / got } : {}), ...(spent && earned ? { back: earned / spent } : {}) }
}
export { ODD, MORE, AHEAD }
