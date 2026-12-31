// origin: siso build. What a customer who buys all year reads on their own page: worked out here, field by field, for one row and nobody else. A thing is
// never handed on whole: what goods cost, the least they go for, how many there are, who here did what and what we wrote among ourselves has no field to
// stand in. What is not theirs is `undefined`, the same as what never was. Pure.
import { pendingBalance, type Balance } from './credit.ts'
import type { Box } from '../base/box.ts'
import { plainCode } from '../base/code.ts'
import { rowName } from '../base/links.ts'
import { fold } from '../base/fold.ts'
import { routeHref } from '../came/route.ts'
import { accountOf, areOn, ledgerOf, nextPayDayFor, nowOf, type ShareStatus } from './sent.ts'
import { boardOf, levelProgressOf } from '../partners/engine.ts'
import type { Accord, Buyer, BuyerPlace, DuePart, Order, PlaceKind, QuoteVersion, Row } from '../base/model.ts'
import { debtors, type Piece } from '../debts/owed.ts'
import { billSum } from '../money/sums.ts'
import { dueNow, returned, reviewOf, sumOf, worthOf, type DueNow } from '../order-rules/api.ts'
import { standingIn, tillOf, type Pot } from '../order-rules/pay.ts'
import { regionalShop } from '../shop/settings.ts'
import { mainShop } from '../shop/shops.ts'
import { onTheWay } from '../debts/way.ts'
import { dayKey } from '../fields/values.ts'
import { usually } from '../till/cuts.ts'
import { sells } from '../till/goods.ts'
import { sealOf } from './accord.ts'
import { needsCompanyYes } from './company.ts'
import { noteFor } from './note.ts'
import { depositLeft, standOf, type Standing } from './parts.ts'
import { accordFor, buyerOf, mostFor, priceFor, termFor, type Here } from './price.ts'
import { depositOf, differs, isOver, newest, type Differs } from './versions.ts'

/** Did this edit take somebody's way in away: the page was switched off, the address codes go to is another, somebody was taken off or is reached elsewhere? A session is the
 *  firm's and not one person's, so all of them end; whoever still belongs there comes in again with a new code. */
export function isShut(here: Pick<Box, 'one'>, { of, had, whole }: { of: string; had: unknown; whole: unknown }): boolean {
  if (of === 'buyer' && had) { const a = had as Buyer, z = whole as Buyer | null, now = new Map(z?.people?.map((one) => [one.id, one])); return (!!a.page && !z?.page) || !!a.people?.some((one) => { const has = now.get(one.id); return !has || has.email !== one.email || has.phone !== one.phone || has.role !== one.role || has.limit !== one.limit || !!has.off !== !!one.off }) }
  if (of !== 'row' || !had || !here.one('buyer', (had as Row).id)) return false
  const a = had as Row, z = whole as Row | null; if (!z || (z.bin && !a.bin)) return true
  return !!here.one('table', a.table)?.fields.some((one) => (one.type === 'email' || one.type === 'phone') && !!a.values[one.id] && a.values[one.id] !== z.values[one.id])
}
/** Whose page it is: a customer whose page is open, and whose row is still there. */
export function isIn(here: Here, row: string | undefined): row is string { const one = here.one('row', row); return !!one && !one.bin && buyerOf(here, row)?.page === true }
const nameAt = (here: Here, id: string) => rowName(here as unknown as Box, id)
const homeMoney = (here: Here) => here.one('house', 'house')!.currency

export type Stage = 'asked' | 'confirmed' | 'ready' | 'over' | 'cancelled'
export interface CompanyMark { by: string; byName?: string; needs: boolean; approvedBy?: string; approvedTotal?: number }
export interface OrderRow { balance?: Balance; id: string; number: string; day: string; stage: Stage; all: number; /** Still to be sent: what is on its way to us is not asked for again. */ owes: number; away: number; currency: string; words: string; company?: CompanyMark }
const companyMarkOf = (one: Order): CompanyMark | undefined => one.company ? { by: one.company.by, ...(one.company.name ? { byName: one.company.name } : {}), needs: needsCompanyYes(one), ...(one.company.yes ? { approvedBy: one.company.yes.name, approvedTotal: one.company.yes.total } : {}) } : undefined
/** What of their money has set out and is not here yet, order by order. */
export function awayFor(here: Here, row: string, today = dayKey(Date.now())): Map<string, { cents: number; currency: string }> { const all = new Map<string, { cents: number; currency: string }>(); for (const { transit, left, row: whose } of onTheWay(here, today)) if (whose === row) { const key = transit.order ?? here.one('bill', transit.bill)?.order ?? transit.bill!; all.set(key, { cents: (all.get(key)?.cents ?? 0) + left, currency: transit.currency }) } return all }
/** Theirs, and past the talking: what stands, and what they sent us from this page and we have not said yes to. */
const theirs = (row: string) => (one: Order) => one.row === row && (one.state !== 'draft' || (one.from === 'trade' && !one.quote))
const lineOf = (here: Here, one: Order, pot: Pot, away = 0): OrderRow => { const company = companyMarkOf(one); return { balance: pendingBalance(here, one), id: one.id, number: one.number, day: dayKey(one.at), stage: one.state === 'draft' ? 'asked' : one.state, all: worthOf(one), owes: one.state === 'draft' || one.state === 'cancelled' ? 0 : Math.max(0, pot.owes - away), away, currency: one.currency, words: one.lines.map((each) => each.words).filter(Boolean).slice(0, 3).join(', '), ...(company ? { company } : {}) } }
export function ordersOf(here: Here, row: string): OrderRow[] { const till = tillOf(here), away = awayFor(here, row); return here.all('order').filter(theirs(row)).sort((a, z) => z.at - a.at).map((one) => lineOf(here, one, till.order(one), away.get(one.id)?.cents)) }

export interface Line { id: string; words: string; count: number; price: number; all: number; /** It can be had again, for so much today. */ again?: number }
export interface OrderPage extends OrderRow { lines: Line[]; off: number; tax: number; back: number; paid: { day: string; cents: number; back?: true }[]; /** Paid in parts: each with what is still to come. */ parts?: Standing[]; /** Before we begin. */ deposit: number; /** What a card is asked for now. */ due: DueNow; place?: string; to?: string; pay?: Pay }
const linesOf = (lines: Order['lines'], sum: ReturnType<typeof sumOf>): Line[] => lines.map((one) => ({ id: one.id, words: one.words, count: one.count, price: one.price, all: sum.lines.find((each) => each.id === one.id)?.all ?? 0 }))
export function orderOf(here: Here, row: string, id: string, today = dayKey(Date.now())): OrderPage | undefined {
  const one = here.one('order', id); if (!one || !theirs(row)(one)) return
  const pot = tillOf(here).order(one), sum = sumOf(one), away = awayFor(here, row).get(id)?.cents ?? 0, now = lineOf(here, one, pot, away), deposit = depositLeft(one, pot.paid + away)
  return { ...now, lines: linesOf(one.lines, sum).map((line, n) => { const stock = one.lines[n]!.stock, again = stock && isSold(here, stock) ? priceFor(here, row, stock) : undefined; return { ...line, ...(again === undefined ? {} : { again }) } }), off: sum.off, tax: one.taxIn ? 0 : sum.tax, back: returned(one).all,
    paid: standingIn(pot.entries).map((each) => ({ day: each.on ?? dayKey(each.at), cents: each.amount, ...(each.dir === 'back' ? { back: true as const } : {}) })), ...(one.parts ? { parts: standOf(one.parts, now.owes) } : {}), deposit, due: one.state === 'draft' ? { now: 0, all: 0, is: 'all' } : dueNow(here, pot, today), ...(one.place ? { place: one.place } : {}), ...(one.to?.name ? { to: one.to.name } : {}),
    ...(deposit ? { pay: payOf(here, row, deposit, one.currency, [one.number]) } : {}) }
}

/** A thing the world may know of: on sale, and not kept off the web. */
export function isSold(here: Here, id: string): boolean { const row = here.one('row', id), table = row && !row.bin ? here.one('table', row.table) : undefined; return !!table && sells(table) && (!table.sell!.online || row!.values[table.sell!.online] === true) && usually(here, id) !== undefined }
export interface Price { id: string; name: string; /** Product codes (SKU/barcode) where the catalogue has them. */ codes?: string[]; price: number; /** What everybody else pays, where that is more. */ list?: number }
/** What they pay, thing by thing. What was agreed with them stands here whether it is on the web or not. */
export function pricesOf(here: Here, row: string, asked = ''): Price[] {
  const agreed = accordFor(here, row)?.prices ?? {}, words = fold(asked).split(/\s+/).filter(Boolean).slice(0, 8)
  return here.all('row').filter((one) => !one.bin && (one.id in agreed || isSold(here, one.id))).flatMap((one) => {
    const name = nameAt(here, one.id), price = priceFor(here, row, one.id), list = usually(here, one.id)
    const table = here.one('table', one.table), codeField = table?.sell?.code, rawCode = codeField ? one.values[codeField] : undefined
    const codes = typeof rawCode === 'string' || typeof rawCode === 'number' ? String(rawCode).split(/[,;\s]+/).map(plainCode).filter(Boolean) : []
    const says = `${fold(name)} ${codes.map(fold).join(' ')}`
    return price === undefined || !name || !words.every((word) => says.includes(word)) ? [] : [{ id: one.id, name, ...(codes.length ? { codes } : {}), price, ...(list !== undefined && list > price ? { list } : {}) }]
  }).sort((a, z) => a.name.localeCompare(z.name))
}

/** How to pay so much at once: the words that go with it, and the account a phone can read. */
export interface Pay { cents: number; currency: string; note: string; bank?: string; scan?: { bin: string; account: string; name?: string } }
export function payOf(here: Here & Partial<Pick<Box, 'pack'>>, row: string, cents: number, currency: string, numbers: string[]): Pay {
  const shop = mainShop(here)?.shop, set = shop && regionalShop(shop, here.pack), account = here.all('account').find((one) => one.currency === currency && one.number)
  return { cents, currency, note: noteFor(buyerOf(here, row)?.code ?? '', numbers), ...(set?.bank?.trim() ? { bank: set.bank.trim() } : account ? { bank: `${account.name} ${account.number}` } : {}), ...(set?.scan?.account && currency === 'VND' ? { scan: set.scan } : {}) }
}
export interface Open { id: string; number: string; of: Piece['of']; day: string; /** Absent: no day was agreed. */ due?: string; late: number; owes: number; /** The one of so many parts. */ part?: number }
export interface Owing { currency: string; owes: number; over: number; pieces: Open[]; pay: Pay }
export const owingOf = (here: Here, row: string, today = dayKey(Date.now())): Owing[] => debtors(here, today).filter((one) => one.row?.id === row).map((one) => ({ currency: one.currency, owes: one.owes, over: one.over, pieces: one.pieces.map((each) => ({ id: each.id, number: each.number, of: each.of, day: each.on, ...(each.due ? { due: each.due } : {}), late: each.late, owes: each.owes, ...(each.part ? { part: each.part } : {}) })), pay: payOf(here, row, one.owes, one.currency, [...new Set(one.pieces.map((each) => each.number))]) }))

export interface QuoteRow { id: string; number: string; n: number; day: string; until?: string; all: number; currency: string; state: 'open' | 'over' | 'took' | 'yes' | 'no'; company?: CompanyMark }
const stateOf = (one: Order, last: QuoteVersion, today: string): QuoteRow['state'] => (one.state === 'cancelled' || one.quote!.step === 'no' ? 'no' : one.state !== 'draft' ? 'yes' : one.quote!.took ? 'took' : isOver(last, today) ? 'over' : 'open')
const quoteRow = (one: Order, today: string): QuoteRow | undefined => { const last = newest(one), company = companyMarkOf(one); return last && { id: one.id, number: one.number, n: last.n, day: dayKey(last.at), ...(last.until ? { until: last.until } : {}), all: last.all, currency: last.currency, state: stateOf(one, last, today), ...(company ? { company } : {}) } }
export const quotesOf = (here: Here, row: string, today = dayKey(Date.now())): QuoteRow[] => here.all('order').filter((one) => one.row === row && one.quote).sort((a, z) => z.at - a.at).flatMap((one) => quoteRow(one, today) ?? [])
export interface QuotePage extends QuoteRow { pending?: boolean; lines: Line[]; off: number; tax: number; deposit: number; /** Once it is an order: what a card is asked for now. */ due?: DueNow; parts?: DuePart[]; /** Against the one before it. */ changed?: { n: number; lines: Differs[]; all?: { was: number; now: number } }; name?: string }
export function quoteOf(here: Here, row: string, id: string, today = dayKey(Date.now())): QuotePage | undefined {
  const one = here.one('order', id), last = one && newest(one); if (!one || !last || one.row !== row) return
  const sum = sumOf(last), before = one.quote!.versions!.at(-2), changed = before && differs(before, last)
  const review = one.state === 'draft' && reviewOf(here, one)
  return { ...quoteRow(one, today)!, ...(review && !review.approved ? { pending: true } : {}), lines: linesOf(last.lines, sum), off: sum.off, tax: last.taxIn ? 0 : sum.tax, deposit: depositOf(last), ...(one.state === 'draft' || one.state === 'cancelled' ? {} : { due: dueNow(here, tillOf(here).order(one), today) }), ...(last.parts ? { parts: last.parts } : {}), ...(changed ? { changed: { n: before.n, lines: changed.lines, ...(changed.all ? { all: changed.all } : {}) } } : {}), ...(one.quote!.took ? { name: one.quote!.took.name } : {}) }
}

export interface AccordRow { id: string; number: string; from: string; until: string; state: 'sent' | 'signed' | 'off' }
export interface AccordPage extends AccordRow { /** Percent of what the people they send us buy. */ share?: string; days?: number; limit?: number; currency: string; less?: string; note?: string; prices: { name: string; price: number }[]; seal: string; signed?: { name: string; at: number } }
const shown = (row: string) => (one: Accord) => one.row === row && (one.state === 'sent' || one.state === 'signed' || (one.state === 'off' && !!one.signed))
const accordRow = (one: Accord): AccordRow => ({ id: one.id, number: one.number, from: one.from, until: one.until, state: one.state as AccordRow['state'] })
export const accordsOf = (here: Here, row: string): AccordRow[] => here.all('accord').filter(shown(row)).sort((a, z) => z.at - a.at).map(accordRow)
export function accordOf(here: Here, row: string, id: string): AccordPage | undefined {
  const one = here.one('accord', id); if (!one || !shown(row)(one)) return
  const group = here.one('house', 'house')?.groups?.find((each) => each.id === one.group)
  return { ...accordRow(one), currency: one.currency, ...(one.share === undefined ? {} : { share: String(one.share / 100) }), ...(one.days === undefined ? {} : { days: one.days }), ...(one.limit === undefined ? {} : { limit: one.limit }), ...(group && Number(group.less) > 0 ? { less: group.less } : {}), ...(one.note?.trim() ? { note: one.note.trim() } : {}), prices: Object.entries(one.prices ?? {}).map(([good, price]) => ({ name: nameAt(here, good), price })), seal: sealOf(one), ...(one.signed ? { signed: { name: one.signed.name, at: one.signed.at } } : {}) }
}

export interface Move { day: string; is: 'bill' | 'order' | 'paid' | 'back'; number: string; cents: number; /** What was owed after it. */ left: number }
export interface Statement { from: string; until: string; currency: string; before: number; moves: Move[]; left: number }
/** Everything between us from a day on, in the order it happened, with what was owed before and after. */
export function statementOf(here: Here, row: string, from: string, until = dayKey(Date.now()), currency = homeMoney(here)): Statement {
  const till = tillOf(here), pots = new Map<string, Pot>(), all: Omit<Move, 'left'>[] = []
  for (const one of here.all('bill')) if (one.row === row && one.way === 'in' && one.currency === currency && (one.state === 'sent' || one.state === 'paid')) { const pot = till.bill(one); pots.set(pot.order?.id ?? one.id, pot) }
  for (const one of here.all('order')) if (one.row === row && one.currency === currency && one.state !== 'draft' && !pots.has(one.id)) pots.set(one.id, till.order(one))
  for (const pot of pots.values()) {
    const { order } = pot, bills = pot.bills.filter((one) => one.state === 'sent' || one.state === 'paid'), number = bills[0]?.number || order?.number || '', over = order?.steps.findLast((one) => one.to === 'over')?.at
    let asked = 0
    for (const one of bills) { const cents = billSum(one).all; asked += cents; all.push({ day: one.sent, is: 'bill', number: one.number, cents }) }
    if (!bills.length && order && over !== undefined) { asked = pot.worth + returned(order).all; all.push({ day: dayKey(over), is: 'order', number, cents: asked }) }
    const came = order?.back?.at(-1)?.at; if (asked > pot.worth && came !== undefined) all.push({ day: dayKey(came), is: 'back', number, cents: pot.worth - asked })
    for (const one of standingIn(pot.entries)) all.push({ day: one.on ?? dayKey(one.at), is: 'paid', number, cents: one.dir === 'in' ? -one.amount : one.amount })
    if (pot.unsaid) all.push({ day: bills.find((one) => one.state === 'paid')?.paid ?? bills[0]!.sent, is: 'paid', number, cents: -pot.unsaid })
  }
  all.sort((a, z) => a.day.localeCompare(z.day) || Number(a.is === 'paid') - Number(z.is === 'paid'))
  const before = all.reduce((n, one) => (one.day < from ? n + one.cents : n), 0); let left = before
  return { from, until, currency, before, moves: all.filter((one) => one.day >= from && one.day <= until).map((one) => ({ ...one, left: (left += one.cents) })), left }
}

export interface Place { id: string; kind: PlaceKind; name: string; place: string; who?: string; phone?: string }
export const placesOf = (here: Here, row: string): Place[] => (buyerOf(here, row)?.places ?? []).map(({ id, kind, name, place, who, phone }: BuyerPlace) => ({ id, kind, name, place, ...(who ? { who } : {}), ...(phone ? { phone } : {}) }))
export interface Front { name: string; code: string; days: number; limit?: number; currency: string; owing: Owing[]; /** On its way to us, by the money it is in. */ away: { currency: string; cents: number }[]; quotes: QuoteRow[]; signs: AccordRow[]; orders: OrderRow[]; many: number }
export function frontOf(here: Here, row: string, today = dayKey(Date.now())): Front {
  const orders = ordersOf(here, row), currency = homeMoney(here), limit = mostFor(here, row, currency, today)
  return { name: nameAt(here, row), code: buyerOf(here, row)?.code ?? '', days: termFor(here, row, today).days, ...(limit === undefined ? {} : { limit }), currency, owing: owingOf(here, row, today), away: [...awayFor(here, row, today).values()].reduce<{ currency: string; cents: number }[]>((all, one) => { const had = all.find((each) => each.currency === one.currency); if (had) had.cents += one.cents; else all.push({ ...one }); return all }, []), quotes: quotesOf(here, row, today).filter((one) => one.state === 'open' || one.state === 'took'), signs: accordsOf(here, row).filter((one) => one.state === 'sent' && one.until >= today), orders: orders.slice(0, 5), many: orders.length }
}
/** One of the things that lead to the next level: how far they are, and how far it is. Two of them are enough. */
export interface SentNeed { is: 'customers' | 'sold' | 'months' | 'course'; has: number; of: number; met: boolean }
export interface SentLevel { name: string; metCount: number; reached: boolean; nextName?: string; nextPercent?: string; needs: SentNeed[] }
/** What somebody who sends us customers reads: how many came and what they are owed, and nobody's private data. */
export interface SentPerson { id: string; label: string; step: 'received' | 'talking' | 'bought' | 'closed'; until: number }
export interface SentLine { order: string; day: string; cents: number; status: ShareStatus; availableOn?: string; queryId?: string }
export interface SentLink { id: string; name: string; link: string; taps: number }
export interface Sent { percent: string; link?: string; code?: string; came: number; waits: number; earned: number; owes: number; due?: number; holding?: number; disputed?: number; carryOver?: number; nextPayDay?: string; daysToPayDay?: number; hasTax?: boolean; needTax?: boolean; payoutPending?: boolean; onlyPartner?: boolean; started?: boolean; level?: SentLevel; /** What is on its way to them, by the day it is paid. */ coming: { day: string; cents: number }[]; /** Where we pay them: the end of the account is all that is said of it. */ payout?: { how: string; holder?: string; bank?: string; tail?: string }; /** The list of the month, where the house keeps one. */ board?: { mine: boolean; alias?: string; names: { label: string; customers: number; place: number; me: boolean }[] }; /** Agreements that wait for their name. */ signs: AccordRow[]; links?: SentLink[]; people?: SentPerson[]; lines?: SentLine[]; notices?: { id: string; kind: 'joined' | 'level' | 'paid'; at: number; text: string }[]; currency: string; asked: { day: string; cents: number; paid: boolean }[] }
export const isPartner = (here: Here, row: string): boolean => areOn(here) && !!buyerOf(here, row)?.partner
export function sentOf(here: Here, row: string, now = Date.now()): Sent | undefined {
  const partner = buyerOf(here, row)?.partner; if (!partner || !isPartner(here, row)) return
  const sums = ledgerOf(here, row, now), route = here.one('route', partner.route), open = partner.until === undefined && partner.state !== 'ended'
  const routes = here.all('route').filter((one) => (one.partner === row || one.id === partner.route) && !one.off)
  const links: SentLink[] = routes.map((one) => ({ id: one.id, name: one.name, link: routeHref(one.code), taps: Object.values(one.taps ?? {}).reduce((a, b) => a + b, 0) }))
  const people: SentPerson[] = here.all('known').filter((one) => nowOf(here, one.partner) === row).sort((a, z) => z.at - a.at).map((one) => ({ id: one.id, label: one.name.trim().split(/\s+/)[0] || (here.one('house', 'house')?.lang === 'vi' ? 'Khách hàng' : 'A customer'), step: one.step, until: one.until }))
  const lines: SentLine[] = sums.lines.slice(-30).reverse().map((one) => ({ order: one.order.id, day: dayKey(one.order.at), cents: one.cents, status: one.status, ...(one.availableOn ? { availableOn: one.availableOn } : {}), ...(one.queryId ? { queryId: one.queryId } : {}) }))
  const hasOrders = here.all('order').some((one) => one.row === row && one.state !== 'draft')
  const daysToPayDay = sums.nextPayDay ? Math.max(0, Math.ceil((Date.parse(`${sums.nextPayDay}T12:00:00Z`) - now) / 86_400_000)) : undefined
  const far = levelProgressOf(here, row, now, sums), need = far.next?.need
  const needs: SentNeed[] = need ? [
    ...(need.customers === undefined ? [] : [{ is: 'customers' as const, has: far.customers, of: need.customers, met: far.met.customers }]),
    ...(need.sold === undefined ? [] : [{ is: 'sold' as const, has: far.sold, of: need.sold, met: far.met.sold }]),
    ...(need.months === undefined ? [] : [{ is: 'months' as const, has: far.months, of: need.months, met: far.met.months }]),
    ...(need.course ? [{ is: 'course' as const, has: Number(far.coursePassed), of: 1, met: far.met.course }] : []),
  ] : []
  const level: SentLevel | undefined = far.current ? { name: far.current.name, metCount: far.metCount, reached: far.reached, ...(far.next ? { nextName: far.next.name, nextPercent: String(far.next.bps / 100) } : {}), needs } : undefined
  // What is free by a pay day is paid on it; what waits is paid on the first one after it is free. What was paid for something that came back is taken off the first of them.
  const payDay = here.one('house', 'house')?.partners?.payDay, coming = new Map<string, number>(), dayFor = (at: number) => nextPayDayFor(payDay, at)
  if (payDay) {
    if (sums.due > 0 && !sums.belowMin) coming.set(dayFor(now)!, sums.due)
    for (const one of sums.lines) if (one.status === 'holding' && one.availableOn && one.cents > 0) { const day = dayFor(Math.max(now, Date.parse(`${one.availableOn}T12:00:00Z`)))!; coming.set(day, (coming.get(day) ?? 0) + one.cents) }
  }
  const first = [...coming.keys()].sort()[0]; if (first && (sums.due < 0 || sums.belowMin)) { const cents = coming.get(first)! + sums.due; if (cents > 0) coming.set(first, cents); else coming.delete(first) }
  const board = boardOf(here, dayKey(now).slice(0, 7), now)
  const legacyOwes = Math.max(0, sums.earned - sums.paid)
  return {
    percent: open ? String(partner.bps / 100) : '0', ...(route && !route.off && open ? { link: routeHref(route.code) } : {}),
    ...(partner.code && open ? { code: partner.code } : {}),
    came: sums.came, waits: sums.waits, earned: sums.earned, owes: legacyOwes,
    due: sums.due, holding: sums.holding, disputed: sums.disputed, carryOver: sums.carryOver,
    ...(sums.nextPayDay ? { nextPayDay: sums.nextPayDay } : {}), ...(daysToPayDay !== undefined ? { daysToPayDay } : {}),
    hasTax: sums.hasTax, needTax: sums.needTax, payoutPending: !!partner.payout?.pending, coming: [...coming].map(([day, cents]) => ({ day, cents })).sort((a, z) => a.day.localeCompare(z.day)), signs: accordsOf(here, row).filter((one) => one.state === 'sent' && one.until >= dayKey(now)),
    ...(partner.payout?.account || partner.payout?.bank ? { payout: { how: partner.payout.how, ...(partner.payout.holder ? { holder: partner.payout.holder } : {}), ...(partner.payout.bank ? { bank: partner.payout.bank } : {}), ...(partner.payout.account ? { tail: partner.payout.account.replace(/\W/g, '').slice(-4) } : {}) } } : {}),
    ...(board.on ? { board: { mine: !!partner.board?.on, ...(partner.board?.alias ? { alias: partner.board.alias } : {}), names: board.entries.map(({ label, customers, place, partner: whose }) => ({ label, customers, place, me: whose === row })) } } : {}),
    onlyPartner: !hasOrders, started: sums.came > 0, ...(level ? { level } : {}),
    links, people, lines, ...(partner.notices?.length ? { notices: [...partner.notices].slice(-3).reverse() } : {}),
    currency: homeMoney(here),
    asked: here.all('bill').filter((one) => one.shares && one.row === row && (one.state === 'sent' || one.state === 'paid')).sort((a, z) => z.at - a.at).map((one) => ({ day: one.paid ?? one.sent, cents: billSum(one).all, paid: one.state === 'paid' })),
  }
}
