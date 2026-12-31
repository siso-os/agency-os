// origin: siso build. Card payments through Stripe: its own checkout page, events that are checked and worked through once, money written in
// by the same rule as cash (`order-rules/acts.ts`), its fee as a cost, and refunds. What Stripe did and nobody here heard of is found by
// asking: when the customer looks at the page again, and in a round of its own (`look`). No card number comes past this server.
import { ConnectError, createStripeClient, createWebhookHandler, fromStripeAmount, verifyStripeWebhook, type OnceGate, type StripeCheckoutSession } from '@siso-blocks/connect'
import { observed, retryAt, spread } from './foundation.ts'
import { doOnce, type OnceStore } from './foundation.ts'
import { forgetOnce, sqliteOnceStore, type OnceRun } from './foundation.ts'
import { minorDigits } from '@siso-blocks/bos'
import type { Box } from '../base/box.ts'
import { newId, type Bill, type Payment } from '../base/model.ts'
import { feesOf } from '../bank/books.ts'
import { depositOf } from '../booking/ahead.ts'
import { dayIn, zoneOf } from '../calendar/times.ts'
import { pay } from '../order-rules/acts.ts'
import { dueNow, dueOn, type DueNow } from '../order-rules/api.ts'
import { potFor, tillOf } from '../order-rules/pay.ts'
import type { Keep, Run } from './sql.ts'
import { allocations, claim, confirmRefund, currentRefund, finish, transport } from './effect.ts'
import { mustGo, type Holds } from './hold.ts'
import type { Vault } from './vault.ts'

export type PayTargetKind = 'bill' | 'order' | 'visit'

export interface Payable {
  readonly kind: PayTargetKind
  readonly id: string
  readonly orderId?: string
  readonly billId?: string
  readonly amount: number
  readonly currency: string
  readonly name: string
  readonly email?: string
}

export interface StripeDeps {
  readonly holds?: Holds
  readonly keep: Keep
  readonly box: Box
  readonly vault: Pick<Vault, 'get'>
  readonly inTurn: <T>(run: () => Promise<T>) => Promise<T>
  readonly body: (request: Request, most: number) => Promise<Uint8Array<ArrayBuffer> | null>
  readonly say: (en: string, vi: string) => string
  readonly fetch?: typeof fetch
  readonly apiBase?: string
  readonly now?: () => number
}

type On = { of: 'bill' | 'order'; id: string }
type Settled = 'settled' | 'duplicate' | 'refused' | 'currency_mismatch' | 'gone'
type Sent = { ok: true; sent: number } | { ok: false; why: string; again?: boolean }

const MOST_WEBHOOK = 512_000
const KEPT_FOR = 14 * 86_400_000
const MINUTE = 60_000, HOUR = 60 * MINUTE, DAY = 24 * HOUR
/** One event is worked through in seconds. One that a crash cut off is free again after this. */
const HOLD = MINUTE
/** A page somebody left open stops taking money after this. The money may have come in cash since. */
const PAGE_OPEN = HOUR
/** A customer who looks at their bill does not wait longer than this for Stripe. */
const PATIENCE = 4_000
/** How often one thing is asked about when its page is looked at again and again. */
const REST = 10_000
const lines = (run: Run): OnceRun => (sql, params) => [...run(sql, ...params)]

/** Bedrock's do-once over this workspace's own table: work that throws gives the event back, and a crash frees it after `HOLD`. */
export function doOnceGate(keep: Pick<Keep, 'beside'>, clock: () => number = Date.now): OnceGate {
  const at = (run: Run) => sqliteOnceStore<true>(lines(run), clock)
  const store: OnceStore<true> = {
    take: async (...ask) => keep.beside((run) => at(run).take(...ask)),
    keep: async (key, claim, value) => keep.beside((run) => at(run).keep(key, claim, value)),
    drop: async (key, claim) => keep.beside((run) => at(run).drop(key, claim)),
  }
  return {
    async run(key, fingerprint, work) {
      await keep.beside((run) => forgetOnce(lines(run), KEPT_FOR, clock()))
      const got = await doOnce({ store, key, fingerprint, holdMs: HOLD, waits: 0 }, async () => { await work(); return true })
      return got.kind === 'mismatch' ? 'mismatch' : got.kind === 'replayed' ? 'duplicate' : got.kind === 'conflict' ? 'running' : 'first'
    },
  }
}

async function shortHash(text: string): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))
  return [...bytes].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** Resolves what can be paid by card right now for a bill, order (quote or web shop), or booking deposit: what is due now, by the rule the buttons
 *  read as well (`order-rules/due.ts`), or `all` of it where they chose that. */
export function payableFor(box: Pick<Box, 'one' | 'all'>, kind: PayTargetKind, id: string, say: (en: string, vi: string) => string, { today, all }: { today: string; all?: boolean }): Payable | null {
  const sum = (due: DueNow) => (all ? due.all : due.now)
  const named = (due: DueNow, whole: string) => (all || due.is === 'all' ? whole : due.is === 'start' ? `${say('Deposit', 'Tiền cọc')}: ${whole}` : `${say('Part', 'Đợt')} ${due.part}: ${whole}`)
  if (kind === 'bill') {
    const bill = box.one('bill', id)
    if (!bill || bill.way !== 'in' || bill.state !== 'sent') return null
    // What is left on this invoice: the reminder names it, and the page of the card asks for the same.
    const till = tillOf(box), due = dueOn(box, bill, today, till)
    if (due.now <= 0) return null
    return {
      kind: 'bill',
      id: bill.id,
      billId: bill.id,
      ...(bill.order ? { orderId: bill.order } : {}),
      amount: sum(due),
      currency: till.bill(bill).currency,
      name: named(due, `${say('Invoice', 'Hoá đơn')} ${bill.number || bill.id}`.trim()),
      ...(bill.email ? { email: bill.email } : {}),
    }
  }
  if (kind === 'visit') {
    const visit = box.one('visit', id)
    if (!visit || !visit.order) return null
    const offer = box.one('offer', visit.offer)
    const order = box.one('order', visit.order)
    const deposit = depositOf(box, offer, visit)
    if (!order || order.state === 'cancelled' || !deposit || deposit.left <= 0) return null
    return {
      kind: 'visit',
      id: visit.id,
      orderId: order.id,
      amount: deposit.left,
      currency: order.currency,
      name: `${say('Booking deposit', 'Đặt cọc lịch hẹn')}: ${offer?.name ?? order.number}`,
    }
  }
  const order = box.one('order', id)
  if (!order || order.state === 'cancelled') return null
  const till = tillOf(box), pot = till.order(order), due = dueNow(box, pot, today, till)
  if (due.now <= 0) return null
  return {
    kind: 'order',
    id: order.id,
    orderId: order.id,
    amount: sum(due),
    currency: pot.currency,
    name: named(due, `${say('Order', 'Đơn hàng')} ${order.number || order.id}`.trim()),
    ...(order.placed?.email ? { email: order.placed.email } : {}),
  }
}

const onOf = (one: { order?: string; bill?: string } | undefined): On | undefined =>
  one?.order ? { of: 'order', id: one.order } : one?.bill ? { of: 'bill', id: one.bill } : undefined
const paidKey = (paymentIntentId: string) => `stripe/${paymentIntentId}`
const pendingKey = (kind: PayTargetKind, id: string) => `stripe/pending/${kind}/${id}`
const sessionKey = (id: string) => `stripe/session/${id}`

export function openStripe({ holds, keep, box, vault, inTurn, body, say, fetch: way = fetch, apiBase, now: clock = Date.now }: StripeDeps) {
  const owners = () => box.all('person').filter((one) => one.access === 'owner' && !one.agent && !one.left)
  const dayNow = () => dayIn(clock(), zoneOf(box))
  const cameIn = (paymentIntentId: string) => box.all('payment').find((one) => one.key === paidKey(paymentIntentId) && one.dir === 'in')

  /** What was written in this turn is in the book. When it is not, the whole piece of work failed and has to come again. */
  async function written(): Promise<void> {
    if ((await box.settled()).state === 'refused') throw new Error('stripe: the workspace refused what was written')
  }

  /** Tells every owner once about one matter, however often it is looked at. */
  async function tellOwners(matter: string, words: string, on?: On): Promise<void> {
    for (const to of owners()) {
      const id = `stn${await shortHash(`${matter}/${to.id}`)}`
      if (!box.one('notice', id)) box.put('notice', { id, to: to.id, by: to.id, at: clock(), words, ...(on ? { on } : {}) })
    }
  }

  async function readKeys(): Promise<{ key: string; webhook: string } | null> {
    const values = await vault.get('stripe')
    return values?.key && values.webhook ? { key: values.key, webhook: values.webhook } : null
  }
  async function clientNow(waitMs?: number, current = () => true, repeat = false, deferred?: () => void) {
    const keys = await readKeys()
    return keys && createStripeClient({ key: keys.key, digits: minorDigits, apiBase, fetch: async (url, init) => {
      // A local pause has the same safe disposition as a definite 429. The
      // existing effect and idempotency key stay intact for the next round.
      if (repeat && init?.method === 'POST') await new Promise(resolve => setTimeout(resolve, spread(250)))
      if (await retryAt(keep, 'card', repeat, clock())) { deferred?.(); return Response.json({}, { status: 429 }) }
      return transport(holds, current, () => observed(keep, 'card', () => way(url, init), clock))
    }, ...(waitMs ? { waitMs } : {}) })
  }

  async function pendingOf(kind: PayTargetKind, id: string): Promise<string[]> {
    const raw = await keep.secrets.get(pendingKey(kind, id))
    return raw ? (JSON.parse(raw) as string[]) : []
  }
  async function rememberPending(kind: PayTargetKind, id: string, sessionId: string): Promise<void> {
    const list = await pendingOf(kind, id)
    if (!list.includes(sessionId)) await keep.secrets.put(pendingKey(kind, id), JSON.stringify([...list, sessionId].slice(-10)))
    await keep.secrets.put(sessionKey(sessionId), JSON.stringify({ kind, id, at: clock() }))
  }
  async function clearPending(kind: PayTargetKind, id: string, sessionId: string): Promise<void> {
    const rest = (await pendingOf(kind, id)).filter((one) => one !== sessionId)
    if (rest.length) await keep.secrets.put(pendingKey(kind, id), JSON.stringify(rest))
    else await keep.secrets.take(pendingKey(kind, id))
    await keep.secrets.take(sessionKey(sessionId))
  }

  /** What Stripe kept for itself, as a cost that is paid. */
  function writeFee(key: string, fee: number, currency: string, day: string, words: string): void {
    const feeKey = `stripe-fee/${key}`
    if (!Number.isSafeInteger(fee) || fee <= 0 || box.all('bill').some((one) => one.key === feeKey)) return
    const bill: Bill = {
      id: newId(), way: 'out', number: '', who: 'Stripe', heap: feesOf(box), lines: [{ id: newId(), words, count: 1, price: fee }], tax: '0', currency,
      sent: day, due: day, state: 'paid', paid: day, key: feeKey, by: owners()[0]?.id ?? box.me, at: clock(),
    }
    box.put('bill', bill)
  }
  const feeWords = () => say('Card payment fee (Stripe)', 'Phí thanh toán thẻ (Stripe)')

  /** Stripe has the money. It goes into the book once, by the same rule as cash; what the book will not take, the owners hear of. */
  async function settlePayment(input: {
    readonly sessionId?: string
    readonly paymentIntentId: string
    readonly amount: number
    readonly currency: string
    readonly fee?: number
    readonly feeCurrency?: string
    readonly targetKind?: PayTargetKind
    readonly targetId?: string
    readonly billId?: string
    readonly orderId?: string
    readonly day?: string
  }): Promise<Settled> {
    const key = paidKey(input.paymentIntentId), payId = `stp${await shortHash(key)}`, day = input.day ?? dayNow(), paidIn = input.currency.toUpperCase()

    const outcome = await inTurn(async (): Promise<Settled> => {
      await box.settled()
      if (box.all('payment').some((one) => one.key === key || one.id === payId)) return 'duplicate'

      let { orderId, billId } = input
      if (!orderId && !billId && input.targetId) {
        if (input.targetKind === 'bill') billId = input.targetId
        else orderId = input.targetKind === 'visit' ? box.one('visit', input.targetId)?.order : input.targetId
      }
      const where = { ...(orderId ? { order: orderId } : {}), ...(billId ? { bill: billId } : {}) }
      const on = onOf(where), pot = potFor(box, where)
      if (!pot) {
        // Another house may share this Stripe account. Only what was opened here is ours to worry about.
        if (!input.sessionId || !(await keep.secrets.get(sessionKey(input.sessionId)))) return 'gone'
        await tellOwners(key, say(
          `A card payment (${input.paymentIntentId}, ${input.amount} ${paidIn}) came in for something that is not here any more. Look it up in Stripe and give it back.`,
          `Có khoản thanh toán thẻ (${input.paymentIntentId}, ${input.amount} ${paidIn}) cho một mục không còn ở đây. Hãy tìm trên Stripe và hoàn lại.`,
        ))
        await written()
        return 'gone'
      }
      if (paidIn !== pot.currency.toUpperCase()) {
        await tellOwners(key, say(
          `Stripe payment ${input.paymentIntentId} came in ${paidIn} (${input.amount}), which does not match the ${pot.currency} bill/order. Check it in Stripe.`,
          `Khoản thanh toán Stripe ${input.paymentIntentId} có tiền tệ ${paidIn} (${input.amount}), không khớp với ${pot.currency}. Hãy kiểm tra trên Stripe.`,
        ), on)
        await written()
        return 'currency_mismatch'
      }

      const wasOver = input.amount > pot.owes
      const recorded = pay(box, { id: payId, key, ...where, way: 'card', amount: input.amount, on: day })
      if (typeof recorded === 'string') {
        await tellOwners(key, say(
          `A card payment (${input.paymentIntentId}) came in, and there was nothing left to pay here: it was cancelled or already paid. Give it back in Stripe.`,
          `Có khoản thanh toán thẻ (${input.paymentIntentId}) nhưng ở đây không còn gì phải trả: đã huỷ hoặc đã trả đủ. Hãy hoàn lại trên Stripe.`,
        ), on)
        await written()
        return 'refused'
      }
      if (wasOver) {
        await tellOwners(key, say(
          `Card payment (${input.paymentIntentId}) was more than what was owed. It is written down as paid too much, so that you can give the rest back.`,
          `Khoản thanh toán thẻ (${input.paymentIntentId}) lớn hơn số còn nợ. Đã ghi là trả thừa để bạn hoàn lại phần dư.`,
        ), on)
      }
      if (input.fee) writeFee(input.paymentIntentId, input.fee, input.feeCurrency ?? pot.currency, day, feeWords())
      await written()
      return 'settled'
    })

    if (outcome === 'settled' && !input.fee && input.paymentIntentId.startsWith('pi_')) await keep.secrets.put(`stripe/fee/${input.paymentIntentId}`, String(clock()))
    if (input.sessionId && input.targetKind && input.targetId) await clearPending(input.targetKind, input.targetId, input.sessionId)
    return outcome
  }

  /** A bill that was paid with money that went back is open again. */
  function reopen(billId: string | undefined): void {
    const bill = billId ? box.one('bill', billId) : undefined
    if (bill && bill.state === 'paid' && tillOf(box).bill(bill).owes > 0) box.patch('bill', bill.id, { state: 'sent', paid: undefined })
  }

  /** A refund somebody gave at Stripe itself. */
  async function settleRefund(input: {
    readonly refundId: string
    readonly paymentIntentId: string
    readonly amount: number
    readonly currency: string
    readonly reason?: string
    readonly day?: string
  }): Promise<'refunded' | 'duplicate' | 'missing' | 'currency_mismatch' | 'refused'> {
    const key = `stripe-refund/${input.refundId}`, id = `str${await shortHash(key)}`

    return inTurn(async () => {
      await box.settled()
      if (box.all('payment').some((one) => one.key === key || one.id === id)) return 'duplicate'
      const orig = cameIn(input.paymentIntentId)
      if (!orig) return 'missing'
      if (input.currency.toUpperCase() !== orig.currency.toUpperCase()) return 'currency_mismatch'
      const done = pay(box, {
        id, key, ...(orig.order ? { order: orig.order } : {}), ...(orig.bill ? { bill: orig.bill } : {}),
        way: 'card', amount: input.amount, back: true, why: input.reason || say('Refunded on Stripe', 'Đã hoàn tiền trên Stripe'), on: input.day ?? dayNow(),
      })
      if (typeof done === 'string') {
        await tellOwners(key, say(
          `Stripe gave ${input.amount} ${orig.currency} back (${input.refundId}), and the book does not take it: more than came in would have gone back. Check both.`,
          `Stripe đã hoàn ${input.amount} ${orig.currency} (${input.refundId}) nhưng sổ không ghi được: số hoàn sẽ vượt số đã thu. Hãy kiểm tra cả hai.`,
        ), onOf(orig))
        await written()
        return 'refused'
      }
      reopen(orig.bill)
      await written()
      return 'refunded'
    })
  }

  /** Every refund Stripe has for a payment of ours and the book has not. One that was asked for here stands in the book already. */
  async function readRefunds(paymentIntentId: string): Promise<void> {
    const orig = cameIn(paymentIntentId), client = orig && (await clientNow())
    if (!client) return
    for (const one of await client.listRefunds(paymentIntentId)) {
      if (one.metadata.payment && box.one('payment', one.metadata.payment)) {
        await keep.beside(run => {
          const part = allocations(run, one.metadata.payment!).find(p => p.capture === paymentIntentId)
          if (part) confirmRefund(run, part, one)
        })
        continue
      }
      if (one.status === 'succeeded' || one.status === 'pending') await settleRefund({ refundId: one.id, paymentIntentId, amount: one.amount, currency: one.currency })
    }
  }

  async function refundFailed(refundId: string, paymentIntentId: string): Promise<void> {
    const orig = cameIn(paymentIntentId)
    if (!orig) return
    await inTurn(async () => {
      await tellOwners(`failed/${refundId}`, say(
        `The bank did not take a refund (${refundId}), and Stripe has the money again. Give it to the customer another way.`,
        `Ngân hàng không nhận khoản hoàn tiền (${refundId}), tiền đã về lại Stripe. Hãy hoàn cho khách bằng cách khác.`,
      ), onOf(orig))
      await written()
    })
  }

  /** The customer asked their bank for the money back. */
  async function handleDispute(input: {
    readonly disputeId: string
    readonly paymentIntentId: string
    readonly amount: number
    readonly currency: string
    readonly phase: 'created' | 'closed'
    readonly status: string
    readonly fee?: number
    readonly day?: string
  }): Promise<'noted' | 'lost' | 'won' | 'missing'> {
    const day = input.day ?? dayNow(), key = `stripe-dispute/${input.disputeId}`, id = `std${await shortHash(key)}`, currency = input.currency.toUpperCase()

    return inTurn(async () => {
      await box.settled()
      const orig = cameIn(input.paymentIntentId), on = onOf(orig)
      if (!orig) return 'missing'
      if (input.phase === 'created') {
        await tellOwners(`${key}/open`, say(
          `Card dispute opened in Stripe (${input.disputeId}) for ${input.amount} ${currency}. Respond in Stripe before the deadline.`,
          `Có tranh chấp thẻ trên Stripe (${input.disputeId}) với số tiền ${input.amount} ${currency}. Hãy phản hồi trên Stripe trước hạn.`,
        ), on)
        await written()
        return 'noted'
      }
      const lost = input.status === 'lost'
      if (lost && !box.all('payment').some((one) => one.key === key || one.id === id) && currency === orig.currency.toUpperCase()) {
        pay(box, {
          id, key, ...(orig.order ? { order: orig.order } : {}), ...(orig.bill ? { bill: orig.bill } : {}),
          way: 'card', amount: input.amount, back: true, why: say('Card dispute lost on Stripe', 'Thua tranh chấp thẻ trên Stripe'), on: day,
        })
        reopen(orig.bill)
        if (input.fee) writeFee(`dispute-${input.disputeId}`, input.fee, orig.currency, day, say('Card dispute fee (Stripe)', 'Phí tranh chấp thẻ (Stripe)'))
      }
      await tellOwners(`${key}/closed`, lost
        ? say(`Card dispute ${input.disputeId} was lost on Stripe.`, `Tranh chấp thẻ ${input.disputeId} đã thua trên Stripe.`)
        : say(`Card dispute ${input.disputeId} was closed (${input.status}) on Stripe.`, `Tranh chấp thẻ ${input.disputeId} đã đóng (${input.status}) trên Stripe.`), on)
      await written()
      return lost ? 'lost' : 'won'
    })
  }

  const text = (raw: unknown) => (typeof raw === 'string' ? raw : '')
  const idOf = (raw: unknown) => (raw && typeof raw === 'object' ? text((raw as { id?: unknown }).id) : text(raw))

  async function heard(type: string, eventId: string, data: Record<string, unknown>): Promise<void> {
    const currency = text(data.currency).toUpperCase(), paymentIntentId = idOf(data.payment_intent)

    if (type === 'checkout.session.completed' || type === 'checkout.session.async_payment_succeeded') {
      // A shop may sell with the same Stripe account elsewhere. What was not opened here says nothing of ours.
      const meta = (data.metadata && typeof data.metadata === 'object' ? data.metadata : {}) as Record<string, string>
      if (data.payment_status !== 'paid' || !meta.targetKind || !meta.targetId) return
      const sessionId = text(data.id), pi = paymentIntentId || sessionId
      const fee = pi.startsWith('pi_') ? await (await clientNow(PATIENCE))?.retrieveFeeForPaymentIntent(pi).catch(() => null) : null
      await settlePayment({
        sessionId, paymentIntentId: pi, amount: fromStripeAmount(Number(data.amount_total ?? 0), currency, minorDigits), currency,
        ...(fee ? { fee: fee.fee, feeCurrency: fee.currency } : {}),
        targetKind: meta.targetKind as PayTargetKind, targetId: meta.targetId,
        ...(meta.billId ? { billId: meta.billId } : {}), ...(meta.orderId ? { orderId: meta.orderId } : {}),
      })
    } else if (type === 'refund.failed') {
      await refundFailed(text(data.id), paymentIntentId)
    } else if (type === 'charge.refunded' || type === 'refund.created') {
      await readRefunds(paymentIntentId)
    } else if (type === 'charge.dispute.created' || type === 'charge.dispute.closed') {
      const moves = Array.isArray(data.balance_transactions) ? (data.balance_transactions as Record<string, unknown>[]) : []
      const fee = moves.reduce((sum, one) => sum + Math.max(0, Number(one.fee) || 0), 0)
      await handleDispute({
        disputeId: text(data.id) || eventId, paymentIntentId, amount: fromStripeAmount(Number(data.amount ?? 0), currency, minorDigits), currency,
        phase: type === 'charge.dispute.created' ? 'created' : 'closed', status: text(data.status),
        ...(fee > 0 ? { fee: fromStripeAmount(fee, text(moves[0]?.currency) || currency, minorDigits) } : {}),
      })
    }
  }

  const once = doOnceGate(keep, clock)
  const handlerFor = (webhookSecret: string) => createWebhookHandler<Record<string, unknown>>({
    providerId: 'stripe', now: clock, once,
    verify: (request, raw) => verifyStripeWebhook(request, raw, webhookSecret),
    onEvent: async (verified, payload) => {
      const data = (payload.data as { object?: Record<string, unknown> } | undefined)?.object
      if (data) await heard(verified.type ?? '', verified.id, data)
    },
    onError: (error) => { console.error(error) },
  })

  /** What Stripe says of one page: paid goes into the book, and one that is closed for good is forgotten. */
  async function settleSession(session: StripeCheckoutSession, kind: PayTargetKind, id: string): Promise<boolean> {
    const { targetKind, targetId, billId, orderId } = session.metadata
    if (session.paymentStatus === 'paid' && targetKind && targetId) {
      const got = await settlePayment({
        sessionId: session.id, paymentIntentId: session.paymentIntentId ?? session.id, amount: session.amountTotal, currency: session.currency,
        ...(session.fee !== undefined ? { fee: session.fee } : {}), ...(session.feeCurrency ? { feeCurrency: session.feeCurrency } : {}),
        targetKind: targetKind as PayTargetKind, targetId, ...(billId ? { billId } : {}), ...(orderId ? { orderId } : {}),
      })
      return got === 'settled' || got === 'duplicate'
    }
    if (session.status === 'expired') await clearPending(kind, id, session.id)
    return false
  }

  const askedAt = new Map<string, number>()
  let afterSession = 0

  /** The money that a customer was sent to Stripe with, when the event of it did not come. */
  async function checkPending(kind: PayTargetKind, id: string, hint?: string): Promise<boolean> {
    const pages = new Set(await pendingOf(kind, id))
    if (hint && /^cs_\w{8,200}$/.test(hint)) pages.add(hint)
    const key = pendingKey(kind, id), now = clock()
    if (!pages.size || now - (askedAt.get(key) ?? 0) < REST) return false
    const client = await clientNow(PATIENCE, undefined, askedAt.has(key))
    if (!client) return false
    if (askedAt.size > 1_000) askedAt.clear()
    askedAt.set(key, now)
    let any = false
    for (const session of await Promise.all([...pages].map((one) => client.retrieveCheckoutSession(one).catch(() => null)))) if (session && await settleSession(session, kind, id)) any = true
    return any
  }

  /** Sends a refund that somebody wrote or agreed to here, over the card payments the money came in with. Asking again sends nothing twice. */
  async function executeRefund(refund: Payment, repeat = false): Promise<Sent> {
    if (refund.dir !== 'back' || refund.way !== 'card' || refund.turns) return { ok: false, why: 'not_card_refund' }
    if (refund.key?.startsWith('stripe-')) return { ok: false, why: 'already_from_stripe' }
    mustGo(holds)
    const parts = await keep.beside(run => allocations(run, refund.id))
    if (!parts.length || parts.reduce((total, p) => total + p.amount, 0) !== refund.amount) return { ok: false, why: 'unreserved' }
    let sent = 0
    for (const part of parts) {
      if (part.state === 'confirmed') continue
      const current = () => currentRefund(box, refund, part, clock())
      if (!current()) return { ok: false, why: 'changed' }
      const client = await clientNow(undefined, current, repeat)
      if (!client) return { ok: false, why: 'off', again: true }
      let known
      try { known = await client.listRefunds(part.capture) }
      catch { return { ok: false, why: 'later', again: true } }
      const existing = known.find(one => one.metadata.payment === refund.id)
      if (existing) {
        if (await keep.beside(run => confirmRefund(run, part, existing))) continue
        return { ok: false, why: 'unknown' }
      }
      // An empty list is not proof that a lost request failed.
      if (part.state !== 'ready') return { ok: false, why: part.state }
      const paid = cameIn(part.capture)
      const spent = known.filter(one => !['failed', 'canceled'].includes(one.status)).reduce((total, one) => total + one.amount, 0)
      if (!paid || known.length >= 100 || spent + part.amount > paid.amount) return { ok: false, why: 'not_enough' }
      if (!await keep.beside(run => current() && claim(run, holds, box, part, clock()))) return { ok: false, why: 'changed' }
      try {
        const result = await client.createRefund({ paymentIntentId: part.capture, amount: part.amount, currency: part.currency, metadata: { payment: refund.id }, idempotencyKey: part.id })
        if (!await keep.beside(run => confirmRefund(run, part, result))) return { ok: false, why: 'unknown' }
        sent += part.amount
      } catch (error) {
        const status = error instanceof ConnectError ? error.status : undefined
        if (status === 429) {
          await keep.beside(run => finish(run, part.id, 'ready'))
          return { ok: false, why: 'later', again: true }
        }
        const refused = status && status >= 400 && status < 500 && ![408, 409].includes(status)
        if (refused) await keep.beside(run => finish(run, part.id, 'failed'))
        await inTurn(async () => {
          await tellOwners(part.id, say('Check the card refund in Stripe before taking any further action.', 'Kiểm tra khoản hoàn thẻ trên Stripe trước khi xử lý tiếp.'), onOf(refund))
          await written()
        })
        return { ok: false, why: refused ? 'stripe_said_no' : 'unknown' }
      }
    }
    return { ok: true, sent }
  }

  /** Two presses for the same thing, one after the other: the deposit in one window and all of it in another would each open a page to pay on. */
  const opening = new Map<string, Promise<unknown>>()
  async function alone<T>(what: string, work: () => Promise<T>): Promise<T> {
    const before = opening.get(what), mine = (async () => { await before?.catch(() => {}); return work() })(); opening.set(what, mine)
    try { return await mine } finally { if (opening.get(what) === mine) opening.delete(what) }
  }

  return {
    /** Off until Stripe restricted key + webhook secret are connected in vault. */
    async isOn(): Promise<boolean> { return (await readKeys()) !== null },

    /** Opens Stripe's own page for what is due right now, or for `all` of it. One that is open already for the same amount is shown again; others are closed first, so nobody pays twice. */
    async startCheckout(input: {
      readonly kind: PayTargetKind
      readonly id: string
      readonly origin: string
      readonly returnPath: string
      readonly cancelPath?: string
      readonly all?: boolean
    }): Promise<{ url: string; sessionId: string } | null> {
      const client = await clientNow()
      if (!client) return null
      return alone(`${input.kind}/${input.id}`, async () => {
      const before = await pendingOf(input.kind, input.id)
      const open = (await Promise.all(before.map((one) => client.retrieveCheckoutSession(one).catch(() => null)))).filter((one) => one !== null)
      for (const one of open) await settleSession(one, input.kind, input.id)
      const target = payableFor(box, input.kind, input.id, say, { today: dayNow(), all: input.all })
      if (!target) return null
      const same = open.find((one) => one.status === 'open' && one.url && one.amountTotal === target.amount && one.currency === target.currency.toUpperCase())
      if (same) return { url: same.url, sessionId: same.id }
      for (const one of open) if (one.status === 'open') {
        // A page that would not close may still be paid on. A second one beside it could take the money twice.
        if (!(await client.expireCheckoutSession(one.id).catch(() => false))) return null
        await clearPending(input.kind, input.id, one.id)
      }

      const base = input.origin.replace(/\/$/, ''), minute = Math.floor(clock() / MINUTE)
      const session = await client.createCheckoutSession({
        amount: target.amount,
        currency: target.currency,
        name: target.name,
        ...(target.email ? { customerEmail: target.email } : {}),
        successUrl: `${base}${input.returnPath}${input.returnPath.includes('?') ? '&' : '?'}paid=1&session_id={CHECKOUT_SESSION_ID}`,
        cancelUrl: `${base}${input.cancelPath ?? input.returnPath}`,
        clientReferenceId: `${target.kind}:${target.id}`,
        metadata: { targetKind: target.kind, targetId: target.id, ...(target.billId ? { billId: target.billId } : {}), ...(target.orderId ? { orderId: target.orderId } : {}) },
        expiresAt: Math.floor((minute * MINUTE + PAGE_OPEN) / 1000),
        // Two clicks at the same moment open one page. A page that was closed since does not come back.
        idempotencyKey: `co-${await shortHash([input.kind, input.id, target.amount, minute, ...before].join('/'))}`,
      })
      await rememberPending(target.kind, target.id, session.id)
      return { url: session.url, sessionId: session.id }
      })
    },

    checkPending,

    /** Its round: payments whose event never came, refunds that were not sent yet, and fees that were not known yet. */
    async look(): Promise<number> {
      mustGo(holds)
      let paused = false
      const client = await clientNow(undefined, undefined, true, () => { paused = true })
      if (!client) return 0
      const now = clock()
      let n = 0
      const open = (await keep.secrets.list('stripe/session/')).map(([key, value]) => ({ session: key.slice('stripe/session/'.length), ...(JSON.parse(value) as { kind: PayTargetKind; id: string; at: number }) }))
      const recentRefunds = keep.big
        ? keep.big.queryWhere('payment', "json_extract(value, '$.dir') = 'back' AND json_extract(value, '$.way') = 'card' AND COALESCE(json_extract(value, '$.at'), 0) > ?", now - 7 * DAY)
        : box.all('payment')
      for (const one of recentRefunds) if (one.dir === 'back' && one.way === 'card' && now - one.at < 7 * DAY && (await executeRefund(one, true)).ok) n++
      // Rotate the checks so a limited allowance cannot strand later sessions.
      // A local pause tells us nothing about whether an old payment went through.
      const due = open.filter(each => now - each.at > 2 * MINUTE)
      for (let i = 0; i < Math.min(40, due.length); i++) {
        const one = due[afterSession % due.length]!
        const session = await client.retrieveCheckoutSession(one.session).catch(() => null)
        if (paused) return n
        afterSession++
        if (session && await settleSession(session, one.kind, one.id)) n++
        else if (now - one.at > 3 * DAY) await clearPending(one.kind, one.id, one.session)
      }
      for (const [key, since] of await keep.secrets.list('stripe/fee/')) {
        const pi = key.slice('stripe/fee/'.length), found = await client.retrieveFeeForPaymentIntent(pi).catch(() => null), orig = cameIn(pi)
        if (paused) return n
        if (found && orig) { await inTurn(async () => { writeFee(pi, found.fee, found.currency, orig.on ?? dayNow(), feeWords()); await written() }); n++ }
        if (found || now - Number(since) > 3 * DAY) await keep.secrets.take(key)
      }
      return n
    },

    executeRefund,

    /** Public webhook door POST `/in/stripe`. */
    async door(request: Request): Promise<Response> {
      const keys = await readKeys()
      if (!keys) return new Response('Not connected', { status: 404, headers: { 'cache-control': 'no-store' } })
      const raw = await body(request, MOST_WEBHOOK)
      if (!raw) return new Response('Too large', { status: 413, headers: { 'cache-control': 'no-store' } })
      return handlerFor(keys.webhook).handle(request, raw)
    },

    settlePayment,
    settleRefund,
    handleDispute,
  }
}

export type StripeDoor = ReturnType<typeof openStripe>
