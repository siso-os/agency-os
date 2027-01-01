// origin: siso build. What is booked today in the business's own tables: every table that is looked at as a diary or a calendar, its
// rows of this day in the order of the clock, each with whom it is for. The calendar is not the only place a day is kept.
import type { Box } from '../base/box.ts'
import type { Field, Row, Table, Tone } from '../base/model.ts'
import { to } from '../base/words.ts'
import { bookOf, both, type Book } from '../cash/book.ts'
import { dayAt, dayKey, doneOf, isDone, list, momentAt, timeIn } from '../fields/api.ts'
import { closedTo } from '../roles/sees.ts'
import { debtors, dueWhen } from '../debts/owed.ts'
import { changeOf, ownMoney } from '../today/board.ts'
import { salesIn, salesOf, type Sale } from '../today/api.ts'

/** One moment on the line of a figure: when it was, and what it stood at. */
export interface Stood { at: number; cents: number }
export interface ShopMoneyTile {
  id: 'today' | 'month' | 'cash' | 'owed'
  cents: number
  href: string
  /** How many sales it is made of. */
  many?: number
  /** How it stood before, oldest first; the last is this moment. Of today: whole days. Of the month: its running total. Left out where there is too little to draw. */
  line?: Stood[]
  /** The running total of the whole month before, day by day, to lie under that of this one. */
  under?: number[]
  /** The time it is measured against, as far as that had come by then. `percent` only where enough was sold then for it to mean something. */
  was?: { cents: number; at: number; percent?: number }
  /** The last day that sold anything, and all of it: said while today has sold nothing and had not by now last week either. At seven in the morning a nought alone tells nobody anything. */
  eve?: Stood & { /** How many days ago: 1 is yesterday. */ ago: number }
  /** Money that is late: how many papers, how long the oldest, and how much for how long. */
  late?: { papers: number; days: number; ages: { until?: number; cents: number }[] }
}

const DAYS = 14
/** Fewer sales than this in the time before, and a percentage says more about chance than about the business. */
const ENOUGH = 3
const back = (at: number, days: number) => { const day = new Date(at); day.setDate(day.getDate() - days); return day.getTime() }
const startOf = (at: number) => { const day = new Date(at); day.setHours(0, 0, 0, 0); return day.getTime() }

/** What was sold (today/sales.ts) on each of the last fourteen days, and how much of it by this hour. Days from before the first sale are not there: a business that opened on
 *  Monday has no empty week behind it. */
export interface Sold { at: number; cents: number; many: number; byNow: { cents: number; many: number } }
export function daysOf(sales: readonly Sale[], currency: string, now: number): { days: Sold[]; first?: number } {
  const days = Array.from({ length: DAYS }, (_, n) => { const at = back(now, DAYS - 1 - n), from = startOf(at); return { at, from, until: startOf(back(from, -1)), cents: 0, many: 0, byNow: { cents: 0, many: 0 } } })
  let first: number | undefined
  for (const { at, currency: money, cents } of sales) {
    if (at > now || money !== currency) continue
    if (first === undefined || at < first) first = at
    const day = at < days[0]!.from ? undefined : days.find((one) => at >= one.from && at < one.until)
    if (!day) continue
    day.cents += cents; day.many += 1
    if (at <= day.at) { day.byNow.cents += cents; day.byNow.many += 1 }
  }
  const since = first ?? Infinity
  return { days: days.filter((one) => one.until > since).map(({ at, cents, many, byNow }) => ({ at, cents, many, byNow })), first }
}
/** A week of days at least, and something sold on three of them: less is no picture of anything. */
const drawn = (days: Sold[]): Stood[] | undefined => (days.length >= 7 && days.filter((one) => one.many).length >= 3 ? days.map(({ at, cents }) => ({ at, cents })) : undefined)

/** Until so many days late; the last is everything older. */
const AGES = [7, 30, 60, undefined] as const

/** The time a figure is of. A sum of today is another figure tomorrow, and one of this month next month: neither rolls down to nothing at midnight. */
export const spanOf = (id: ShopMoneyTile['id'], now: number) => (id === 'today' ? dayKey(now) : id === 'month' ? dayKey(now).slice(0, 7) : '')
/** Shop owner money strip figures from existing ledger/order records. Returns nothing when unreadable or restricted; omits cash when opening balance is unknown. */
export function shopMoneyOf(box: Pick<Box, 'all' | 'one' | 'me'>, now: number, opts: { readable?: boolean } = {}): ShopMoneyTile[] {
  if (opts.readable === false) return []
  // Sales are orders and invoices in one sum: whoever may not read both whole is told neither.
  const seesSales = !closedTo(box, box.me, ['order', 'bill'], 'money')
  const seesMoney = !closedTo(box, box.me, ['bill', 'order', 'payment'], true)
  if (!seesSales && !seesMoney) return []
  const currency = ownMoney(box)
  const tiles: ShopMoneyTile[] = []
  if (seesSales) {
    const sales = salesOf(box), day = salesIn(sales, currency, now, 'day').sold, month = salesIn(sales, currency, now, 'month'), { days, first } = daysOf(sales, currency, now)
    // The same day a week ago, by the same hour: a Tuesday morning is not measured against a whole Saturday.
    const then = days.at(-8)?.byNow, last = day.cents || then?.cents ? -1 : days.findLastIndex((one) => one.cents > 0), eve = days[last], monthBefore = new Date(now); monthBefore.setDate(1); monthBefore.setMonth(monthBefore.getMonth() - 1)
    tiles.push({ id: 'today', cents: day.cents, many: day.many, href: to('orders'), line: drawn(days), ...(then && (then.cents || day.cents) ? { was: { cents: then.cents, at: days.at(-8)!.at, ...(day.cents && then.many >= ENOUGH ? { percent: changeOf(day.cents, then.cents) } : {}) } } : {}), ...(eve ? { eve: { at: eve.at, cents: eve.cents, ago: days.length - 1 - last } } : {}) })
    const total = month.course.flatMap((one) => (one.now === undefined ? [] : [{ at: dayAt(one.at), cents: one.now }])), under = month.course.map((one) => one.before), had = !!under.at(-1)
    // A month they were only open for part of is no measure for a whole one.
    tiles.push({ id: 'month', cents: month.sold.cents, many: month.sold.many, href: to('orders'), ...(month.sold.many && (total.length > 1 || had) ? { line: total } : {}), ...(had ? { under } : {}), ...(first !== undefined && startOf(first) <= startOf(monthBefore.getTime()) && month.was.many ? { was: { cents: month.was.cents, at: monthBefore.getTime(), ...(month.sold.cents && month.was.many >= ENOUGH ? { percent: changeOf(month.sold.cents, month.was.cents) } : {}) } } : {}) })
  }
  if (seesMoney) {
    const book = bookOf(box), today = dayKey(now)
    if (book.now !== undefined) {
      const line = eveningsOf(book, now), then = line.at(-8)
      tiles.push({ id: 'cash', cents: both(book.now), href: to('cash'), ...(line.length >= 7 && new Set(line.map((one) => one.cents)).size > 2 ? { line } : {}), ...(then ? { was: { cents: then.cents, at: then.at } } : {}) })
    }
    // The page behind this figure leaves out what is on its way already, a transfer or what a carrier holds: the same people, added up by the same rule, or the two sums differ.
    const owing = debtors(box, today), cents = dueWhen(owing, currency, today).late, old = owing.flatMap((one) => (one.currency === currency ? one.pieces.filter((piece) => piece.late) : []))
    tiles.push({ id: 'owed', cents, href: to('debts'), ...(old.length ? { late: { papers: old.length, days: Math.max(...old.map((one) => one.late)), ages: AGES.map((until, n) => ({ ...(until ? { until } : {}), cents: old.reduce((sum, one) => (one.late > (AGES[n - 1] ?? 0) && one.late <= (until ?? Infinity) ? sum + one.owes : sum), 0) })) } } : {}) })
  }
  return tiles
}

/** What there was on the evening of each of the last twenty-eight days, and now; from the day somebody said what there was. */
export function eveningsOf(book: Book, now: number): Stood[] {
  if (!book.opens || !book.now) return []
  const out: Stood[] = []
  let n = 0, left = { cash: book.opens.cash, bank: book.opens.bank }
  for (let off = 27; off >= 1; off--) {
    const at = back(now, off), day = dayKey(at)
    for (; n < book.rows.length && book.rows[n]!.day <= day; n++) left = book.rows[n]!.left ?? left
    if (day >= book.opens.on) out.push({ at, cents: both(left) })
  }
  return [...out, { at: now, cents: both(book.now) }]
}

export interface Booked { table: Table; row: Row; /** The minute it begins; midnight when it has no hour. */ at: number; hour: boolean; /** Rows of other tables it is for, or else the people on it. */ rows: string[]; people: string[]; /** The colour of where it stands (waits, here, done). */ tone: Tone; done: boolean }
/** The date a table's day is laid out by: its diary's, else its calendar's. None when it has neither. */
function whenIn(table: Table): Field | undefined {
  const view = table.views.find((one) => one.kind === 'diary') ?? table.views.find((one) => one.kind === 'calendar')
  const date = view && (table.fields.find((one) => one.id === view.date) ?? table.fields.find((one) => one.type === 'date' && one.hour) ?? table.fields.find((one) => one.type === 'date'))
  // A deadline is something to do, and stands under what is yours already.
  return date?.due ? undefined : date
}
export function bookedToday(tables: Table[], rows: Row[], now: number): Booked[] {
  const today = dayKey(now)
  return tables.flatMap((table) => {
    const date = whenIn(table)
    if (!date) return []
    // Who it is for stands first among the links: the customer, the dog, the car.
    const link = table.fields.find((one) => one.type === 'link'), state = doneOf(table)?.field ?? table.fields.find((one) => one.type === 'choice' && one.options?.some((each) => each.tone && each.tone !== 'neutral')), who = table.fields.filter((one) => one.type === 'person')
    return rows.filter((row) => row.table === table.id && !row.bin && String(row.values[date.id] ?? '').slice(0, 10) === today).map((row): Booked => {
      const linked = link ? list(row.values[link.id]) : []
      return { table, row, at: momentAt(row.values[date.id]), hour: !!timeIn(row.values[date.id]), rows: linked, people: linked.length ? [] : who.flatMap((field) => list(row.values[field.id])), tone: state?.options?.find((one) => one.id === row.values[state.id])?.tone ?? 'neutral', done: isDone(table, row) }
    })
  }).sort((a, z) => a.at - z.at)
}
