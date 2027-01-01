// origin: siso build. A question to what is already here, and its answer. Whatever it is about, it first becomes facts: how much, on which
// day, whose, in which currency, and the thing it is about. All that a card, a goal, a report, a mail and an agent say is added up from those,
// in whole cents and minutes.
import { dateFormat, formatCount, formatNumber, getLocale, intlLocale } from '@siso-blocks/ui'
import { minorDigits, weekdayOf } from '@siso-blocks/bos'
import type { Box } from '../base/box.ts'
import { rowName, type On } from '../base/links.ts'
import { numberFor } from '../base/seen.ts'
import { doersOf, doneIn, roundOf, daysOf, byDay } from '../checks/rounds.ts'
import type { BoardFilter, Calc, Choice, Field, Kind, Lang, Order, Payment, Question, Row, Shift, Table, Trip, Turn } from '../base/model.ts'
import { returned, sumOf } from '../order-rules/order.ts'
import { awayNow, owedNetOf } from '../order-rules/index.ts'
import { customerKeyOf, orderThread, tillOf } from '../order-rules/pay.ts'
import { cash, empty, fits, isNumber, list, money, num, optionOf, read } from '../fields/values.ts'
import { blind, limitsOf, seesCell } from '../roles/rights.ts'
import { BOOKS, OWED, seesOf } from '../roles/sees.ts'
import { shopsOf } from '../shop/shops.ts'
import { CHANNEL_WORDS, figureOf, ORDER_STATE_WORDS, PAY_WAY_WORDS, TRIP_WORDS } from './names.ts'
import { beginOf, dayAfter, dayOf, firstDay, gap, inStretch, lastDay, moveStretch, stretchesTo, zoneOf, type Stretch } from './days.ts'
import { insteadIn } from '../money/moved.ts'
import { owedSince, type ComingPiece } from '../debts/owed.ts'
import { bookOf, centsIn } from '../cash/book.ts'
import { shelvesOf, WAY, type Lies } from '../store/lying.ts'

/** One thing that counts. `n` is whole: cents, minutes, millionths. */
export interface Fact {
  on: On
  name: string
  n: number
  day?: string
  keys: string[]
  thenKeys?: string[]
  who: string[]
  currency?: string
}
export interface Unit {
  is: 'money' | 'hours' | 'wait' | 'percent' | 'plain'
  currency?: string
  /** So many of what a fact counts in are one. */
  scale: number
  say: (value: number) => string
  short: (value: number) => string
  /** As large type says it: all of it, without the cents. */
  whole: (value: number) => string
}
export interface Part { key: string; label: string; choice?: Choice; person?: string }
export interface Dot extends Part { /** Nothing: there is no average of nothing. */ value: number | null; facts: Fact[] }
export interface Line extends Part { dots: Dot[] }
export interface CurrencyAnswer { currency: string; unit: Unit; all: number | null; dots: Dot[]; lines: Line[]; facts: Fact[] }
export interface PivotCell { value: number | null; facts: Fact[] }
export interface PivotAnswer {
  rows: Part[]
  cols: Part[]
  cells: Record<string, PivotCell>
  rowTotals: Record<string, number | null>
  colTotals: Record<string, number | null>
  grandTotal: number | null
}
export interface Answer {
  ask: Question
  unit: Unit
  /** Of these the days have no sum: it is how things stood at the end of each. */
  stands: boolean
  /** The whole of it. Never added up from the parts, where one thing may be in two. */
  all: number | null
  facts: Fact[]
  /** Along the days when the question has a `step`, else one for each part. */
  dots: Dot[]
  step?: Stretch
  lines: Line[]
  /** Separate figures per currency when money appears in more than one currency. Never added across currencies. */
  currencies: CurrencyAnswer[]
  /** Two-axis matrix when both `by` and (`then` or `step`) are asked. */
  pivot?: PivotAnswer
  overlap: boolean
  /** More than one kind of money was left out of the primary figure: each appears in `currencies`. */
  others: number
  /** So many of the first dots lie before anything of it was here at all. */
  quiet: number
}

const T = (lang: Lang, en: string, vi: string) => (lang === 'vi' ? vi : en)
const langOf = (box: Box): Lang => box.one('house', 'house')?.lang ?? 'en'
const brief = (value: number, more: Intl.NumberFormatOptions = {}) => new Intl.NumberFormat(intlLocale(getLocale()), { notation: 'compact', maximumFractionDigits: 1, ...more }).format(value)
const two = (value: number) => Math.round(value * 100) / 100
export const moneyUnit = (box: Box, currency?: string): Unit => {
  const own = box.one('house', 'house')?.currency ?? 'USD', of = currency ?? own
  return {
    is: 'money', currency: of, scale: 10 ** minorDigits(of),
    say: (value) => cash(box, Number(value.toFixed(minorDigits(of))), of),
    whole: (value) => (Math.abs(value) >= 100 || Number.isInteger(value) ? money(Math.round(value), of, of === own) : cash(box, Number(value.toFixed(minorDigits(of))), of)),
    short: (value) => (Math.abs(value) < 10_000 ? money(Math.round(value), of, of === own) : brief(value, { style: 'currency', currency: of, currencyDisplay: 'narrowSymbol' })),
  }
}
const plainUnit: Unit = { is: 'plain', scale: 1e6, say: (value) => formatCount(two(value)), whole: (value) => formatCount(Math.abs(value) >= 100 ? Math.round(value) : two(value)), short: (value) => (Math.abs(value) < 10_000 ? formatCount(two(value)) : brief(value)) }
/** Things are whole: nobody ends the month with half a customer. */
const countUnit: Unit = { ...plainUnit, scale: 1, whole: (value) => formatNumber(Math.round(value)) }
/** Never rounded up: 89.6 is not yet the 90 somebody wants, and 99.7 is not all of it. */
const roughly = (value: number) => `${formatNumber(Math.floor(value + 1e-9))}%`
const percentUnit: Unit = { is: 'percent', scale: 1e6, say: (value) => `${formatCount(Math.round(value * 10) / 10)}%`, short: roughly, whole: roughly }
const shareUnit: Unit = { is: 'percent', scale: 1, say: (value) => `${formatCount(Math.round(value * 10) / 10)}%`, short: (value) => `${formatCount(Math.round(value))}%`, whole: (value) => `${formatCount(Math.round(value * 10) / 10)}%` }
const clocked = (minutes: number) => `${formatNumber(Math.trunc(minutes / 60))}:${String(Math.abs(minutes % 60)).padStart(2, '0')}`
const hoursUnit: Unit = { is: 'hours', scale: 60, say: (value) => clocked(Math.round(value * 60)), whole: (value) => clocked(Math.round(value * 60)), short: (value) => `${formatCount(Math.round(value * 10) / 10)} h` }
export const saysWait = (minutes: number, lang: Lang) => { const m = Math.round(minutes), h = Math.floor(m / 60), d = Math.floor(h / 24); return m < 60 ? `${m} ${T(lang, 'min', 'phút')}` : h < 24 ? `${h} ${T(lang, 'h', 'giờ')}${m % 60 ? ` ${m % 60} ${T(lang, 'min', 'phút')}` : ''}` : `${d} ${T(lang, d === 1 ? 'day' : 'days', 'ngày')}${h % 24 ? ` ${h % 24} ${T(lang, 'h', 'giờ')}` : ''}` }
const waitUnit = (lang: Lang): Unit => ({ is: 'wait', scale: 1, say: (value) => saysWait(value, lang), whole: (value) => saysWait(value, lang), short: (value) => (value < 60 ? `${Math.round(value)} ${T(lang, 'min', 'phút')}` : `${formatCount(Math.round(value / 6) / 10)} ${T(lang, 'h', 'giờ')}`) })

export const PARTS = {
  orders: ['channel', 'shop', 'who', 'customer', 'weekday', 'hour', 'state', 'currency'],
  lines: ['product', 'group', 'shop', 'channel', 'who', 'customer', 'weekday', 'hour', 'currency'],
  buyers: ['group', 'kind', 'channel', 'shop', 'who', 'currency'],
  money: ['who', 'heap', 'state', 'currency'],
  payments: ['way', 'shop', 'who', 'weekday', 'hour', 'for', 'currency'],
  stock: ['do', 'shop', 'product', 'group', 'who'],
  hours: ['who', 'row', 'team'],
  customers: ['who', 'wire', 'weekday', 'hour', 'state'],
  checks: ['list', 'who'],
  agents: ['who'],
  table: [],
} as const

/** What a figure can be split by: what lies on a shelf has a place and a kind, and nobody who moved it. */
export const partsOf = (of: Question['of'], figure: string | undefined): readonly string[] => (of === 'stock' && figure === 'value' ? PARTS.stock.filter((one) => one !== 'do' && one !== 'who') : PARTS[of])

/** Weekdays and hours stand in their own order, never by size. */
const TURNS: Record<string, string[]> = { weekday: ['1', '2', '3', '4', '5', '6', '7'], hour: Array.from({ length: 24 }, (_, hour) => String(hour)) }
/** From the first that has something to the last, with the quiet ones between: a gap at noon is worth seeing. A week is always whole. */
const inTurn = (dim: string | undefined, has: Iterable<string>): string[] | undefined => {
  const turns = dim ? TURNS[dim] : undefined
  if (!turns || dim === 'weekday') return turns
  const at = [...has].map((key) => turns.indexOf(key)).filter((one) => one >= 0)
  return at.length ? turns.slice(Math.min(...at), Math.max(...at) + 1) : []
}
/** Which weekday or hour a moment fell on, by the clock of the house. */
function clockIn(zone: string) {
  const hours = new Map<number, string>(), says = dateFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: zone })
  return (dim: string | undefined, at: number, day: string): string | undefined => {
    if (dim === 'weekday') return String(weekdayOf(day))
    if (dim !== 'hour') return undefined
    const quarter = Math.floor(at / 900_000)
    let hour = hours.get(quarter)
    if (hour === undefined) hours.set(quarter, hour = String(Number(says.format(at))))
    return hour
  }
}
const FIRST_MONDAY = Date.UTC(2024, 0, 1)
const clockPart = (dim: string | undefined, key: string, lang: Lang): Part | undefined =>
  dim === 'weekday' ? { key, label: dateFormat(lang, { weekday: 'long', timeZone: 'UTC' }).format(FIRST_MONDAY + (Number(key) - 1) * 86_400_000) }
  : dim === 'hour' ? { key, label: `${key}:00` } : undefined

/** How things stand, not what happened: no sum over days. */
const STANDS = new Set(['late', 'coming', 'waiting', 'owed', 'value'])
export const standsNow = (ask: Question) => ask.of !== 'table' && STANDS.has(figureOf(ask))
const COUNT_FIGS = new Set(['many', 'new', 'waiting', 'wrote', 'answered', 'done', 'jobs', 'deeds'])
export function calcOf(ask: Question): Calc {
  if (ask.calc) return ask.calc
  if (ask.average) return 'avg'
  const fig = figureOf(ask)
  if (ask.of === 'customers' && fig === 'wait') return 'avg'
  if (ask.of === 'checks' && fig === 'share') return 'avg'
  if (ask.of === 'table' && !ask.figure) return 'count'
  if (ask.of !== 'table' && COUNT_FIGS.has(fig)) return 'count'
  return 'sum'
}
export const averages = (ask: Question) => { const c = calcOf(ask); return c === 'avg' || c === 'median' }

/** Merge a board-level filter into a question's own filter without mutating either. */
export function withFilter(ask: Question, filter?: BoardFilter): Question {
  if (!filter) return ask
  const has = Object.values(filter).some((v) => v !== undefined && v !== '')
  if (!has) return ask
  const merged: BoardFilter = { ...ask.only }, now = standsNow(ask)
  // How things stand is as of now: "the last seven days" would only hide the bill that is a month late.
  for (const [k, v] of Object.entries(filter)) if (v !== undefined && v !== '' && !(now && (k === 'days' || k === 'from' || k === 'until'))) (merged as Record<string, unknown>)[k] = v
  const next: Question = { ...ask, only: merged }
  if (now) return next
  if (filter.days && next.step === 'day') next.many = filter.days
  else if (filter.days && next.step === 'week') next.many = Math.max(2, Math.ceil(filter.days / 7))
  else if (filter.days && next.step === 'month') next.many = Math.max(2, Math.floor(filter.days / 30.4))
  return next
}

const WEB = ['Web shop', 'Cửa hàng web'] as const
/** Whether a sale came through the shop somebody asked about, whichever language the asking was kept in. */
const cameThrough = (asked?: string) => {
  if (!asked) return () => true
  const want = asked.trim().toLowerCase(), web = WEB.some((one) => one.toLowerCase() === want)
  return (shop: string) => (web ? WEB.includes(shop as (typeof WEB)[number]) : shop.toLowerCase() === want)
}
/** Every shop a sale can come through: each till, each place goods lie, and the shops on the web by their names. */
export function shopsIn(box: Box): string[] {
  const { stores = [], lang } = box.one('house', 'house') ?? {}, tills = box.all('drawer').map((one) => one.till), web = shopsOf(box).map((one) => (one.shop?.slug ? one.shop.name : WEB[lang === 'vi' ? 1 : 0]))
  return [...new Set([...stores.map((one) => one.name), ...tills, ...web])].filter((one): one is string => !!one).sort((a, z) => a.localeCompare(z))
}

/** The days a row may be counted on: its own dates, and the day it was put in. */
export const datesOf = (table: Table): Field[] => table.fields.filter((one) => one.type === 'date')
export const partsIn = (table: Table): Field[] => table.fields.filter((one) => ['choice', 'choices', 'person', 'link', 'check'].includes(one.type))
export const figuresIn = (table: Table): Field[] => table.fields.filter((one) => isNumber(one.type))

/** What a report counts: to tell it, somebody has to see every one of them. */
const MADE_OF = { orders: 'order', lines: 'order', buyers: 'order', money: 'bill', payments: 'payment', hours: 'shift', customers: 'thread', checks: 'round', agents: 'job' } as const satisfies Partial<Record<Question['of'], Kind>>
/** Plain-word refusal when `who` may not read what `ask` is built from. Returns null when allowed. */
export function refuseAsk(box: Pick<Box, 'one' | 'all'>, who: string | undefined, ask: Question): string | null {
  const lang = box.one('house', 'house')?.lang ?? 'en'
  const no = () => T(lang, 'You do not have access to see this figure.', 'Bạn không có quyền xem số liệu này.')
  if (!who) return null
  const person = box.one('person', who)
  if (!person) return no()
  if (person.left) return no()
  if (!numberFor((of, id) => box.one(of, id), who, { ask, by: '' })) return no()
  const limits = limitsOf(box, person)
  if (!limits.length && (ask.of === 'table' || ask.of === 'stock')) return null
  if (ask.of === 'table') {
    if (!ask.table) return no()
    const table = box.one('table', ask.table)
    if (!table) return no()
    const hidden = blind(box, limits, table.id)
    if (!hidden) return no()
    const seenAny = limits.every(({ roles }) => roles.some((r) => (r.tables[table.id] ?? r.rest)?.sees !== 'none'))
    if (!seenAny) return no()
    const fields = [ask.figure, ask.by, ask.then, ask.date && ask.date !== 'made' ? ask.date : undefined, ...(ask.tests ?? []).map((t) => t.field)].filter((id): id is string => !!id)
    const view = ask.view ? table.views.find((v) => v.id === ask.view) : undefined
    if (view) for (const t of view.tests) fields.push(t.field)
    for (const id of fields) if (hidden.has(id) || !seesCell(box, limits, table.id, id)) return no()
    return null
  }
  if (ask.of === 'stock') {
    const stocked = box.all('table').filter((one) => one.stock)
    if (stocked.length) {
      const seen = stocked.some((one) => limits.every(({ roles }) => roles.some((r) => (r.tables[one.id] ?? r.rest)?.sees !== 'none')))
      if (!seen) return no()
      if (ask.figure === 'value') {
        for (const one of stocked) if (one.stock?.cost && !seesCell(box, limits, one.id, one.stock.cost)) return no()
      }
    }
    return null
  }
  // What they are really given, not only what their role says: a sum of a part is no answer, unless it is asked about themselves.
  const sight = seesOf(box, person, (ask.of === 'buyers' && ask.figure === 'owed') || (ask.of === 'money' && standsNow(ask)) ? OWED : ask.of === 'money' ? BOOKS : [MADE_OF[ask.of]])
  if (sight === 'none') return no()
  if (sight === 'own' && ask.only?.who !== who) return no()
  if (ask.of === 'checks' && ask.table) {
    const checklist = box.one('list', ask.table)
    if (checklist?.only && !checklist.only.includes(who)) return no()
  }
  return null
}

/** What it is made of is not here any more, so it says nothing rather than something else. */
export function gone(box: Box, ask: Question): boolean {
  if (ask.of === 'checks') return !!ask.table && !box.all('list').some((one) => one.id === ask.table && !one.bin)
  if (ask.of !== 'table') return false
  const table = box.one('table', ask.table), has = (id?: string) => !id || !!table?.fields.some((one) => one.id === id)
  return !table || !has(ask.figure) || !has(ask.by) || !has(ask.then) || (ask.date !== 'made' && !has(ask.date)) || (!!ask.view && !table.views.some((one) => one.id === ask.view)) || !!ask.tests?.some((test) => !has(test.field))
}

const NONE = ''
interface Raw {
  unit: Unit
  facts: Fact[]
  /** Unfiltered facts in the same source, used as denominator when `calc === 'share'` without a split. */
  unfiltered?: Fact[]
  name: (key: string) => Part
  thenName?: (key: string) => Part
  order?: string[]
  isMoney?: boolean
  others?: number
}
const personPart = (box: Box) => (key: string): Part => ({ key, label: box.one('person', key)?.name ?? (key || ''), person: key || undefined })

/** Fast local day cache per query so 20,000 timestamps resolve in <15ms while obeying `house.zone` & DST. */
function makeDayCache(zone: string): (at: number) => string {
  const byUtcDay = new Map<number, { d0: string; d1: string; split: number } | null>()
  return (at: number) => {
    const utcDay = Math.floor(at / 86_400_000)
    let entry = byUtcDay.get(utcDay)
    if (entry === undefined) {
      const start = utcDay * 86_400_000, end = start + 86_400_000 - 1
      const d0 = dayOf(start, zone), d1 = dayOf(end, zone)
      if (d0 === d1) {
        entry = { d0, d1, split: end + 1 }
      } else if (dayAfter(d0, 1) === d1) {
        // Exactly one local midnight in this UTC day; find its exact minute boundary in 11 steps.
        let lo = 0, hi = 1440
        while (lo < hi) {
          const mid = (lo + hi) >> 1
          if (dayOf(start + mid * 60_000, zone) === d0) lo = mid + 1
          else hi = mid
        }
        const split = start + lo * 60_000
        entry = dayOf(split - 1, zone) === d0 && dayOf(split, zone) === d1 ? { d0, d1, split } : null
      } else {
        entry = null
      }
      byUtcDay.set(utcDay, entry)
    }
    if (!entry) return dayOf(at, zone)
    return at < entry.split ? entry.d0 : entry.d1
  }
}

/** Resolve date bounds from `only` (`days`, `from`, `until`) in business days. */
function dateBounds(only: BoardFilter | undefined, today: string): { from?: string; until?: string } {
  if (!only) return {}
  const until = only.until || (only.days ? today : undefined)
  const from = only.from || (only.days ? dayAfter(today, -(Math.max(1, Math.round(only.days)) - 1)) : undefined)
  return { from, until }
}
const inBounds = (day: string | undefined, bounds: { from?: string; until?: string }) => (!bounds.from && !bounds.until) || (!!day && (!bounds.from || day >= bounds.from) && (!bounds.until || day <= bounds.until))

/** Fast exact integer order net/gross calculation matching `sumOf` & `returned` to the cent. */
function fastOrderCents(order: Order, fig: string): number {
  if (fig === 'many') return 1
  if (fig === 'items') {
    let total = 0
    for (const l of order.lines) total += l.count
    if (order.back?.length) for (const b of order.back) for (const l of b.lines) total -= l.count
    return Math.round(total * 1e6)
  }
  // Without discounts or returns, net and gross coincide. Tax added
  // outside the price still needs the full calculation unless it is zero.
  if (!order.off && !order.back?.length && (fig === 'total' || fig === 'gross' || fig === 'net')) {
    let sum = 0, exact = true
    for (const l of order.lines) {
      if (l.off || (!order.taxIn && l.tax && l.tax !== '0') ||
          !Number.isSafeInteger(l.count) || l.count < 0 || !Number.isSafeInteger(l.price) || l.price < 0) {
        exact = false
        break
      }
      sum += l.price * l.count
    }
    if (exact && Number.isSafeInteger(sum)) return sum
  }
  const s = sumOf(order)
  if (fig === 'gross') return s.all
  if (fig === 'tax') return s.tax
  if (fig === 'discount') return s.off
  const back = returned(order)
  if (fig === 'returned') return back.all
  return s.all - back.all
}

/** Fast exact integer line totals for an order, net of returns. */
function fastLineTotals(order: Order): { line: Order['lines'][number]; total: number; discount: number; qty: number }[] {
  const simple = !order.off && !order.back?.length && order.taxIn && !order.lines.some((l) => l.off)
  if (simple) {
    let ok = true
    const out: { line: Order['lines'][number]; total: number; discount: number; qty: number }[] = []
    for (const l of order.lines) {
      if (!Number.isInteger(l.count)) { ok = false; break }
      out.push({ line: l, total: Math.round(l.price) * l.count, discount: 0, qty: l.count })
    }
    if (ok) return out
  }
  const s = sumOf(order)
  const backMap = new Map<string, number>()
  if (order.back?.length) for (const b of order.back) for (const bl of b.lines) backMap.set(bl.line, (backMap.get(bl.line) ?? 0) + bl.count)
  return order.lines.map((l, idx) => {
    const ls = s.lines[idx]!, back = backMap.get(l.id) ?? 0, left = Math.max(0, l.count - back)
    const ratio = l.count > 0 ? left / l.count : 0
    return { line: l, total: back > 0 ? Math.round(ls.all * ratio) : ls.all, discount: ls.cut + ls.share, qty: left }
  })
}

function buildLookups(box: Box, lang: Lang) {
  const stores = box.one('house', 'house')?.stores ?? []
  const drawerShop = new Map<string, string>()
  for (const d of box.all('drawer')) drawerShop.set(d.id, d.till || d.id)
  const placeName = new Map(stores.map((one) => [one.id, one.name])), webName = new Map(shopsOf(box).map((one) => [one.id, one.shop?.name]))
  const shopOfDrawer = (drawer?: string): string => (drawer ? drawerShop.get(drawer) ?? T(lang, 'A till', 'Quầy') : '')
  const shopOfOrder = (order: Order): string => {
    if (order.drawer) return shopOfDrawer(order.drawer)
    if (order.from === 'web' || order.placed) return webName.get(order.placed?.shop ?? '') || T(lang, WEB[0], WEB[1])
    if (order.from === 'market') return T(lang, 'Marketplace', 'Sàn thương mại')
    if (order.from === 'trade') return T(lang, 'Trade', 'Khách sỉ')
    return T(lang, 'Direct', 'Trực tiếp')
  }
  const channelOfOrder = (order: Order): string => order.from ?? (order.placed ? 'web' : order.drawer ? 'shop' : 'direct')
  const prodTable = box.all('table').find((t) => t.sell || t.stock)
  const groupField = prodTable ? (prodTable.fields.find((f) => f.id === prodTable.sell?.group) ?? prodTable.fields.find((f) => f.type === 'choice')) : undefined
  const groupLabel = new Map<string, { label: string; choice?: Choice }>()
  for (const opt of groupField?.options ?? []) groupLabel.set(opt.id, { label: opt.label, choice: opt })
  const rowById = new Map<string, Row>()
  for (const r of box.all('row')) rowById.set(r.id, r)
  const prodNameField = prodTable?.fields[0]
  const prodName = (id: string | undefined, fallback = ''): string => {
    if (!id) return fallback
    const r = rowById.get(id)
    if (!r) return fallback
    if (prodNameField && r.table === prodTable?.id && prodNameField.type === 'text') return String(r.values[prodNameField.id] ?? fallback)
    return rowName(box, id) || fallback
  }
  const prodGroup = (id: string | undefined): string => {
    if (!id || !groupField) return ''
    const r = rowById.get(id)
    if (!r) return ''
    const v = r.values[groupField.id]
    return Array.isArray(v) ? String(v[0] ?? '') : v ? String(v) : ''
  }
  const labels = new Map<string, string>()
  const customer = (order: Order) => {
    if (order.row) return order.row
    const thread = orderThread(order)
    if (!thread) return order.who || NONE
    const key = customerKeyOf(order, thread).key
    labels.set(key, order.who)
    return key
  }
  const customerName = (key: string) => rowById.has(key) ? rowName(box, key) || key : labels.get(key) ?? key
  return { customer, customerName, placeName, shopOfDrawer, shopOfOrder, channelOfOrder, groupLabel, rowById, prodName, prodGroup }
}

function ofOrders(box: Box, ask: Question, zone: string, today: string, lang: Lang): Raw {
  const fig = figureOf(ask), l = lang === 'vi' ? 1 : 0, own = box.one('house', 'house')?.currency ?? 'USD'
  const dayAt = makeDayCache(zone), bounds = dateBounds(ask.only, today), only = ask.only, through = cameThrough(ask.only?.shop)
  const lk = buildLookups(box, lang), calc = calcOf(ask), clock = clockIn(zone)
  const isMoneyFig = !['many', 'items'].includes(fig) && calc !== 'count'
  const keyFor = (order: Order, day: string, dim: string | undefined): string => {
    if (!dim) return ''
    if (TURNS[dim]) return clock(dim, order.at, day) ?? NONE
    if (dim === 'channel') return lk.channelOfOrder(order)
    if (dim === 'shop') return lk.shopOfOrder(order)
    if (dim === 'who') return order.whose ?? order.by
    if (dim === 'customer') return lk.customer(order)
    if (dim === 'state') return order.state
    if (dim === 'currency') return order.currency || own
    return NONE
  }
  const partFor = (dim: string | undefined) => (key: string): Part => {
    const none = T(lang, 'None', 'Không có')
    if (!key) return { key, label: dim === 'customer' ? T(lang, 'Walk-in', 'Khách lẻ') : none }
    if (dim && TURNS[dim]) return clockPart(dim, key, lang)!
    if (dim === 'channel') return { key, label: CHANNEL_WORDS[key]?.[l] ?? key }
    if (dim === 'who') return personPart(box)(key)
    if (dim === 'state') return { key, label: ORDER_STATE_WORDS[key]?.[l] ?? key }
    if (dim === 'customer') return { key, label: lk.customerName(key) }
    return { key, label: key }
  }
  const orders = box.all('order'), facts: Fact[] = [], unfiltered: Fact[] = []
  const wantAllStates = !!only?.state || ask.by === 'state' || ask.then === 'state'
  const needUnfiltered = calc === 'share'
  const needShop = ask.by === 'shop' || ask.then === 'shop' || !!only?.shop
  const needChannel = ask.by === 'channel' || ask.then === 'channel' || !!only?.channel
  for (let i = 0; i < orders.length; i += 1) {
    const o = orders[i]!
    if (!wantAllStates && (o.state === 'draft' || o.state === 'cancelled')) continue
    const day = dayAt(o.at)
    const ch = needChannel ? lk.channelOfOrder(o) : '', shop = needShop ? lk.shopOfOrder(o) : ''
    const who = o.whose ?? o.by, cur = o.currency || own
    const pass =
      inBounds(day, bounds) &&
      through(shop) &&
      (!only?.who || who === only.who) &&
      (!only?.channel || ch === only.channel) &&
      (!only?.customer || lk.customer(o) === only.customer) &&
      (!only?.state || o.state === only.state) &&
      (!only?.currency || cur === only.currency)
    if (!pass && !needUnfiltered) continue
    const n = fastOrderCents(o, fig)
    const f: Fact = {
      on: { of: 'order', id: o.id },
      name: o.number && o.who ? `${o.number} · ${o.who}` : (o.number || o.who || ''),
      n,
      day,
      keys: ask.by ? [ask.by === 'channel' ? ch : ask.by === 'shop' ? shop : keyFor(o, day, ask.by)] : [],
      ...(ask.then ? { thenKeys: [ask.then === 'channel' ? ch : ask.then === 'shop' ? shop : keyFor(o, day, ask.then)] } : {}),
      who: who ? [who] : [],
      ...(isMoneyFig ? { currency: cur } : {}),
    }
    if (needUnfiltered) unfiltered.push(f)
    if (pass) facts.push(f)
  }
  const unit = fig === 'many' || calc === 'count' ? countUnit : fig === 'items' ? plainUnit : moneyUnit(box, only?.currency)
  return { unit, facts, ...(needUnfiltered ? { unfiltered } : {}), name: partFor(ask.by), thenName: ask.then ? partFor(ask.then) : undefined, isMoney: isMoneyFig }
}

function ofLines(box: Box, ask: Question, zone: string, today: string, lang: Lang): Raw {
  const fig = figureOf(ask), l = lang === 'vi' ? 1 : 0, own = box.one('house', 'house')?.currency ?? 'USD'
  const dayAt = makeDayCache(zone), bounds = dateBounds(ask.only, today), only = ask.only, through = cameThrough(ask.only?.shop)
  const lk = buildLookups(box, lang), calc = calcOf(ask), clock = clockIn(zone)
  const isMoneyFig = ['total', 'discount'].includes(fig) && calc !== 'count'
  const orders = box.all('order'), facts: Fact[] = [], unfiltered: Fact[] = []
  for (let i = 0; i < orders.length; i += 1) {
    const o = orders[i]!
    if (o.state === 'draft' || o.state === 'cancelled') continue
    const day = dayAt(o.at), ch = lk.channelOfOrder(o), shop = lk.shopOfOrder(o), who = o.whose ?? o.by, cur = o.currency || own
    const totals = fastLineTotals(o)
    for (let j = 0; j < totals.length; j += 1) {
      const { line, total, discount, qty } = totals[j]!
      if (qty <= 0 && fig !== 'many') continue
      const prod = line.stock || line.words, grp = lk.prodGroup(line.stock)
      const n = fig === 'many' ? 1 : fig === 'qty' ? Math.round(qty * 1e6) : fig === 'discount' ? discount : total
      const keyFor = (dim: string | undefined): string => {
        if (!dim) return ''
        if (TURNS[dim]) return clock(dim, o.at, day) ?? NONE
        if (dim === 'product') return prod || NONE
        if (dim === 'group') return grp || NONE
        if (dim === 'shop') return shop
        if (dim === 'channel') return ch
        if (dim === 'who') return who
        if (dim === 'customer') return lk.customer(o)
        if (dim === 'currency') return cur
        return NONE
      }
      const f: Fact = {
        on: { of: 'order', id: o.id },
        name: `${line.words} · ${o.number}`,
        n,
        day,
        keys: ask.by ? [keyFor(ask.by)] : [],
        ...(ask.then ? { thenKeys: [keyFor(ask.then)] } : {}),
        who: who ? [who] : [],
        ...(isMoneyFig ? { currency: cur } : {}),
      }
      unfiltered.push(f)
      if (!inBounds(day, bounds)) continue
      if (!through(shop)) continue
      if (only?.who && who !== only.who) continue
      if (only?.channel && ch !== only.channel) continue
      if (only?.product && prod !== only.product) continue
      if (only?.group && grp !== only.group) continue
      if (only?.customer && lk.customer(o) !== only.customer) continue
      if (only?.currency && cur !== only.currency) continue
      facts.push(f)
    }
  }
  const partFor = (dim: string | undefined) => (key: string): Part => {
    const none = T(lang, 'Other', 'Khác')
    if (!key) return { key, label: none }
    if (dim && TURNS[dim]) return clockPart(dim, key, lang)!
    if (dim === 'product') return { key, label: lk.prodName(key, key) }
    if (dim === 'group') { const g = lk.groupLabel.get(key); return { key, label: g?.label ?? key, ...(g?.choice ? { choice: g.choice } : {}) } }
    if (dim === 'channel') return { key, label: CHANNEL_WORDS[key]?.[l] ?? key }
    if (dim === 'who') return personPart(box)(key)
    if (dim === 'customer') return { key, label: lk.customerName(key) }
    return { key, label: key }
  }
  const unit = fig === 'many' || calc === 'count' ? countUnit : fig === 'qty' ? plainUnit : moneyUnit(box, only?.currency)
  return { unit, facts, unfiltered, name: partFor(ask.by), thenName: ask.then ? partFor(ask.then) : undefined, isMoney: isMoneyFig }
}

function ofBuyers(box: Box, ask: Question, zone: string, today: string, lang: Lang): Raw {
  const fig = figureOf(ask), l = lang === 'vi' ? 1 : 0, own = box.one('house', 'house')?.currency ?? 'USD'
  const dayAt = makeDayCache(zone), bounds = dateBounds(ask.only, today), only = ask.only, through = cameThrough(ask.only?.shop)
  const lk = buildLookups(box, lang), calc = calcOf(ask)
  const buyerByRow = new Map(box.all('buyer').map((b) => [b.id, b]))
  const isMoneyFig = (fig === 'spent' || fig === 'owed') && calc !== 'count'
  // Aggregate per (customer, currency) so every customer is one fact per currency
  const byCust = new Map<string, { id: string; row?: string; name: string; currency: string; spent: number; owed: number; count: number; firstDay: string; lastDay: string; shop: string; channel: string; who: string }>()
  if (fig === 'owed') {
    const till = tillOf(box), away = awayNow(box, today, till), currencies = new Set<string>()
    for (const o of box.all('order')) if (o.state === 'over' || o.state === 'cancelled') currencies.add(o.currency || own)
    for (const b of box.all('bill')) if (b.way === 'in' && (b.state === 'sent' || b.state === 'paid')) currencies.add(b.currency || own)
    for (const cur of currencies) {
      if (only?.currency && cur !== only.currency) continue
      for (const cust of owedNetOf(box, cur, today, till, away).customers) {
        const matched = cust.pieces.filter((piece) => {
          const order = piece.pot.order, bill = piece.pot.bills[0]
          const day = order ? dayAt(order.at) : piece.on
          if (!inBounds(day, bounds)) return false
          const shop = order ? lk.shopOfOrder(order) : T(lang, 'Direct', 'Trực tiếp')
          const ch = order ? lk.channelOfOrder(order) : 'direct'
          const who = order ? (order.whose ?? order.by) : (bill?.by ?? '')
          if (!through(shop)) return false
          if (only?.who && who !== only.who) return false
          if (only?.channel && ch !== only.channel) return false
          return true
        })
        const owed = matched.reduce((n, piece) => n + piece.owes, 0)
        if (owed <= 0) continue
        const latest = matched.at(-1)!, order = latest.pot.order, bill = latest.pot.bills[0]
        const day = order ? dayAt(order.at) : latest.on
        const shop = order ? lk.shopOfOrder(order) : T(lang, 'Direct', 'Trực tiếp')
        const ch = order ? lk.channelOfOrder(order) : 'direct'
        const who = order ? (order.whose ?? order.by) : (bill?.by ?? '')
        const k = isMoneyFig ? `${cust.key}\0${cur}` : cust.key
        byCust.set(k, { id: cust.row ?? cust.key, ...(cust.row ? { row: cust.row } : {}), name: cust.row ? rowName(box, cust.row) || cust.who || cust.row : cust.who, currency: cur, spent: 0, owed, count: matched.length, firstDay: day, lastDay: day, shop, channel: ch, who })
      }
    }
  } else for (const o of box.all('order')) {
    if (o.state === 'draft' || o.state === 'cancelled') continue
    const day = dayAt(o.at)
    if (!inBounds(day, bounds)) continue
    const shop = lk.shopOfOrder(o), ch = lk.channelOfOrder(o), who = o.whose ?? o.by, cur = o.currency || own
    if (!through(shop)) continue
    if (only?.who && who !== only.who) continue
    if (only?.channel && ch !== only.channel) continue
    if (only?.currency && cur !== only.currency) continue
    const cid = lk.customer(o)
    if (!cid) continue
    const k = isMoneyFig ? `${cid}\0${cur}` : cid
    const worth = fastOrderCents(o, 'total')
    const curRec = byCust.get(k)
    if (curRec) {
      curRec.spent += worth; curRec.count += 1
      if (day < curRec.firstDay) curRec.firstDay = day
      if (day > curRec.lastDay) { curRec.lastDay = day; curRec.shop = shop; curRec.channel = ch; curRec.who = who }
    } else {
      byCust.set(k, { id: cid, row: o.row, name: o.row ? rowName(box, o.row) || o.who || o.row : o.who, currency: cur, spent: worth, owed: 0, count: 1, firstDay: day, lastDay: day, shop, channel: ch, who })
    }
  }
  const keyFor = (rec: { row?: string; shop: string; channel: string; who: string; currency: string }, dim: string | undefined): string => {
    if (!dim) return ''
    const b = rec.row ? buyerByRow.get(rec.row) : undefined
    if (dim === 'group') return b?.group ?? (b ? T(lang, 'Trade', 'Khách sỉ') : T(lang, 'Retail', 'Khách lẻ'))
    if (dim === 'kind') return b?.is ?? 'person'
    if (dim === 'shop') return rec.shop
    if (dim === 'channel') return rec.channel
    if (dim === 'who') return rec.who
    if (dim === 'currency') return rec.currency
    return NONE
  }
  const KIND_WORDS: Record<string, [string, string]> = { person: ['Person', 'Cá nhân'], firm: ['Company', 'Công ty'], dealer: ['Dealer', 'Đại lý'], seller: ['Reseller', 'Nhà bán lẻ'], project: ['Project', 'Dự án'] }
  const partFor = (dim: string | undefined) => (key: string): Part => {
    if (!key) return { key, label: T(lang, 'Other', 'Khác') }
    if (dim === 'channel') return { key, label: CHANNEL_WORDS[key]?.[l] ?? key }
    if (dim === 'who') return personPart(box)(key)
    if (dim === 'kind') return { key, label: KIND_WORDS[key]?.[l] ?? key }
    return { key, label: key }
  }
  const facts: Fact[] = [], unfiltered: Fact[] = []
  for (const rec of byCust.values()) {
    const grp = keyFor(rec, 'group')
    const baseFact: Fact = {
      on: rec.row ? { of: 'row', id: rec.row } : { of: 'order', id: '' },
      name: rec.name,
      n: fig === 'spent' ? rec.spent : fig === 'owed' ? rec.owed : fig === 'orders' ? rec.count * 1e6 : fig === 'repeat' ? (rec.count >= 2 ? 1 : 0) : 1,
      day: rec.lastDay,
      keys: ask.by ? [keyFor(rec, ask.by)] : [],
      ...(ask.then ? { thenKeys: [keyFor(rec, ask.then)] } : {}),
      who: rec.who ? [rec.who] : [],
      ...(isMoneyFig ? { currency: rec.currency } : {}),
    }
    unfiltered.push(baseFact)
    if (only?.group && grp !== only.group) continue
    if (fig === 'repeat' && rec.count < 2 && calc !== 'share') continue
    if (fig === 'owed' && rec.owed <= 0) continue
    facts.push(baseFact)
  }
  const unit = fig === 'spent' || fig === 'owed' ? moneyUnit(box, only?.currency) : fig === 'orders' ? plainUnit : countUnit
  return { unit, facts, unfiltered, name: partFor(ask.by), thenName: ask.then ? partFor(ask.then) : undefined, isMoney: isMoneyFig }
}

function ofPayments(box: Box, ask: Question, zone: string, today: string, lang: Lang): Raw {
  const fig = figureOf(ask), l = lang === 'vi' ? 1 : 0, own = box.one('house', 'house')?.currency ?? 'USD'
  const dayAt = makeDayCache(zone), bounds = dateBounds(ask.only, today), only = ask.only, through = cameThrough(ask.only?.shop)
  const lk = buildLookups(box, lang), calc = calcOf(ask)
  const isMoneyFig = fig !== 'many' && calc !== 'count'
  const all = box.all('payment'), turned = new Set(all.flatMap((p) => p.turns ?? [])), instead = insteadIn(box)
  const FOR_WORDS: Record<string, [string, string]> = { deposit: ['Deposit', 'Đặt cọc'], part: ['Part', 'Trả một phần'], rest: ['Full', 'Thanh toán'] }
  const clock = clockIn(zone)
  const keyFor = (p: Payment, shop: string, day: string, dim: string | undefined): string => {
    if (!dim) return ''
    if (TURNS[dim]) return clock(dim, p.at, day) ?? NONE
    if (dim === 'way') return p.way
    if (dim === 'shop') return shop
    if (dim === 'who') return p.by
    if (dim === 'for') return p.for
    if (dim === 'currency') return p.currency || own
    return NONE
  }
  const partFor = (dim: string | undefined) => (key: string): Part => {
    if (!key) return { key, label: T(lang, 'Other', 'Khác') }
    if (dim && TURNS[dim]) return clockPart(dim, key, lang)!
    if (dim === 'way') return { key, label: PAY_WAY_WORDS[key]?.[l] ?? key }
    if (dim === 'for') return { key, label: FOR_WORDS[key]?.[l] ?? key }
    if (dim === 'who') return personPart(box)(key)
    return { key, label: key }
  }
  const facts: Fact[] = [], unfiltered: Fact[] = []
  for (const p of all) {
    if (p.turns || turned.has(p.id) || instead(p)) continue
    if (fig === 'in' && p.dir !== 'in') continue
    if (fig === 'back' && p.dir !== 'back') continue
    const day = p.on || dayAt(p.at), cur = p.currency || own
    const sale = p.order ? box.one('order', p.order) : undefined, shop = p.drawer ? lk.shopOfDrawer(p.drawer) : sale ? lk.shopOfOrder(sale) : T(lang, 'Direct', 'Trực tiếp')
    const n = fig === 'many' ? 1 : fig === 'net' ? (p.dir === 'in' ? p.amount : -p.amount) : p.amount
    const f: Fact = {
      on: p.order ? { of: 'order', id: p.order } : p.bill ? { of: 'bill', id: p.bill } : { of: 'person', id: p.by },
      name: [PAY_WAY_WORDS[p.way]?.[l] ?? p.way, sale ? sale.number : p.bill ? box.one('bill', p.bill)?.number : ''].filter(Boolean).join(' · '),
      n,
      day,
      keys: ask.by ? [keyFor(p, shop, day, ask.by)] : [],
      ...(ask.then ? { thenKeys: [keyFor(p, shop, day, ask.then)] } : {}),
      who: p.by ? [p.by] : [],
      ...(isMoneyFig ? { currency: cur } : {}),
    }
    unfiltered.push(f)
    if (!inBounds(day, bounds)) continue
    if (!through(shop)) continue
    if (only?.who && p.by !== only.who) continue
    if (only?.currency && cur !== only.currency) continue
    facts.push(f)
  }
  const unit = fig === 'many' || calc === 'count' ? countUnit : moneyUnit(box, only?.currency)
  return { unit, facts, unfiltered, name: partFor(ask.by), thenName: ask.then ? partFor(ask.then) : undefined, isMoney: isMoneyFig }
}

function ofStock(box: Box, ask: Question, zone: string, today: string, lang: Lang): Raw {
  const fig = figureOf(ask), l = lang === 'vi' ? 1 : 0
  const dayAt = makeDayCache(zone), bounds = dateBounds(ask.only, today), only = ask.only, through = cameThrough(ask.only?.shop)
  const lk = buildLookups(box, lang), calc = calcOf(ask)
  const all = box.all('trip'), undone = new Set(all.flatMap((t) => (t.undoes ? [t.undoes] : [])))
  const keyFor = (t: Trip, grp: string, dim: string | undefined): string => {
    if (!dim) return ''
    if (dim === 'do') return t.do
    if (dim === 'shop') return t.place || NONE
    if (dim === 'product') return t.row
    if (dim === 'group') return grp || NONE
    if (dim === 'who') return t.by
    return NONE
  }
  const partFor = (dim: string | undefined) => (key: string): Part => {
    if (!key) return { key, label: T(lang, 'Other', 'Khác') }
    if (dim === 'do') return { key, label: TRIP_WORDS[key]?.[l] ?? key }
    if (dim === 'product') return { key, label: lk.prodName(key, key) }
    if (dim === 'group') { const g = lk.groupLabel.get(key); return { key, label: g?.label ?? key, ...(g?.choice ? { choice: g.choice } : {}) } }
    if (dim === 'who') return personPart(box)(key)
    return { key, label: lk.placeName.get(key) ?? key }
  }
  const facts: Fact[] = [], unfiltered: Fact[] = []
  for (const t of all) {
    if (t.undoes || undone.has(t.id)) continue
    if (fig === 'in' && t.do !== 'in') continue
    if (fig === 'out' && t.do !== 'out') continue
    const day = t.on || dayAt(t.at), grp = lk.prodGroup(t.row)
    const n = fig === 'many' ? 1 : Math.round(t.n * 1e6)
    const f: Fact = {
      on: { of: 'row', id: t.row },
      name: `${lk.prodName(t.row, t.row)} · ${TRIP_WORDS[t.do]?.[l] ?? t.do}`,
      n,
      day,
      keys: ask.by ? [keyFor(t, grp, ask.by)] : [],
      ...(ask.then ? { thenKeys: [keyFor(t, grp, ask.then)] } : {}),
      who: t.by ? [t.by] : [],
    }
    unfiltered.push(f)
    if (!inBounds(day, bounds)) continue
    if (!through(lk.placeName.get(t.place ?? '') ?? t.place ?? '')) continue
    if (only?.who && t.by !== only.who) continue
    if (only?.product && t.row !== only.product) continue
    if (only?.group && grp !== only.group) continue
    if (only?.state && t.do !== only.state) continue
    facts.push(f)
  }
  const unit = fig === 'many' || calc === 'count' ? countUnit : plainUnit
  return { unit, facts, unfiltered, name: partFor(ask.by), thenName: ask.then ? partFor(ask.then) : undefined, isMoney: false }
}
/** What lies on the shelf is worth what is left of it cost, on any day: a sale takes it off, and a move from one store to another changes nothing. */
function ofWorth(box: Box, ask: Question, today: string, lang: Lang): Raw & { then: (day: string) => Fact[] } {
  const lk = buildLookups(box, lang), shelves = shelvesOf(box, today), own = box.one('house', 'house')?.currency ?? 'USD', only = ask.only, through = cameThrough(only?.shop)
  const storeName = (id: string) => (id === WAY ? T(lang, 'Between stores', 'Đang chuyển kho') : shelves.names.get(id) ?? id)
  const keyFor = (one: Lies, dim: string | undefined) => (dim === 'shop' ? one.store : dim === 'product' ? one.row : dim === 'group' ? lk.prodGroup(one.row) || NONE : NONE)
  const partFor = (dim: string | undefined) => (key: string): Part => {
    if (dim === 'shop') return { key, label: storeName(key) }
    if (!key) return { key, label: T(lang, 'Other', 'Khác') }
    if (dim === 'group') { const g = lk.groupLabel.get(key); return { key, label: g?.label ?? key, ...(g?.choice ? { choice: g.choice } : {}) } }
    return { key, label: lk.prodName(key, key) }
  }
  const all = (day: string) => shelves.on(day).map((one) => ({ one, fact: { on: { of: 'row', id: one.row }, name: [lk.prodName(one.row, rowName(box, one.row)), shelves.names.size > 1 ? storeName(one.store) : ''].filter(Boolean).join(' · '), n: one.cents, day, keys: ask.by ? [keyFor(one, ask.by)] : [], ...(ask.then ? { thenKeys: [keyFor(one, ask.then)] } : {}), who: [], currency: own } satisfies Fact }))
  const wanted = (one: Lies) => through(storeName(one.store)) && (!only?.product || one.row === only.product) && (!only?.group || lk.prodGroup(one.row) === only.group) && (!only?.currency || only.currency === own)
  const then = (day: string): Fact[] => all(day).flatMap(({ one, fact }) => (wanted(one) ? [fact] : [])), now = all(today)
  return { unit: moneyUnit(box, own), facts: now.flatMap(({ one, fact }) => (wanted(one) ? [fact] : [])), unfiltered: now.map(({ fact }) => fact), name: partFor(ask.by), thenName: ask.then ? partFor(ask.then) : undefined, isMoney: calcOf(ask) !== 'count', then }
}

function ofTable(box: Box, ask: Question, zone: string, today: string, lang: Lang): Raw {
  const table = box.one('table', ask.table)!, view = table.views.find((one) => one.id === ask.view), figure = table.fields.find((one) => one.id === ask.figure), by = table.fields.find((one) => one.id === ask.by), then = table.fields.find((one) => one.id === ask.then), whose = table.fields.find((one) => one.type === 'person')
  const calc = calcOf(ask), bounds = dateBounds(ask.only, today), only = ask.only, dayAt = makeDayCache(zone)
  const isMoneyFig = !!figure && calc !== 'count' && (figure.type === 'money' || (figure.type === 'live' && (figure.live ?? 'hours') !== 'hours') || !!figure.currency)
  const own = box.one('house', 'house')?.currency ?? 'USD', cur = figure?.currency ?? own
  const unit = !figure || calc === 'count' ? countUnit : figure.type === 'percent' ? percentUnit : figure.type === 'live' && (figure.live ?? 'hours') === 'hours' ? hoursUnit : isMoneyFig ? moneyUnit(box, cur) : plainUnit
  const facts: Fact[] = [], unfiltered: Fact[] = []
  for (const row of box.all('row')) {
    if (row.table !== table.id || row.bin) continue
    const value = figure ? read(box, table, row, figure) : 1
    // Nothing written is not a nought: it would pull every average or median down.
    if (figure && (calc === 'avg' || calc === 'median') && empty(value) && value !== 0) continue
    const day = !ask.date ? (only?.days || only?.from || only?.until ? dayAt(row.made) : undefined) : ask.date === 'made' ? dayAt(row.made) : String(row.values[ask.date] ?? '').slice(0, 10)
    const who = whose ? list(row.values[whose.id]) : []
    const f: Fact = {
      on: { of: 'row', id: row.id },
      name: rowName(box, row.id),
      n: calc === 'count' ? 1 : Math.round(num(value) * unit.scale),
      ...(day && /^\d{4}-\d{2}-\d{2}$/.test(day) ? { day } : {}),
      keys: by ? keysOf(row, by) : [],
      ...(then ? { thenKeys: keysOf(row, then) } : {}),
      who,
      ...(isMoneyFig ? { currency: cur } : {}),
    }
    unfiltered.push(f)
    if ((view && !fits(box, table, row, view.tests, view.any)) || (ask.tests?.length && !fits(box, table, row, ask.tests, ask.any))) continue
    if (only?.who && !who.includes(only.who)) continue
    if (!inBounds(f.day, bounds)) continue
    facts.push(f)
  }
  const partFor = (field: Field | undefined) => (key: string): Part => {
    const none = T(lang, 'Nothing chosen', 'Chưa chọn')
    if (!key) return { key, label: field?.type === 'check' ? T(lang, 'No', 'Không') : none }
    if (field?.type === 'person') return personPart(box)(key)
    if (field?.type === 'link') return { key, label: rowName(box, key) || none }
    if (field?.type === 'check') return { key, label: T(lang, 'Yes', 'Có') }
    const choice = optionOf(field, key)
    return { key, label: choice?.label ?? none, choice }
  }
  return { unit, facts, unfiltered, name: partFor(by), thenName: then ? partFor(then) : undefined, order: by?.options?.map((one) => one.id), isMoney: isMoneyFig }
}
const keysOf = (row: Row, by: Field) => { const value = row.values[by.id], keys = by.type === 'check' ? (value ? ['true'] : []) : [...new Set(list(value))].filter((id) => !by.options || by.options.some((one) => one.id === id)); return keys.length ? keys : [NONE] }

/** Every kind of money some paper is in. */
const moneysIn = (box: Box, own: string): string[] => [...new Set([own, ...(['bill', 'payment', 'order', 'openingDebt', 'buy', 'drawer', 'transfer'] as const).flatMap((of) => [...new Set((box.all(of) as { currency?: string }[]).map((one) => one.currency || own))])])]
/** What came in and went out is the cash book, so a sale at the till counts like a paid invoice. What is late or still to come is "Who owes". */
function ofMoney(box: Box, ask: Question, today: string, lang: Lang): Raw {
  const own = box.one('house', 'house')?.currency ?? 'USD', figure = figureOf(ask), bounds = dateBounds(ask.only, today), only = ask.only
  const partFor = (dim: string | undefined) => (key: string): Part => {
    if (figure === 'both') return { key, label: key === 'in' ? T(lang, 'Came in', 'Thu') : T(lang, 'Went out', 'Chi') }
    if (dim === 'heap') return { key, label: key || T(lang, 'Uncategorised', 'Chưa phân loại') }
    return { key, label: key || T(lang, 'Nobody named', 'Chưa có tên') }
  }
  const moneys = only?.currency ? [only.currency] : moneysIn(box, own)
  const unfiltered = moneys.flatMap((currency) => (standsNow(ask) ? owedFacts(box, ask, currency, owedSince(box, currency, today, today)(today)) : bookFacts(box, ask, currency, bounds)))
  return {
    unit: moneyUnit(box, only?.currency),
    facts: unfiltered.filter((one) => inBounds(one.day, bounds) && (!only?.who || one.who.includes(only.who))),
    unfiltered,
    order: figure === 'both' ? ['in', 'out'] : undefined,
    name: partFor(ask.by),
    thenName: ask.then ? partFor(ask.then) : undefined,
    isMoney: calcOf(ask) !== 'count',
  }
}
/** The keys of a paper about money, in the splits somebody asked for. */
const moneyKeys = (ask: Question, of: { who: string; heap?: string; state: string; currency: string }, way?: 'in' | 'out') => {
  const key = (dim: string | undefined) => (dim === 'heap' ? of.heap ?? NONE : dim === 'state' ? of.state : dim === 'currency' ? of.currency : of.who)
  return { keys: [figureOf(ask) === 'both' && way ? way : key(ask.by)], ...(ask.then ? { thenKeys: [key(ask.then)] } : {}) }
}
function bookFacts(box: Box, ask: Question, currency: string, bounds: { from?: string; until?: string }): Fact[] {
  const figure = figureOf(ask), all = bookOf(box, currency).rows, rows = new Map(all.map((one) => [one.key, one]))
  // What was taken back and what takes it back are left out together, as in the book, where one figure holds both. Fallen in two months, each stands in its own.
  const spanOf = (day: string) => (inBounds(day, bounds) ? (ask.step ? inStretch(day, ask.step) : 'all') : undefined)
  return all.flatMap((row): Fact[] => {
    const cents = centsIn(row), way = cents > 0 ? 'in' : 'out', twin = rows.get(row.taken ?? row.takes ?? '')
    if (!cents || (figure === 'in' && way === 'out') || (figure === 'out' && way === 'in') || (twin && spanOf(twin.day) !== undefined && spanOf(twin.day) === spanOf(row.day))) return []
    const paid = row.of === 'payment' ? box.one('payment', row.id) : undefined, bill = box.one('bill', row.of === 'bill' ? row.id : paid?.bill), order = box.one('order', paid?.order)
    const heap = row.heap ?? bill?.heap
    return [{
      on: bill ? { of: 'bill', id: bill.id } : order ? { of: 'order', id: order.id } : row.of === 'buy' ? { of: 'buy', id: row.id } : { of: 'person', id: row.by },
      name: [row.who, row.number].filter(Boolean).join(' · ') || row.words,
      n: figure === 'left' ? cents : Math.abs(cents),
      day: row.day,
      ...moneyKeys(ask, { who: row.who, heap, state: 'paid', currency }, way),
      who: row.by ? [row.by] : [],
      currency,
    }]
  })
}
/** What customers owed when a day was over: all of it, or what was past its day. */
const owedFacts = (box: Box, ask: Question, currency: string, pieces: ComingPiece[]): Fact[] =>
  pieces.filter((one) => figureOf(ask) !== 'late' || one.in === 'late').map((one): Fact => {
    const bill = one.pot.bills[0], order = one.pot.order, old = one.of === 'opening' ? box.one('openingDebt', one.id) : undefined, by = bill?.by ?? order?.whose ?? order?.by ?? old?.by
    return {
      on: one.of === 'opening' ? (one.row ? { of: 'row', id: one.row } : { of: 'person', id: by ?? '' }) : { of: one.of, id: one.id },
      name: [one.who, one.number].filter(Boolean).join(' · '),
      n: one.owes,
      ...(one.due ? { day: one.due } : {}),
      ...moneyKeys(ask, { who: one.who, heap: bill?.heap, state: 'sent', currency }),
      who: by ? [by] : [],
      currency,
    }
  })

/** Each day a shift touches has its own minutes: midnight is that of the house, and a day may have 23 or 25 hours. */
export function minutesByDay(shift: Shift, zone: string, now: number): { day: string; minutes: number }[] {
  const end = Math.max(shift.start, shift.end ?? now), out: { day: string; minutes: number }[] = []
  for (let day = dayOf(shift.start, zone), from = shift.start, n = 0; from < end && n < 40; n += 1) { const next = dayAfter(day), stop = Math.min(end, beginOf(next, zone)); if (stop > from) out.push({ day, minutes: Math.max(0, Math.floor((stop - from) / 60_000) - (n ? 0 : (shift.rest ?? 0))) }); from = Math.max(from, stop); day = next }
  return out
}

function ofHours(box: Box, ask: Question, zone: string, today: string, now: number, lang: Lang): Raw {
  const by = ask.by, then = ask.then, bounds = dateBounds(ask.only, today), only = ask.only
  const team = (id: string) => box.one('person', id)?.team ?? ''
  const keyFor = (shift: Shift, dim: string | undefined) => (dim === 'who' ? shift.who : dim === 'team' ? team(shift.who) : dim === 'row' ? (shift.on ?? NONE) : NONE)
  const facts: Fact[] = [], unfiltered: Fact[] = []
  for (const shift of box.all('shift')) {
    for (const { day, minutes } of minutesByDay(shift, zone, now)) {
      const f: Fact = {
        on: shift.on && box.one('row', shift.on) ? { of: 'row', id: shift.on } : { of: 'person', id: shift.who },
        name: [box.one('person', shift.who)?.name, shift.on && rowName(box, shift.on)].filter(Boolean).join(' · '),
        n: minutes,
        day,
        keys: [keyFor(shift, by)],
        ...(then ? { thenKeys: [keyFor(shift, then)] } : {}),
        who: [shift.who],
      }
      unfiltered.push(f)
      if (!inBounds(day, bounds)) continue
      if (only?.who && shift.who !== only.who) continue
      facts.push(f)
    }
  }
  const partFor = (dim: string | undefined) => (key: string): Part => (dim === 'who' ? personPart(box)(key) : dim === 'row' ? { key, label: (key && rowName(box, key)) || T(lang, 'Nothing named', 'Chưa ghi việc') } : { key, label: key || T(lang, 'No team', 'Chưa có nhóm') })
  return { unit: hoursUnit, facts, unfiltered, name: partFor(by), thenName: then ? partFor(then) : undefined }
}

const WIRES = { whatsapp: ['WhatsApp', 'WhatsApp'], web: ['Website', 'Trang web'], email: ['Email', 'Email'], pretend: ['The drawn phone', 'Điện thoại vẽ'] } as const
function ofCustomers(box: Box, ask: Question, zone: string, today: string, now: number, lang: Lang): Raw {
  const figure = figureOf(ask), bounds = dateBounds(ask.only, today), only = ask.only, dayAt = makeDayCache(zone)
  const threads = new Map(box.all('thread').map((one) => [one.id, one]))
  const clock = clockIn(zone)
  const keyFor = (id: string, by: string | undefined, at: number, dim: string | undefined) => {
    const thread = threads.get(id)
    if (dim && TURNS[dim]) return clock(dim, at, dayAt(at)) ?? NONE
    if (dim === 'wire') return thread?.wire ?? NONE
    if (dim === 'state') return thread?.state ?? NONE
    return by ?? thread?.whose ?? NONE
  }
  const fact = (id: string, at: number, n: number, by?: string): Fact => ({
    on: { of: 'thread', id },
    name: threads.get(id)?.who.name ?? '',
    n,
    day: dayAt(at),
    keys: [keyFor(id, by, at, ask.by)],
    ...(ask.then ? { thenKeys: [keyFor(id, by, at, ask.then)] } : {}),
    who: [by ?? threads.get(id)?.whose ?? ''].filter(Boolean),
  })
  const partFor = (dim: string | undefined) => (key: string): Part => {
    if (dim && TURNS[dim]) return clockPart(dim, key, lang)!
    if (dim === 'wire') return { key, label: WIRES[key as keyof typeof WIRES]?.[lang === 'vi' ? 1 : 0] ?? (key || T(lang, 'Other', 'Khác')) }
    if (dim === 'state') return { key, label: key || T(lang, 'Other', 'Khác') }
    return key ? personPart(box)(key) : { key, label: T(lang, 'Nobody yet', 'Chưa có ai') }
  }
  const filterFacts = (all: Fact[]) => {
    const kept = all.filter((f) => {
      if (!inBounds(f.day, bounds)) return false
      if (only?.who && !f.who.includes(only.who)) return false
      const thr = threads.get(f.on.id)
      if (only?.wire && thr?.wire !== only.wire) return false
      if (only?.state && thr?.state !== only.state) return false
      return true
    })
    return { facts: kept, unfiltered: all }
  }
  if (figure === 'new') return { unit: countUnit, name: partFor(ask.by), thenName: ask.then ? partFor(ask.then) : undefined, ...filterFacts([...threads.values()].map((one) => fact(one.id, one.made, 1))) }
  if (figure === 'waiting') return { unit: countUnit, name: partFor(ask.by), thenName: ask.then ? partFor(ask.then) : undefined, ...filterFacts([...threads.values()].filter((one) => one.state === 'open').map((one) => fact(one.id, one.since ?? one.at, 1))) }
  const turns = box.all('turn').filter((one) => one.way !== 'note' && threads.has(one.thread)).sort((a, z) => a.at - z.at)
  if (figure === 'wrote') return { unit: countUnit, name: partFor(ask.by), thenName: ask.then ? partFor(ask.then) : undefined, ...filterFacts(turns.filter((one) => one.way === 'in').map((one) => fact(one.thread, one.at, 1))) }
  if (figure === 'answered') return { unit: countUnit, name: partFor(ask.by), thenName: ask.then ? partFor(ask.then) : undefined, ...filterFacts(turns.filter((one) => one.way === 'out' && one.state !== 'failed').map((one) => fact(one.thread, one.at, 1, one.by))) }
  // From the first thing they said that nobody had answered to the first answer that went out. Whoever still waits, waits until now.
  const since = new Map<string, Turn>(), all: Fact[] = []
  for (const one of turns) {
    const first = since.get(one.thread)
    if (one.way === 'in') { if (!first) since.set(one.thread, one) }
    else if (first && one.state !== 'failed') { all.push(fact(one.thread, first.at, Math.round((one.at - first.at) / 60_000), one.by)); since.delete(one.thread) }
  }
  for (const [id, one] of since) if (threads.get(id)?.state === 'open') all.push(fact(id, one.at, Math.round((now - one.at) / 60_000)))
  return { unit: waitUnit(lang), name: partFor(ask.by), thenName: ask.then ? partFor(ask.then) : undefined, ...filterFacts(all) }
}

function ofChecks(box: Box, ask: Question, today: string, from: string): Raw {
  const share = figureOf(ask) === 'share', lists = box.all('list').filter((one) => !one.bin && (!ask.table || one.id === ask.table)), rounds = box.all('round'), bounds = dateBounds(ask.only, today), only = ask.only
  const all = lists.flatMap((one) => (one.each ? doersOf(box, one) : [undefined]).flatMap((own) => {
    const kept = new Map(rounds.filter((round) => round.list === one.id && round.who === own && byDay(round)).map((round) => [round.day, round]))
    return [...new Set([...kept.keys(), ...daysOf(one, from, today)])].filter((day) => day <= today).flatMap((day): Fact[] => {
      const round = kept.get(day) ?? roundOf(one, day, undefined, own), whole = !!round.done
      // Today is not over: a list still open is not one that was missed.
      if (!whole && (day === today || !share)) return []
      const who = whole ? (round.by ?? round.answers[Object.keys(round.answers)[0] ?? '']?.by) : undefined
      return [{ on: { of: 'round', id: round.id }, name: `${one.name} · ${doneIn(round)}/${round.steps.length}`, n: whole ? (share ? 100 : 1) : 0, day, keys: [ask.by === 'who' ? (who ?? own ?? one.who[0] ?? NONE) : one.id], who: who ? [who] : own ? [own] : [] }]
    })
  }))
  const facts = all.filter((f) => inBounds(f.day, bounds) && (!only?.who || f.who.includes(only.who)))
  return { unit: share ? { ...percentUnit, scale: 1 } : countUnit, facts, unfiltered: all, name: (key) => (ask.by === 'who' ? personPart(box)(key) : { key, label: box.one('list', key)?.name ?? '' }) }
}

function ofAgents(box: Box, ask: Question, zone: string, today: string): Raw {
  const figure = figureOf(ask), own = box.one('house', 'house')?.currency ?? 'USD', bounds = dateBounds(ask.only, today), only = ask.only, dayAt = makeDayCache(zone)
  const isMoneyFig = figure === 'cost' && calcOf(ask) !== 'count'
  const all = figure === 'deeds'
    ? box.all('deed').filter((one) => one.state === 'done' && box.one('person', one.by)?.agent).map((one): Fact => ({ on: { of: 'job', id: one.job ?? '' }, name: one.told.split('\n')[0]!.slice(0, 90), n: 1, day: dayAt(one.at), keys: [one.by], who: [one.by] }))
    : box.all('job').filter((one) => (figure === 'cost' ? one.cost > 0 : one.state === 'done')).map((one): Fact => ({ on: { of: 'job', id: one.id }, name: one.title, n: figure === 'cost' ? one.cost : 1, day: dayAt(one.at), keys: [one.agent], who: [one.agent], ...(isMoneyFig ? { currency: own } : {}) }))
  const facts = all.filter((f) => inBounds(f.day, bounds) && (!only?.who || f.who.includes(only.who)))
  return { unit: figure === 'cost' ? moneyUnit(box) : countUnit, facts, unfiltered: all, name: personPart(box), isMoney: isMoneyFig }
}

/** Exact integer aggregation: whole cents / minutes summed once, divided once. */
export function valueOf(facts: Fact[], unit: Unit, mode: boolean | Calc, denom?: number): number | null {
  const calc: Calc = typeof mode === 'boolean' ? (mode ? 'avg' : 'sum') : mode
  if (calc === 'count') return facts.length
  if (!facts.length) return calc === 'sum' ? 0 : null
  if (calc === 'median') {
    const sorted = facts.map((one) => one.n).sort((a, z) => a - z), mid = sorted.length >> 1
    const rawVal = sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2
    return (unit.is === 'money' ? Math.round(rawVal) : rawVal) / unit.scale
  }
  const sum = facts.reduce((n, one) => n + one.n, 0)
  if (calc === 'avg') {
    const rawAvg = sum / facts.length
    return (unit.is === 'money' ? Math.round(rawAvg) : rawAvg) / unit.scale
  }
  if (calc === 'share') {
    if (denom === undefined) return 100
    return denom > 0 ? (sum / denom) * 100 : null
  }
  return sum / unit.scale
}

export const MANY: Record<Stretch, number> = { day: 30, week: 12, month: 6 }
const MOST_LINES = 5
const LEAST: Record<Stretch, number> = { day: 7, week: 6, month: 4 }
function quietIn(dots: Dot[], facts: Fact[], step?: Stretch): number {
  if (!step || dots.length <= LEAST[step]) return 0
  const first = facts.reduce((day, one) => (one.day && one.day < day ? one.day : day), '9'), at = first === '9' ? 0 : dots.findIndex((one) => one.facts.length || one.key >= inStretch(first, step))
  return Math.max(0, Math.min(at, dots.length - LEAST[step]))
}
/** The same answer from where it begins: a business two weeks old is not drawn as half a year of nothing. */
export const begun = (answer: Answer): Answer => (answer.quiet ? { ...answer, quiet: 0, dots: answer.dots.slice(answer.quiet), lines: answer.lines.map((one) => ({ ...one, dots: one.dots.slice(answer.quiet) })) } : answer)

function buildPivot(
  facts: Fact[],
  rowKeys: (f: Fact) => string[],
  colKeys: (f: Fact) => string[],
  rowNameFn: (k: string) => Part,
  colNameFn: (k: string) => Part,
  evalFn: (list: Fact[]) => number | null,
  rowOrder?: string[],
  colOrder?: string[],
): PivotAnswer {
  const rowMap = new Map<string, Fact[]>(), colMap = new Map<string, Fact[]>(), cellMap = new Map<string, Fact[]>()
  for (const f of facts) {
    const rks = rowKeys(f), cks = colKeys(f)
    for (const r of rks) {
      let arr = rowMap.get(r); if (!arr) { arr = []; rowMap.set(r, arr) }; arr.push(f)
      for (const c of cks) {
        const ck = `${r}~${c}`
        let ca = cellMap.get(ck); if (!ca) { ca = []; cellMap.set(ck, ca) }; ca.push(f)
      }
    }
    for (const c of cks) { let arr = colMap.get(c); if (!arr) { arr = []; colMap.set(c, arr) }; arr.push(f) }
  }
  const inOrder = (order: string[] | undefined, map: Map<string, Fact[]>, name: (k: string) => Part) => order?.map(name)
    ?? [...map.entries()].map(([k, list]) => ({ part: name(k), val: Math.abs(evalFn(list) ?? 0) })).sort((a, z) => z.val - a.val || a.part.label.localeCompare(z.part.label)).map((one) => one.part)
  const rows = inOrder(rowOrder, rowMap, rowNameFn), cols = inOrder(colOrder, colMap, colNameFn)
  const cells: Record<string, PivotCell> = {}
  for (const r of rows) for (const c of cols) { const ck = `${r.key}~${c.key}`, list = cellMap.get(ck) ?? []; cells[ck] = { value: list.length ? evalFn(list) : null, facts: list } }
  const rowTotals: Record<string, number | null> = {}, colTotals: Record<string, number | null> = {}
  for (const r of rows) rowTotals[r.key] = evalFn(rowMap.get(r.key) ?? [])
  for (const c of cols) colTotals[c.key] = evalFn(colMap.get(c.key) ?? [])
  return { rows, cols, cells, rowTotals, colTotals, grandTotal: evalFn(facts) }
}

function work(box: Box, ask: Question, now: number): Answer {
  const zone = zoneOf(box), lang = langOf(box), today = dayOf(now, zone), step = ask.step, many = Math.min(400, Math.max(1, ask.many ?? MANY[step ?? 'day'])), calc = calcOf(ask), stands = standsNow(ask), own = box.one('house', 'house')?.currency ?? 'USD'
  // Checklists follow from their rule, so they are asked for so many days back and no more. Twice as many: the time before is compared.
  const back = step ? firstDay(moveStretch(inStretch(today, step), step, -many * 2)) : dayAfter(today, -(ask.many ?? 60))
  const lies = ask.of === 'stock' && figureOf(ask) === 'value' ? ofWorth(box, ask, today, lang) : undefined
  const raw: Raw = lies ? lies
    : ask.of === 'table' ? ofTable(box, ask, zone, today, lang)
    : ask.of === 'orders' ? ofOrders(box, ask, zone, today, lang)
    : ask.of === 'lines' ? ofLines(box, ask, zone, today, lang)
    : ask.of === 'buyers' ? ofBuyers(box, ask, zone, today, lang)
    : ask.of === 'money' ? ofMoney(box, ask, today, lang)
    : ask.of === 'payments' ? ofPayments(box, ask, zone, today, lang)
    : ask.of === 'stock' ? ofStock(box, ask, zone, today, lang)
    : ask.of === 'hours' ? ofHours(box, ask, zone, today, now, lang)
    : ask.of === 'customers' ? ofCustomers(box, ask, zone, today, now, lang)
    : ask.of === 'checks' ? ofChecks(box, ask, today, back)
    : ofAgents(box, ask, zone, today)

  // Separate by currency for money queries so two currencies are NEVER added together.
  const byCur = new Map<string, Fact[]>()
  if (raw.isMoney) {
    for (const f of raw.facts) {
      const c = f.currency ?? own
      let arr = byCur.get(c); if (!arr) { arr = []; byCur.set(c, arr) }; arr.push(f)
    }
  }
  const curKeys = raw.isMoney ? [...byCur.keys()].sort((a, z) => (a === own ? -1 : z === own ? 1 : a.localeCompare(z))) : []
  const primaryCur = raw.isMoney ? (ask.only?.currency ?? (byCur.has(own) ? own : curKeys[0] ?? own)) : undefined
  const primaryFacts = raw.isMoney ? (byCur.get(primaryCur!) ?? []) : raw.facts
  const others = raw.isMoney ? raw.facts.length - primaryFacts.length : (raw.others ?? 0)
  const displayUnit = calc === 'share' ? shareUnit : calc === 'count' ? countUnit : (raw.isMoney ? moneyUnit(box, primaryCur) : raw.unit)

  const split = ask.by || figureOf(ask) === 'both'
  const heaps = (facts: Fact[]) => { const by = new Map<string, Fact[]>(); for (const one of facts) for (const key of one.keys) { const heap = by.get(key); if (heap) heap.push(one); else by.set(key, [one]) } return by }
  const runSlice = (facts: Fact[], sliceUnit: Unit, unfiltered?: Fact[]): { all: number | null; inside: Fact[]; dots: Dot[]; lines: Line[]; pivot?: PivotAnswer; quiet: number } => {
    const shareDenom = calc === 'share'
      ? (split || step || ask.then
          ? facts.reduce((n, f) => n + Math.abs(f.n), 0)
          : (ask.of === 'buyers' && figureOf(ask) === 'repeat'
              ? (unfiltered ?? facts).length
              : (unfiltered ?? facts).reduce((n, f) => n + Math.abs(f.n), 0)))
      : undefined
    const evalWhole = (list: Fact[]) => valueOf(list, sliceUnit, calc, calc === 'share' ? (split || step || ask.then ? (list.length ? list.reduce((n, f) => n + Math.abs(f.n), 0) : 0) : shareDenom) : undefined)
    const evalBucket = (list: Fact[]) => valueOf(list, sliceUnit, calc, shareDenom)

    if (!step) {
      const inside = ask.of === 'table' || stands || !ask.many ? facts : facts.filter((one) => !one.day || one.day > back)
      const by = heaps(inside), size = (one: Dot) => Math.abs(one.value ?? 0)
      const turns = split && inside.length ? inTurn(ask.by, by.keys()) : undefined
      const dots = split ? (turns ? turns.map((key) => [key, by.get(key) ?? []] as const) : [...by]).map(([key, list]): Dot => ({ ...raw.name(key), value: list.length || !turns ? evalBucket(list) : 0, facts: list })) : []
      if (!turns) dots.sort((a, z) => Number(!a.key) - Number(!z.key) || (a.person && z.person ? 0 : size(z) - size(a)) || a.label.localeCompare(z.label))
      const pivot = ask.by && ask.then && raw.thenName
        ? buildPivot(inside, (f) => f.keys, (f) => f.thenKeys ?? [NONE], raw.name, raw.thenName, evalBucket, turns, inTurn(ask.then, new Set(inside.flatMap((f) => f.thenKeys ?? []))))
        : undefined
      return { all: evalWhole(inside), inside, dots, lines: [], pivot, quiet: 0 }
    }
    const nowIn = inStretch(today, step)
    let last = today
    for (let i = 0; i < facts.length; i += 1) { const d = facts[i]!.day; if (d && d > last) last = d }
    const ahead = ask.of === 'table' && ask.date !== 'made' && last > today ? Math.min(Math.floor(many / 2), stretchesTo(nowIn, inStretch(last, step), step)) : 0
    const keys = Array.from({ length: many }, (_, n) => moveStretch(nowIn, step, ahead - many + 1 + n)), place = new Map(keys.map((key, n) => [key, n]))
    if (stands && (ask.of === 'money' || lies)) {
      const cur = sliceUnit.currency ?? primaryCur ?? own, who = ask.only?.who, end = (key: string) => { const day = lastDay(key, step); return day > today ? today : day }
      const owed = owedSince(box, cur, end(keys[0]!), today), then = lies ? lies.then : (day: string) => owedFacts(box, ask, cur, owed(day)).filter((one) => !who || one.who.includes(who))
      const dots = keys.map((key): Dot => { const list = end(key) === today ? facts : then(end(key)); return { key, label: key, value: valueOf(list, sliceUnit, calc), facts: list } })
      return { all: evalWhole(facts), inside: facts, dots, lines: [], quiet: quietIn(dots, facts, step) }
    }
    const cells: Fact[][] = keys.map(() => []), inside: Fact[] = []
    for (const one of facts) { const at = one.day === undefined ? undefined : place.get(inStretch(one.day, step)); if (at !== undefined) { cells[at]!.push(one); inside.push(one) } }
    const stepDenom = calc === 'share' ? inside.reduce((n, f) => n + Math.abs(f.n), 0) : undefined
    const evalStep = (list: Fact[]) => valueOf(list, sliceUnit, calc, stepDenom)
    const row = (part: Part, pick: (one: Fact) => boolean): Line => ({ ...part, dots: keys.map((key, n) => { const list = cells[n]!.filter(pick); return { key, label: key, value: evalStep(list), facts: list } }) })
    const dots = row({ key: '', label: '' }, () => true).dots
    const by = split ? [...heaps(inside)].map(([key, list]) => ({ part: raw.name(key), size: Math.abs(evalStep(list) ?? 0) })).sort((a, z) => (raw.order ? raw.order.indexOf(a.part.key) - raw.order.indexOf(z.part.key) : z.size - a.size)) : []
    const shown = by.length > MOST_LINES + 1 ? [...by].sort((a, z) => z.size - a.size).slice(0, MOST_LINES) : by
    const kept = new Set(shown.map((one) => one.part.key))
    const lines = shown.map(({ part }) => row(part, (one) => one.keys.includes(part.key)))
    if (shown.length < by.length) lines.push(row({ key: '…', label: T(lang, `${by.length - shown.length} others`, `${by.length - shown.length} mục khác`) }, (one) => !one.keys.some((key) => kept.has(key))))
    const pivot = split ? buildPivot(inside, (f) => f.keys, (f) => (f.day ? [inStretch(f.day, step)] : []), raw.name, (k) => ({ key: k, label: k }), evalStep, inside.length ? inTurn(ask.by, new Set(inside.flatMap((f) => f.keys))) : undefined, keys) : undefined
    return { all: stands ? evalWhole(facts) : evalWhole(inside), inside, dots, lines, pivot, quiet: quietIn(dots, facts, step) }
  }

  const main = runSlice(primaryFacts, displayUnit, raw.isMoney ? raw.unfiltered?.filter((f) => (f.currency ?? own) === primaryCur) : raw.unfiltered)
  const currencies: CurrencyAnswer[] = raw.isMoney
    ? (curKeys.length ? curKeys : [primaryCur!]).map((c) => {
        const u = calc === 'share' ? shareUnit : moneyUnit(box, c)
        if (c === primaryCur) return { currency: c, unit: u, all: main.all, dots: main.dots, lines: main.lines, facts: main.inside }
        const sl = runSlice(byCur.get(c) ?? [], u, raw.unfiltered?.filter((f) => (f.currency ?? own) === c))
        return { currency: c, unit: u, all: sl.all, dots: sl.dots, lines: sl.lines, facts: sl.inside }
      })
    : []

  return {
    ask,
    unit: displayUnit,
    stands,
    all: main.all,
    facts: main.inside,
    dots: main.dots,
    step,
    lines: main.lines,
    currencies,
    ...(main.pivot ? { pivot: main.pivot } : {}),
    overlap: primaryFacts.some((one) => one.keys.length > 1),
    others,
    quiet: main.quiet,
  }
}

/** What an answer is made of: when none of these has changed, it still holds. */
const NEEDS: Record<Question['of'], Kind[]> = {
  orders: ['order', 'drawer', 'row', 'table', 'person'],
  lines: ['order', 'drawer', 'row', 'table', 'person'],
  buyers: ['order', 'bill', 'buyer', 'payment', 'drawer', 'row', 'table', 'person'],
  money: ['bill', 'payment', 'order', 'openingDebt', 'transit', 'buy', 'drawer', 'transfer', 'tradeIn', 'triOffset', 'entry', 'row'],
  payments: ['payment', 'order', 'bill', 'drawer', 'person'],
  stock: ['trip', 'batch', 'row', 'table', 'person', 'slip'],
  hours: ['shift', 'row', 'person', 'table'],
  customers: ['thread', 'turn', 'person'],
  checks: ['list', 'round', 'person'],
  agents: ['job', 'deed', 'person'],
  table: ['row', 'table', 'person'],
}
export function needs(box: Box, ask: Question): Kind[] { const live = ask.of === 'table' && box.all('table').some((one) => one.fields.some((field) => field.type === 'live')); return ['house', ...NEEDS[ask.of], ...(live ? (['shift', 'bill'] as const) : [])] }
const marks = new WeakMap<object, number>(); let mark = 0
const markOf = (thing: object) => { let n = marks.get(thing); if (!n) marks.set(thing, n = ++mark); return n }
/** One word for how all that it needs stands. A running clock and a customer who waits move on by the minute, the rest by the day. */
export function tagOf(box: Box, ask: Question, now: number): string { return `${needs(box, ask).map((kind) => markOf(box.all(kind))).join('.')} ${box.me} ${getLocale()} ${ask.of === 'hours' || ask.of === 'customers' || (ask.of === 'table' && needs(box, ask).includes('shift')) ? Math.floor(now / 60_000) : dayOf(now, zoneOf(box))}` }
const had = new Map<string, Answer | null>()
/** So many things all kept answers may hold: a year of orders asked in forty ways is forty times a year of orders. */
const HOLDS = 250_000; let held = 0
const sizeOf = (one: Answer | null | undefined) => (one ? one.facts.length + one.currencies.slice(1).reduce((n, each) => n + each.facts.length, 0) : 0)

/** The answer, or nothing when what it is made of is gone. Asked twice, it is worked out once. */
export function answerTo(box: Box, ask: Question, now = Date.now()): Answer | null {
  const key = `${tagOf(box, ask, now)} ${JSON.stringify(ask)}`, before = had.get(key)
  if (before !== undefined) { had.delete(key); had.set(key, before); return before }
  const answer = gone(box, ask) ? null : work(box, ask, now)
  had.set(key, answer); held += sizeOf(answer)
  for (const [old, one] of had) { if (old === key || (had.size <= 240 && held <= HOLDS)) break; had.delete(old); held -= sizeOf(one) }
  return answer
}

/** This stretch against the one before, up to the same day in it: ten days of March are not compared with all of February. */
export interface Move { now: number | null; was: number | null; /** What the one before came to by its end. */ whole: number | null; step: Stretch; key: string; facts: Fact[]; before: Fact[] }
export function moveOf(box: Box, ask: Question, now = Date.now(), year = false): Move | null {
  // Parts of a whole are the whole together, before as now.
  if (ask.calc === 'share') return null
  const step = ask.only?.days && !standsNow(ask) ? undefined : ask.step
  if (!step) {
    // Also support period comparison when `only.days` is set (e.g. last 30 days vs the 30 days before).
    const days = ask.only?.days
    if (!days) return null
    const zone = zoneOf(box), today = dayOf(now, zone)
    const fromNow = dayAfter(today, -(days - 1)), untilPrev = year ? dayAfter(today, -364) : dayAfter(fromNow, -1), fromPrev = dayAfter(untilPrev, -(days - 1))
    const cur = answerTo(box, { ...ask, by: undefined, then: undefined, step: undefined, many: undefined, only: { ...ask.only, days: undefined, from: fromNow, until: today } }, now)
    const prev = answerTo(box, { ...ask, by: undefined, then: undefined, step: undefined, many: undefined, only: { ...ask.only, days: undefined, from: fromPrev, until: untilPrev } }, now)
    if (!cur || !prev) return null
    return { now: cur.all, was: prev.facts.length ? prev.all : null, whole: prev.all, step: 'day', key: today, facts: cur.facts, before: prev.facts }
  }
  const calc = calcOf(ask)
  const span = year ? (step === 'month' ? 12 : step === 'week' ? 52 : 364) : 1
  const cleanAsk: Question = { ...ask, by: undefined, then: undefined, figure: ask.figure === 'both' ? 'left' : ask.figure, many: Math.max(span + 1, 2) }
  const answer = answerTo(box, cleanAsk, now); if (!answer) return null
  const today = dayOf(now, zoneOf(box)), key = inStretch(today, step), at = answer.dots.findIndex((one) => one.key === key), here = answer.dots[at], last = answer.dots[at - span] ?? answerTo(box, { ...cleanAsk, many: (span + 1) * 2 }, now)?.dots.find((one) => one.key === moveStretch(key, step, -span)); if (!here || !last) return null
  if (step === 'day' && !answer.stands) {
    // Today is hardly begun and yesterday was a Sunday: by the day it is seven days against the seven before them.
    const all = answerTo(box, { ...cleanAsk, many: (year ? 364 : 7) + 7 }, now)!.dots.filter((one) => one.key <= today), week = all.slice(-7).flatMap((one) => one.facts), old = (year ? all.slice(-371, -364) : all.slice(-14, -7)).flatMap((one) => one.facts)
    return { now: valueOf(week, answer.unit, calc), was: old.length ? valueOf(old, answer.unit, calc) : null, whole: valueOf(old, answer.unit, calc), step, key, facts: week, before: old }
  }
  if (answer.stands) return { now: here.value, was: last.facts.length || here.facts.length ? last.value : null, whole: last.value, step, key, facts: here.facts, before: last.facts }
  const along = gap(firstDay(key), today), before = last.facts.filter((one) => gap(firstDay(last.key), one.day!) <= along), some = here.facts.filter((one) => one.day! <= today)
  return { now: valueOf(some, answer.unit, calc), was: last.facts.length ? valueOf(before, answer.unit, calc) : null, whole: last.value, step, key, facts: some, before }
}

/** The parts that did most of it, up or down. For an average nobody "did" it, so there it is the parts that differ most. */
export function because(box: Box, ask: Question, move: Move, now = Date.now()): (Part & { by: number; facts: Fact[] })[] {
  const table = ask.of === 'table' ? box.one('table', ask.table) : undefined, by = ask.by ?? (table ? partsIn(table)[0]?.id : partsOf(ask.of, ask.figure)[ask.of === 'hours' ? 1 : 0]); if (!by || averages(ask) || calcOf(ask) === 'share') return []
  const split = answerTo(box, { ...ask, by, then: undefined, figure: ask.figure === 'both' ? 'left' : ask.figure, step: undefined, many: ask.of === 'checks' ? 70 : undefined }, now); if (!split) return []
  const id = (one: Fact) => `${one.on.of} ${one.on.id} ${one.day} ${one.name} ${one.n}`, count = (facts: Fact[]) => { const by = new Map<string, number>(); for (const one of facts) by.set(id(one), (by.get(id(one)) ?? 0) + 1); return by }, is = count(move.facts), was = count(move.before)
  return split.dots.map((dot) => { const pick = (some: Map<string, number>) => { const left = new Map(some); return dot.facts.filter((one) => { const key = id(one), many = left.get(key) ?? 0; if (many) left.set(key, many - 1); return many > 0 }) }, sum = (facts: Fact[]) => facts.reduce((n, one) => n + one.n, 0), nowF = pick(is), beforeF = pick(was); return { key: dot.key, label: dot.label, choice: dot.choice, person: dot.person, facts: [...nowF, ...beforeF], by: (sum(nowF) - sum(beforeF)) / split.unit.scale } }).filter((one) => one.by).sort((a, z) => Math.abs(z.by) - Math.abs(a.by)).slice(0, 3)
}

/** What stands behind one part of a drawing: a day, a person, or one pivot/matrix cell (`row~col`). */
export function behind(answer: Answer, key: string): { label?: Dot | Line | Part; facts: Fact[] } {
  if (key.includes('~')) {
    const [r = '', c = ''] = key.split('~')
    if (answer.pivot?.cells[key]) {
      const rowP = answer.pivot.rows.find((one) => one.key === r), colP = answer.pivot.cols.find((one) => one.key === c)
      return { label: { key, label: [rowP?.label ?? r, colP?.label ?? c].filter(Boolean).join(' · ') }, facts: answer.pivot.cells[key]!.facts }
    }
    const line = answer.lines.find((one) => one.key === r), dot = line?.dots.find((one) => one.key === c)
    if (line && dot) return { label: { key, label: `${line.label} · ${dot.label}` }, facts: dot.facts }
  }
  const dot = answer.dots.find((one) => one.key === key); if (dot) return { label: dot, facts: dot.facts }
  const line = answer.lines.find((one) => one.key === key); return line ? { label: line, facts: line.dots.flatMap((one) => one.facts) } : { facts: answer.facts }
}
