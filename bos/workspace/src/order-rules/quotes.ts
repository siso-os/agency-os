// origin: siso build. What somebody asked for and has not agreed to yet. It is an order that is still a draft, with the step it stands at: once they say
// yes it goes on as the same order, so nothing is typed again.
import type { Box } from '../base/box.ts'
import type { Order, OrderFrom, Quote } from '../base/model.ts'
import { bring } from './acts.ts'
import { newLine, newOrder } from './new.ts'
import { dayIn } from '../calendar/times.ts'
import { isAbove, isOwner, type World } from '../base/line.ts'
import { same } from '../base/merge.ts'
import { agreedModeOf, priceStop, stockStop, type PriceAudit } from './selling.ts'
import { groupFor, planned } from '../trade/terms.ts'
import { isAhead, newest, laid, sentOnce, taken, versionOf } from '../trade/versions.ts'
import { isFilled, sumOf, type Stop } from './order.ts'

export type Step = Quote['step']
export const STEPS: Step[] = ['new', 'talk', 'sent', 'yes', 'no']
/** The step after this one, for the button on its line. */
export const nextStep: Partial<Record<Step, Step>> = { new: 'sent', talk: 'sent', sent: 'yes' }
/** It is still talked about: nobody has to confirm it, and it is no order yet. */
export const isAsked = (one: Order) => !!one.quote && one.state === 'draft'
/** An order that was agreed says yes by itself, one that was called off no. */
export const stepOf = (one: Order): Step => (one.state === 'draft' ? one.quote?.step ?? 'new' : one.state === 'cancelled' ? 'no' : 'yes')
/** Nobody can say yes to it any more. */
export const isOut = (one: Order, today: string) => !!one.quote?.until && one.quote.until < today && !['yes', 'no'].includes(stepOf(one))
export interface Asking { who: string; row?: string; title?: string; from?: OrderFrom; note?: string; whose?: string }
export function ask(box: Box, { who, row, title, from, note, whose }: Asking): Stop | Order {
  if (!who.trim()) return 'empty'
  return box.put('order', newOrder(box, { who: who.trim(), lines: [newLine()], ...(row ? { row } : {}), ...(from ? { from } : {}), ...(note?.trim() ? { note: note.trim() } : {}), ...(whose ? { whose } : {}), quote: { step: 'new', at: Date.now(), ...(title?.trim() ? { title: title.trim() } : {}) } }))
}
/** To another step. Yes makes it an order and keeps its goods, so there has to be something in it; no says why. */
export function step(box: Box, id: string, to: Step, why = ''): Stop | undefined {
  const had = box.one('order', id)
  if (!had?.quote) return 'gone'
  if (!isAsked(had)) return to === 'yes' && had.quote.conversion && had.state !== 'cancelled' ? undefined : 'closed'
  if (to === 'yes') {
    const stop = quoteStop(box, had, quoteDay(box), box.me, true)
    if (stop) return stop
  }
  if (to === 'no' && !why.trim()) return 'why'
  if ((to === 'yes' || to === 'sent') && !isFilled(had)) return 'empty'
  const now = Date.now(), day = quoteDay(box, now), plans = box.one('house', 'house')?.plans, /** What they said yes to on their page, whatever the draft says since. */ took = to === 'yes' ? had.quote.versions?.find((each) => each.n === had.quote!.took?.n) : undefined, one = !took && had.quote.plan ? { ...had, ...planned(had, plans?.find((each) => each.id === had.quote!.plan), '') } : had, { why: _, ...rest } = one.quote!, quote: Quote = { ...rest, ...(to === 'sent' ? sentOnce(one, box.me, now, day, plans, groupFor(box, one.row)?.id) : {}), step: to, at: Date.now(), ...(to === 'no' ? { why: why.trim() } : {}), ...(to === 'sent' ? { told: Date.now() } : {}) }
  if (to === 'sent' && quote.versions?.length !== had.quote.versions?.length) {
    delete quote.took
    delete quote.conversion
  }
  // A quote keeps nothing, so more may be offered than lies there. Once it is an order its goods have to be free.
  if (to === 'yes') { const few = stockStop(box, [{ of: 'order', item: id, was: had, now: { ...one, ...(took ? laid(took, day) : {}), state: 'confirmed' }, by: box.me }]); if (few) return few }
  // Whoever sends a price under the lowest one says why with it: what was sent cannot be given a reason afterwards.
  if (to === 'sent' && quote.versions?.length !== had.quote.versions?.length && priceStop(box, one, box.me, 'preview') === 'waive') return 'why'
  if (to === 'yes') quote.conversion = conversionKey(had)
  let stop: Stop | undefined
  box.together(() => { box.patch('order', id, { quote, ...(one.lines === had.lines ? {} : { lines: one.lines }), ...(took ? laid(took, day) : to === 'yes' ? taken(versionOf(one, box.me, now, day, plans), day) : {}) }); if (to === 'yes') stop = bring(box, id, 'confirmed') })
  return stop
}
const MONTH = 30 * 86_400_000
/** Of those answered in the last thirty days, how many said yes. Nothing was answered: no number. */
export function yesRate(all: Order[], now: number): number | undefined {
  const said = all.filter((one) => one.quote && now - one.quote.at < MONTH && ['yes', 'no'].includes(stepOf(one)))
  return said.length ? said.filter((one) => stepOf(one) === 'yes').length / said.length : undefined
}

export const quoteDay = (here: World, now = Date.now()) => dayIn(now, here.one('house', 'house')?.zone ?? 'UTC')
export const conversionKey = (order: Order) => JSON.stringify([order.id, newest(order)?.n ?? 0])
/** A quote already owns the order id. Replays return that order, even on a later day. */
export function convert(box: Box, id: string, key: string): { order: Order; alreadyExisted: boolean } | Stop {
  const one = box.one('order', id)
  if (!one?.quote) return 'gone'
  if (key !== conversionKey(one)) return 'twice'
  if (one.quote.conversion === key && one.state !== 'draft') return { order: one, alreadyExisted: true }
  const stop = step(box, id, 'yes')
  return stop ?? { order: box.one('order', id)!, alreadyExisted: false }
}
/** Whom an order is for, as a decision on its price remembers them. */
export const customerOf = (one: Pick<Order, 'row' | 'who'>) => one.row ?? one.who.trim()
/** The owner was asked about the supplier's price of this version, for this customer. */
export const supplierAsk = (one: Order) => (one.supplierReview && one.supplierReview.n === newest(one)?.n && one.supplierReview.customer === customerOf(one) ? one.supplierReview : undefined)
/** A decision from before they said whom they were for was for whoever the order was for until now. */
export const decidedFor = (was: Order, now: Order): Order => (now.quote?.reviews?.some(r => r.customer === undefined) && customerOf(was) !== customerOf(now)
  ? { ...now, quote: { ...now.quote, reviews: now.quote.reviews.map(r => (r.customer === undefined ? { ...r, customer: customerOf(was) } : r)) } } : now)
export function reviewOf(here: World, one: Order) {
  const last = newest(one)
  if (!last) return
  const result = one.quote?.reviews?.find(r => r.n === last.n && (r.customer === undefined || r.customer === customerOf(one)))
  const why = one.supplierReview?.n === last.n ? 'loss' :
    priceStop(here, { ...one, ...laid(last, quoteDay(here)), discountReason: last.discountReason }, last.by, 'preview')
  if (!why && !result) return
  const can = (by: string) => by !== last.by && by !== one.by && (isOwner(here.one('person', by)) || (why === 'limit' && isAbove(here, by, last.by)))
  return { n: last.n, why, can, result, approved: !!result?.approved && can(result.by) }
}
/** Prices that nobody lets through without saying why. */
const LOW = ['loss', 'floor', 'waive', 'costless']
/** The reason is still to be given: what was sent says none, and the price is under its cost or its lowest. What the owner was asked about a supplier's price has its own answer. */
export const lacksWhy = (one: Order, check: ReturnType<typeof reviewOf>): boolean => !!check?.why && LOW.includes(check.why) && one.supplierReview?.n !== check.n && (newest(one)?.discountReason?.trim().length ?? 0) < 3
export function decideQuote(box: Box, id: string, approved: boolean, why = ''): Stop | undefined {
  const one = box.one('order', id), check = one && reviewOf(box, one)
  if (!one?.quote || !check || check.result || !check.can(box.me) || !isAsked(one)) return 'review'
  if (approved && lacksWhy(one, check) && why.trim().length < 3) return 'why'
  const review = { n: check.n, by: box.me, at: Date.now(), approved, ...(why.trim() ? { why: why.trim() } : {}), customer: customerOf(one) }
  box.patch('order', id, { quote: { ...one.quote, reviews: [...(one.quote.reviews ?? []), review] } })
}
/** A held acceptance always uses the version the customer read. */
export function quoteStop(here: World, one: Order, today = quoteDay(here), by?: string, preview = false): Stop | undefined {
  const last = newest(one), took = one.quote?.took
  const until = last ? last.until : one.quote?.until
  if (until && until < today) return 'expired'
  if (took && last?.n !== took.n) return 'review'
  if (last && !took && isAhead(one, here.one('house', 'house')?.plans)) return 'review'
  if (last?.group) {
    const group = groupFor(here, one.row), actor = here.one('person', by)
    if (group?.id !== last.group || (by && group.hush && !isOwner(actor) && !actor?.roles?.some(id => group.hush!.includes(id)))) return 'review'
  }
  const check = reviewOf(here, one)
  // Staff may have received the approval but no cost column. Only the
  // local preview defers that decision. The write always checks the full book.
  if (preview && check?.why === 'unknown' && check.result?.approved) return
  if (check && !check.approved) return 'review'
}
export function wrongQuote(here: World, was: Order | null, now: Order, by: string, audit?: PriceAudit): Stop | undefined {
  if (was?.quote && !now.quote) return 'review'
  if (!now.quote) return
  const last = newest(now), prior = newest(was ?? now)
  if (last && (!was || last.n !== prior?.n) && (last.n !== (prior && was ? prior.n : 0) + 1 || !same(last.discountReason, now.discountReason) || !!last.taxIn !== !!now.taxIn)) return 'review'
  if (last && (!was || last.n !== prior?.n) && (last.by !== by || !same(last.off, now.off) || last.currency !== now.currency || last.until !== now.quote.until || last.group !== groupFor(here, now.row)?.id)) return 'review'
  const before = (was && decidedFor(was, { ...now, quote: was.quote }).quote?.reviews) ?? [], after = now.quote.reviews ?? []
  if (!same(before, after)) {
    const check = was && reviewOf(here, was), added = after.at(-1)
    if (!was || was.state !== 'draft' || !check || check.result || !check.can(by) || added?.by !== by || added.n !== check.n || added.customer !== customerOf(was) || typeof added.approved !== 'boolean' || !same(before, after.slice(0, -1))) return 'review'
    if (added.approved && lacksWhy(was, check) && (added.why?.trim().length ?? 0) < 3) return 'why'
  }
  if (now.quote.conversion && (now.quote.conversion !== conversionKey(now) || now.quote.step !== 'yes')) return 'twice'
  const accepting = now.quote.step === 'yes' && was?.quote?.step !== 'yes' || !!now.quote.took && !was?.quote?.took
  const confirming = now.state === 'confirmed' && (!was || was.state === 'draft')
  // The server must check the actual selected supplier prices again before conversion.
  if ((accepting || confirming) && now.supplierReview && now.supplierReview.n === last?.n && !now.supplierBuys?.length) return 'review'
  const agreed = agreedModeOf(here, last?.by ?? by) === 'downToCost'
  const added = !!last && (!was || last.n !== prior?.n)
  const sending = agreed && (added || (now.quote.step === 'sent' && was?.quote?.step !== 'sent'))
  if (accepting || confirming || sending) {
    if (was?.quote?.until && !last && was.quote.until < quoteDay(here)) return 'expired'
    if (last && (now.state === 'confirmed' || !now.quote.took) && (!same(last.lines, now.lines.map(({ parts: _, ...line }) => line)) || !same(last.off, now.off) || !!last.taxIn !== !!now.taxIn || last.currency !== now.currency)) return 'review'
    if (agreed && !reviewOf(here, now)?.approved) {
      // Recheck the frozen price, never a later, edited draft. Attribute
      // attempts to the person performing this action, not the original author.
      const sale = last ? { ...now, ...laid(last, quoteDay(here)), discountReason: last.discountReason } : now
      const why = priceStop(here, sale, last?.by ?? by, audit && (attempt => audit({ ...attempt, by })))
      // A frozen version can go to review. It cannot be accepted on
      // submission, and an unversioned price cannot be approved.
      if (why && (!last || accepting || confirming)) return 'review'
    }
    if (accepting || confirming) return quoteStop(here, now, quoteDay(here), by)
  }
}
export function quoteText(one: Order, money: (cents: number) => string, total: string) {
  const sum = sumOf(one)
  return [one.number, ...one.lines.map((line, i) => {
    const amount = sum.lines[i]!.all
    return line.words + ' × ' + line.count + ' · ' + money(Math.round(amount / (line.count || 1))) + ' = ' + money(amount)
  }), total + ' ' + money(sum.all), one.quote?.until].filter(Boolean).join('\n')
}
