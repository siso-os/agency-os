// origin: siso build. End-to-end Stripe card payment tests against a pretend 127.0.0.1 Stripe server:
// connect + sealed keys, off until connected, all 4 customer surfaces, full/partial/duplicate/refund/dispute/currency/fee/poll/agent-refund-gate.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { DatabaseSync } from 'node:sqlite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { signStripePayload } from '../../connect/src/providers/stripe.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { newId, type Bill, type Deed, type Letter, type Offer, type Order, type Payment, type Transit, type Visit } from '../workspace/src/base/model.ts'
import { weigh } from '../workspace/src/hands/may.ts'
import { tillOf } from '../workspace/src/order-rules/pay.ts'
import { reader } from '../workspace/src/print/reader.ts'
import { visit as visitHtml } from '../workspace/src/outside/pages.ts'
import type { Ctx } from '../workspace/src/outside/draw.ts'
import { sample } from '../workspace/src/sample.ts'
import { openSeal } from '../workspace/src/server/seal.ts'
import { sqlKeep, TABLES } from '../workspace/src/server/sql.ts'
import { bare } from '../workspace/src/bare.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve } from '../workspace/src/server/server.ts'
import { openBook } from '../workspace/src/server/book.ts'
import { allocations, RefundConflict } from '../workspace/src/server/effect.ts'
import { raise } from '../workspace/src/server/steps.ts'
import { openStripe } from '../workspace/src/server/stripe.ts'
import { openVault } from '../workspace/src/server/vault.ts'
import { orderSheet as tradeOrderSheet, quoteSheet } from '../workspace/src/trade/sheet.ts'
import { orderOf } from '../workspace/src/trade/mine.ts'
import { inShop } from '../workspace/src/shop/lib/now.ts'
import { paysHere } from '../workspace/src/shop/placing.ts'
import { goodsIn } from '../workspace/src/shop/goods.ts'
import { secondYes, waiting } from './second-yes.ts'

function memoryKeep() {
  const db = new DatabaseSync(':memory:')
  db.exec(TABLES)
  raise((sql, ...args) => db.prepare(sql).all(...args))
  return sqlKeep({
    run(sql, ...given) {
      const stmt = db.prepare(sql)
      return /^\s*(SELECT|PRAGMA)|RETURNING\b/i.test(sql)
        ? (stmt.all(...given) as Record<string, unknown>[])
        : (stmt.run(...given), [])
    },
    whole(fn) {
      db.exec('BEGIN')
      try { fn(); db.exec('COMMIT') } catch (e) { db.exec('ROLLBACK'); throw e }
    },
    close() { db.close() },
  })
}

describe('Stripe card payments end-to-end (pretend 127.0.0.1 Stripe)', () => {
  let server: Server
  let baseUrl: string
  const validKey = `rk_test_${'pretend'.repeat(3)}`
  const webhookSecret = `whsec_${'pretend'.repeat(3)}`
  let sessionCounter = 0
  const sessions = new Map<string, Record<string, unknown>>()
  const feesByPi = new Map<string, { fee: number; currency: string }>()
  const refundsCreated: Record<string, string>[] = []
  /** What the pretend Stripe holds: every refund, whoever asked for it. Its events do not carry them, as the real ones do not. */
  const refundsThere: Record<string, unknown>[] = []
  const answers = { refunds: 200, lose: false, requests: 0, /** Stripe closes no page. */ staysOpen: false }

  beforeAll(async () => {
    server = createServer(async (req, res) => {
      const chunks: Buffer[] = []
      for await (const chunk of req) chunks.push(Buffer.from(chunk))
      const raw = Buffer.concat(chunks).toString('utf8')

      if (req.headers.authorization !== `Bearer ${validKey}`) {
        res.writeHead(401, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ error: { message: 'Invalid API key' } }))
        return
      }

      if (req.url === '/v1/balance' && req.method === 'GET') {
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ object: 'balance', livemode: false }))
        return
      }

      if (req.url === '/v1/checkout/sessions' && req.method === 'POST') {
        const params = new URLSearchParams(raw)
        sessionCounter += 1
        const id = `cs_test_${sessionCounter}`
        const metadata: Record<string, string> = {}
        for (const [k, v] of params) {
          const m = /^metadata\[(.+)\]$/.exec(k)
          if (m) metadata[m[1]!] = v
        }
        const session = {
          id,
          url: `${baseUrl}/hosted/${id}`,
          status: 'open',
          payment_status: 'unpaid',
          amount_total: Number(params.get('line_items[0][price_data][unit_amount]')),
          currency: params.get('line_items[0][price_data][currency]') ?? 'usd',
          metadata,
        }
        sessions.set(id, session)
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify(session))
        return
      }

      const shut = /^\/v1\/checkout\/sessions\/([^/?]+)\/expire$/.exec(req.url ?? '')
      if (shut && req.method === 'POST') {
        const sess = sessions.get(shut[1]!)
        if (sess?.status !== 'open' || answers.staysOpen) { res.writeHead(400); res.end('{}'); return }
        sessions.set(shut[1]!, { ...sess, status: 'expired', url: null })
        res.writeHead(200); res.end('{}')
        return
      }

      if (req.url?.startsWith('/v1/refunds?') && req.method === 'GET') {
        answers.requests++
        const pi = new URLSearchParams(req.url.split('?')[1]).get('payment_intent')
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ data: refundsThere.filter((one) => one.payment_intent === pi) }))
        return
      }

      const sessMatch = /^\/v1\/checkout\/sessions\/([^?]+)/.exec(req.url ?? '')
      if (sessMatch && req.method === 'GET') {
        const sess = sessions.get(sessMatch[1]!)
        if (!sess) { res.writeHead(404); res.end('{}'); return }
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify(sess))
        return
      }

      const piMatch = /^\/v1\/payment_intents\/([^?]+)/.exec(req.url ?? '')
      if (piMatch && req.method === 'GET') {
        const pi = piMatch[1]!
        const info = feesByPi.get(pi)
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({
          id: pi,
          latest_charge: info ? { balance_transaction: { fee: info.fee, currency: info.currency } } : null,
        }))
        return
      }

      if (req.url === '/v1/refunds' && req.method === 'POST') {
        const params = new URLSearchParams(raw)
        const entry = Object.fromEntries(params.entries())
        if (answers.refunds !== 200) { res.writeHead(answers.refunds); res.end('{}'); return }
        refundsCreated.push(entry)
        const made = { id: `re_test_${refundsCreated.length}`, amount: Number(entry.amount ?? 0), currency: entry.currency ?? 'usd', status: 'succeeded', payment_intent: entry.payment_intent, metadata: entry['metadata[payment]'] ? { payment: entry['metadata[payment]'] } : {} }
        refundsThere.push(made)
        if (answers.lose) { answers.lose = false; res.destroy(); return }
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify(made))
        return
      }

      res.writeHead(404)
      res.end('{}')
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  })

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve())))
  })

  async function setup(nowFn = () => Date.UTC(2026, 11, 25, 12, 0, 0)) {
    const keep = memoryKeep()
    const box = new Box(memorySource(), { ...sample(), payment: [] })
    box.patch('house', 'house', { currency: 'USD', lang: 'en' })
    const seal = openSeal('this-is-a-pretend-seal-key-for-tests-only-123456')
    const redirectFetch: typeof fetch = (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
      return fetch(url.replace('https://api.stripe.com', baseUrl), init)
    }
    const vault = await openVault({ keep, seal, fetch: redirectFetch })
    let chain = Promise.resolve()
    const inTurn = <T,>(run: () => Promise<T>): Promise<T> => {
      const next = chain.then(run, run)
      chain = next.then(() => undefined, () => undefined)
      return next
    }
    const restart = (holds?: () => string | null) => openStripe({
      holds,
      keep,
      box,
      vault,
      inTurn,
      body: async (req) => new Uint8Array(await req.arrayBuffer()),
      say: (en, vi) => (box.one('house', 'house')?.lang === 'vi' ? vi : en),
      fetch: redirectFetch,
      apiBase: baseUrl,
      now: nowFn,
    })
    const reserve = async (one: Payment, actor = one.by, deed?: Deed) => {
      const record = openBook(box)(actor, [{ of: 'payment', id: newId(), item: one.id, had: null, whole: one },
        ...deed ? [{ of: 'deed' as const, id: newId(), item: deed.id, had: deed, whole: { ...deed, state: 'done' as const, said: { by: actor, at: Date.now() } } }] : []])!
      await keep.beside(record)
      box.put('payment', one)
    }
    return { keep, box, vault, stripe: restart(), restart, reserve }
  }

  async function sendWebhook(stripe: ReturnType<typeof openStripe>, payload: Record<string, unknown>, nowSec: number, secret = webhookSecret) {
    const raw = JSON.stringify(payload)
    const sig = await signStripePayload(raw, secret, nowSec)
    const req = new Request('http://127.0.0.1/in/stripe', {
      method: 'POST',
      headers: { 'stripe-signature': sig, 'content-type': 'application/json' },
      body: raw,
    })
    const res = await stripe.door(req)
    return res
  }

  function makeBill(box: Box, amount = 10_000, currency = 'USD'): Bill {
    return box.put('bill', {
      id: newId(),
      way: 'in',
      number: `INV-${Math.floor(Math.random() * 9000 + 1000)}`,
      who: 'Acme Customer',
      email: 'buyer@example.test',
      lines: [{ id: newId(), words: 'Consulting', count: 1, price: amount }],
      tax: '0',
      currency,
      sent: '2026-12-25',
      due: '2026-12-31',
      state: 'sent',
      by: 'ines',
      at: Date.UTC(2026, 11, 25, 10, 0, 0),
    })
  }

  it('connects Stripe with restricted key + webhook secret, verifies against 127.0.0.1, never shows keys again, and stays off until connected', async () => {
    const { box, vault, stripe } = await setup()
    expect(await stripe.isOn()).toBe(false)

    // Off until connected: webhook returns 404 and checkout refuses
    const bill = makeBill(box, 5000)
    expect(await stripe.startCheckout({ kind: 'bill', id: bill.id, origin: 'http://127.0.0.1', returnPath: '/o/k1' })).toBeNull()
    expect((await sendWebhook(stripe, { id: 'evt_off', type: 'checkout.session.completed' }, Math.floor(Date.UTC(2026, 11, 25, 12, 0, 0) / 1000))).status).toBe(404)

    // Wrong key is rejected before saving
    const bad = await vault.put('stripe', { key: `rk_test_${'wrong'.repeat(4)}`, webhook: webhookSecret }, 'ines')
    expect('no' in bad).toBe(true)
    expect(await stripe.isOn()).toBe(false)

    // Valid restricted key + webhook secret connects cleanly and never reveals raw secret in list()
    const ok = await vault.put('stripe', { key: validKey, webhook: webhookSecret }, 'ines')
    expect('on' in ok && ok.on).toBe(true)
    expect(await stripe.isOn()).toBe(true)
    const listed = (await vault.list()).find((s) => s.id === 'stripe')!
    expect(listed.on).toBe(true)
    expect(JSON.stringify(listed)).not.toContain(validKey)
    expect(JSON.stringify(listed)).not.toContain(webhookSecret)
    expect(listed.fields.find((f) => f.id === 'key')?.end).toBe(validKey.slice(-4))
  })

  it('shows Pay by card on bill link, booking deposit, accepted quote, and web shop ONLY when Stripe is connected', async () => {
    const { box, vault, stripe } = await setup()
    const bill = makeBill(box, 8000)
    const letter: Letter = {
      id: newId(),
      key: 'letter-bill-1',
      on: { of: 'bill', id: bill.id },
      sheet: { kind: 'invoice', lang: 'en', size: 'A4', title: `Invoice ${bill.number}`, ink: '#111111', blocks: [] },
      hash: 'abc',
      who: bill.who,
      by: 'ines',
      at: Date.now(),
    }
    const baseCtx = (cardOn: boolean): Ctx => ({
      box,
      now: Date.UTC(2026, 11, 25, 12, 0, 0),
      zone: 'UTC',
      key: letter.key,
      href: (to) => `/o/${to}`,
      pic: () => undefined,
      file: () => undefined,
      known: () => true,
      slow: () => false,
      cardOn,
    })

    // 1. Bill link
    expect(reader(baseCtx(false), letter)).not.toContain('Pay by card')
    expect(reader(baseCtx(true), letter)).toContain('Pay by card')
    expect(reader(baseCtx(true), letter)).toContain(`/o/${letter.key}/pay`)

    // 2. Booking with deposit
    const order = box.put('order', {
      id: newId(), number: 'ORD-D1', who: 'Guest', from: 'web', currency: 'USD',
      lines: [{ id: newId(), words: 'Session', count: 1, price: 10000, tax: '0' }],
      state: 'draft', steps: [], by: 'ines', at: Date.now(),
    } satisfies Order)
    const offer = box.put('offer', {
      id: newId(), name: 'Consultation', on: true, minutes: 60, price: 10000, deposit: 3000, who: ['ines'], books: [], seats: 1, soon: 0, ahead: 14, gap: 0, until: 0, order: 0, by: 'ines', at: Date.now(),
    } satisfies Offer)
    const day = box.put('day', {
      id: newId(), title: 'Consultation', start: Date.UTC(2026, 11, 27, 10, 0, 0), end: Date.UTC(2026, 11, 27, 11, 0, 0), people: ['ines'], tone: 'info', by: 'ines',
    })
    const booking: Visit = box.put('visit', {
      id: newId(), key: 'visit-k1', offer: offer.id, order: order.id, day: day.id, thread: 'th1', name: 'Guest',
      start: Date.UTC(2026, 11, 27, 10, 0, 0), end: Date.UTC(2026, 11, 27, 11, 0, 0), zone: 'UTC', state: 'yes', at: Date.now(),
    } satisfies Visit)
    expect(visitHtml(baseCtx(false), booking)).not.toContain('Pay by card')
    expect(visitHtml(baseCtx(true), booking)).toContain('Pay by card')
    expect(visitHtml(baseCtx(true), booking)).toContain(`/o/${booking.key}/pay`)
    // Called off, it asks for nothing: a page that was open still has the button.
    await vault.put('stripe', { key: validKey, webhook: webhookSecret }, 'ines')
    const pays = () => stripe.startCheckout({ kind: 'visit', id: booking.id, origin: 'http://127.0.0.1', returnPath: '/t' })
    expect(await pays()).toBeTruthy()
    box.patch('order', order.id, { state: 'cancelled' }); expect(await pays()).toBeFalsy()
    box.patch('order', order.id, { state: 'draft' })

    // 3. Quote said yes to
    const house = box.one('house', 'house')!
    const quote = { id: order.id, number: 'Q-1', n: 1, day: '2026-12-25', state: 'yes' as const, currency: 'USD', lines: [], off: 0, tax: 0, all: 10000, deposit: 0, due: { now: 10000, all: 10000, is: 'all' as const } }
    expect(quoteSheet({ house, href: (to) => `/t/${to}`, cardOn: false }, quote).html).not.toContain('Pay by card')
    expect(quoteSheet({ house, href: (to) => `/t/${to}`, cardOn: true }, quote).html).toContain('Pay by card')

    // 4. Web shop checkout payment options
    const shopCtx = (cardOn: boolean) => ({
      house, set: {}, goods: goodsIn(box), lang: 'en' as const, langs: ['en' as const], base: '/s', path: 'checkout',
      pic: () => undefined, cart: [], later: [], seen: [], area: 0, now: Date.now(), zone: 'UTC', once: 'once1234567890123456', cardOn,
    })
    expect(inShop(shopCtx(false), paysHere)).not.toContain('card')
    expect(inShop(shopCtx(true), paysHere)).toContain('card')
  })

  it('asks a card for what is due now: the deposit, then the part whose day has come, and all of it only when they choose that', async () => {
    const nowMs = Date.UTC(2026, 11, 25, 12, 0, 0)
    const { box, vault, stripe } = await setup(() => nowMs)
    await vault.put('stripe', { key: validKey, webhook: webhookSecret }, 'ines')
    const make = (part: Partial<Order>) => box.put('order', { id: newId(), number: 'ORD-9', who: 'Acme', from: 'us', currency: 'USD', lines: [{ id: newId(), words: 'Website', count: 1, price: 100_000, tax: '0' }], state: 'confirmed', steps: [], by: 'ines', at: nowMs, ...part } as Order)
    const asked = async (id: string, all?: boolean) => { const started = await stripe.startCheckout({ kind: 'order', id, origin: 'http://127.0.0.1', returnPath: '/t', ...(all ? { all } : {}) }); return started && sessions.get(started.sessionId)!.amount_total }
    const paid = (order: string, amount: number) => box.put('payment', { id: newId(), dir: 'in', way: 'transfer', for: 'part', amount, currency: 'USD', order, by: 'ines', at: nowMs } as Payment)

    // A deposit of 30%: that, and not the whole order. All of it when they press the other button.
    const start = make({ deposit: 30_000 })
    expect(await asked(start.id)).toBe(30_000)
    expect(await asked(start.id, true)).toBe(100_000)
    paid(start.id, 10_000)
    expect(await asked(start.id)).toBe(20_000)
    paid(start.id, 20_000)
    expect(await asked(start.id)).toBe(70_000)

    // In three parts: the one whose day has come, then the next one, and two that are late together.
    const parts = [{ on: '2026-12-01', cents: 40_000 }, { on: '2027-01-01', cents: 30_000 }, { on: '2027-02-01', cents: 30_000 }]
    const slow = make({ parts })
    expect(await asked(slow.id)).toBe(40_000)
    paid(slow.id, 40_000)
    expect(await asked(slow.id)).toBe(30_000)
    expect(await asked(make({ parts: [{ on: '2026-11-01', cents: 40_000 }, { on: '2026-12-01', cents: 30_000 }, { on: '2027-02-01', cents: 30_000 }] }).id)).toBe(70_000)

    // The deposit in one window and all of it in another, at the same moment: one page to pay on, never two.
    const both = make({ deposit: 30_000 }), pages = () => [...sessions.values()].filter((one) => one.status === 'open' && (one.metadata as { targetId?: string }).targetId === both.id)
    await Promise.all([asked(both.id), asked(both.id, true)]); expect(pages()).toHaveLength(1)
    // A page that will not close may still be paid on, so no second one is opened beside it.
    answers.staysOpen = true; const now = pages()[0]!.amount_total as number; expect(await asked(both.id, now === 30_000)).toBeNull(); expect(pages()).toHaveLength(1); answers.staysOpen = false
    expect(await asked(both.id, now === 30_000)).toBe(130_000 - now); expect(pages()).toHaveLength(1)

    // What has set out to us is not asked for a second time, and a cancelled order asks for nothing.
    const sent = make({})
    box.put('transit', { id: newId(), how: 'transfer', order: sent.id, cents: 60_000, currency: 'USD', on: '2026-12-24', by: 'ines', at: nowMs } as Transit)
    expect(await asked(sent.id)).toBe(40_000)
    expect(await asked(make({ state: 'cancelled' }).id)).toBeNull()

    // The button says the sum that Stripe asks for.
    const customer = box.all('row').find((one) => !one.bin)!
    const theirs = make({ row: customer.id, deposit: 30_000 }), sheet = (id: string) => tradeOrderSheet({ house: box.one('house', 'house')!, href: (to) => `/t/${to}`, cardOn: true }, orderOf(box, customer.id, id, '2026-12-25')!, []).html
    expect(sheet(theirs.id)).toMatch(/Pay the deposit by card \([^)]*300/)
    expect(sheet(theirs.id)).toMatch(/name="all" value="1">Pay all of it by card \([^)]*1,000/)
    expect(sheet(make({ row: customer.id }).id)).not.toContain('name="all"')
  })

  it('settles full payment + writes Stripe fee as a cost bill, and handles partial payment -> full payment', async () => {
    const nowMs = Date.UTC(2026, 11, 25, 12, 0, 0)
    const nowSec = Math.floor(nowMs / 1000)
    const { box, vault, stripe } = await setup(() => nowMs)
    await vault.put('stripe', { key: validKey, webhook: webhookSecret }, 'ines')

    const bill = makeBill(box, 10_000, 'USD')
    feesByPi.set('pi_part_1', { fee: 145, currency: 'usd' })
    feesByPi.set('pi_part_2', { fee: 205, currency: 'usd' })

    // Partial payment: 4000 of 10000 -> bill stays 'sent' with owes 6000
    const r1 = await sendWebhook(stripe, {
      id: 'evt_part_1',
      type: 'checkout.session.completed',
      data: { object: { id: 'cs_part_1', payment_status: 'paid', payment_intent: 'pi_part_1', amount_total: 4000, currency: 'usd', metadata: { targetKind: 'bill', targetId: bill.id, billId: bill.id } } },
    }, nowSec)
    expect(r1.status).toBe(200)
    expect(box.one('bill', bill.id)?.state).toBe('sent')
    expect(tillOf(box).bill(box.one('bill', bill.id)!).paid).toBe(4000)
    expect(tillOf(box).bill(box.one('bill', bill.id)!).owes).toBe(6000)

    // Remaining payment: 6000 -> bill becomes 'paid', both Stripe fees written as outgoing cost bills
    const r2 = await sendWebhook(stripe, {
      id: 'evt_part_2',
      type: 'checkout.session.completed',
      data: { object: { id: 'cs_part_2', payment_status: 'paid', payment_intent: 'pi_part_2', amount_total: 6000, currency: 'usd', metadata: { targetKind: 'bill', targetId: bill.id, billId: bill.id } } },
    }, nowSec)
    expect(r2.status).toBe(200)
    expect(box.one('bill', bill.id)?.state).toBe('paid')
    expect(tillOf(box).bill(box.one('bill', bill.id)!).owes).toBe(0)

    const feeBills = box.all('bill').filter((b) => b.way === 'out' && b.key?.startsWith('stripe-fee/'))
    expect(feeBills).toHaveLength(2)
    expect(feeBills.reduce((sum, b) => sum + b.lines[0]!.price, 0)).toBe(350)
  })

  it('prevents double settlement (duplicate webhook & event before return) and flags separate second payment as overpayment', async () => {
    const nowMs = Date.UTC(2026, 11, 25, 12, 0, 0)
    const nowSec = Math.floor(nowMs / 1000)
    const { box, vault, stripe } = await setup(() => nowMs)
    await vault.put('stripe', { key: validKey, webhook: webhookSecret }, 'ines')

    const bill = makeBill(box, 5000, 'USD')
    const started = await stripe.startCheckout({ kind: 'bill', id: bill.id, origin: 'http://127.0.0.1', returnPath: '/o/b1' })
    expect(started?.url).toContain('/hosted/')

    // Webhook arrives BEFORE customer returns to page
    const evt = {
      id: 'evt_dup_1',
      type: 'checkout.session.completed',
      data: { object: { id: started!.sessionId, payment_status: 'paid', payment_intent: 'pi_dup_1', amount_total: 5000, currency: 'usd', metadata: { targetKind: 'bill', targetId: bill.id, billId: bill.id } } },
    }
    expect((await sendWebhook(stripe, evt, nowSec)).status).toBe(200)
    // Duplicate webhook delivery -> no second payment
    expect((await sendWebhook(stripe, evt, nowSec)).status).toBe(200)
    // Customer lands back -> checkPending finds it already settled, still 1 payment
    sessions.set(started!.sessionId, { ...sessions.get(started!.sessionId)!, status: 'complete', payment_status: 'paid', payment_intent: { id: 'pi_dup_1' } })
    await stripe.checkPending('bill', bill.id, started!.sessionId)
    expect(box.all('payment').filter((p) => p.bill === bill.id)).toHaveLength(1)

    // Separate second charge after already paid -> recorded with over:true + owner alerted
    const noticesBefore = box.all('notice').length
    await sendWebhook(stripe, {
      id: 'evt_dup_2',
      type: 'checkout.session.completed',
      data: { object: { id: 'cs_extra_2', payment_status: 'paid', payment_intent: 'pi_dup_2', amount_total: 5000, currency: 'usd', metadata: { targetKind: 'bill', targetId: bill.id, billId: bill.id } } },
    }, nowSec)
    const pot = tillOf(box).bill(box.one('bill', bill.id)!)
    expect(pot.spare).toBe(5000)
    expect(box.all('notice').length).toBeGreaterThan(noticesBefore)
  })

  it('handles refund on Stripe, dispute created & lost with fee, currency mismatch, and missing webhook (poll on next look)', async () => {
    const nowMs = Date.UTC(2026, 11, 25, 12, 0, 0)
    const nowSec = Math.floor(nowMs / 1000)
    const { box, vault, stripe } = await setup(() => nowMs)
    await vault.put('stripe', { key: validKey, webhook: webhookSecret }, 'ines')

    // 1. Event NEVER comes -> next look asks Stripe and settles payment + fee
    const pollBill = makeBill(box, 7500, 'USD')
    const started = await stripe.startCheckout({ kind: 'bill', id: pollBill.id, origin: 'http://127.0.0.1', returnPath: '/o/poll' })
    sessions.set(started!.sessionId, {
      ...sessions.get(started!.sessionId)!,
      status: 'complete',
      payment_status: 'paid',
      payment_intent: { id: 'pi_poll_1', latest_charge: { balance_transaction: { fee: 248, currency: 'usd' } } },
    })
    expect(box.one('bill', pollBill.id)?.state).toBe('sent')
    expect(await stripe.checkPending('bill', pollBill.id)).toBe(true)
    expect(box.one('bill', pollBill.id)?.state).toBe('paid')
    expect(box.all('bill').some((b) => b.key === 'stripe-fee/pi_poll_1' && b.lines[0]?.price === 248)).toBe(true)

    // 2. Refunded on Stripe -> records dir:'back' payment and reopens bill to 'sent'
    refundsThere.push({ id: 're_stripe_1', amount: 7500, currency: 'usd', status: 'succeeded', payment_intent: 'pi_poll_1' })
    await sendWebhook(stripe, { id: 'evt_ref_1', type: 'charge.refunded', data: { object: { id: 'ch_poll_1', payment_intent: 'pi_poll_1', currency: 'usd', amount_refunded: 7500 } } }, nowSec)
    expect(box.one('bill', pollBill.id)?.state).toBe('sent')
    expect(box.all('payment').some((p) => p.dir === 'back' && p.key === 'stripe-refund/re_stripe_1' && p.amount === 7500)).toBe(true)

    // 3. Disputed (created -> owner notice, closed lost -> dir:'back' + dispute fee cost bill)
    const dispBill = makeBill(box, 9000, 'USD')
    await sendWebhook(stripe, {
      id: 'evt_disp_pay',
      type: 'checkout.session.completed',
      data: { object: { id: 'cs_disp', payment_status: 'paid', payment_intent: 'pi_disp_1', amount_total: 9000, currency: 'usd', metadata: { targetKind: 'bill', targetId: dispBill.id, billId: dispBill.id } } },
    }, nowSec)
    const beforeDisputeNotices = box.all('notice').length
    await sendWebhook(stripe, {
      id: 'evt_disp_open',
      type: 'charge.dispute.created',
      data: { object: { id: 'dp_1', payment_intent: 'pi_disp_1', amount: 9000, currency: 'usd', status: 'needs_response' } },
    }, nowSec)
    expect(box.all('notice').length).toBeGreaterThan(beforeDisputeNotices)

    await sendWebhook(stripe, {
      id: 'evt_disp_lost',
      type: 'charge.dispute.closed',
      data: { object: { id: 'dp_1', payment_intent: 'pi_disp_1', amount: 9000, currency: 'usd', status: 'lost', balance_transactions: [{ fee: 1500 }] } },
    }, nowSec)
    expect(box.all('payment').some((p) => p.dir === 'back' && p.key === 'stripe-dispute/dp_1')).toBe(true)
    expect(box.all('bill').some((b) => b.key === 'stripe-fee/dispute-dp_1' && b.lines[0]?.price === 1500)).toBe(true)

    // 4. Another currency -> refused, pot untouched, owner alerted
    const eurBill = makeBill(box, 4000, 'USD')
    const noticesBeforeFx = box.all('notice').length
    await sendWebhook(stripe, {
      id: 'evt_fx_1',
      type: 'checkout.session.completed',
      data: { object: { id: 'cs_fx', payment_status: 'paid', payment_intent: 'pi_fx_1', amount_total: 4000, currency: 'eur', metadata: { targetKind: 'bill', targetId: eurBill.id, billId: eurBill.id } } },
    }, nowSec)
    expect(box.one('bill', eurBill.id)?.state).toBe('sent')
    expect(box.all('payment').filter((p) => p.bill === eurBill.id)).toHaveLength(0)
    expect(box.all('notice').length).toBeGreaterThan(noticesBeforeFx)
  })

  it('forces human approval when an agent prepares a refund, and executes on Stripe only after approval', async () => {
    const nowMs = Date.UTC(2026, 11, 25, 12, 0, 0)
    const nowSec = Math.floor(nowMs / 1000)
    const { box, vault, stripe, reserve } = await setup(() => nowMs)
    await vault.put('stripe', { key: validKey, webhook: webhookSecret }, 'ines')

    const bill = makeBill(box, 6000, 'USD')
    await sendWebhook(stripe, {
      id: 'evt_ag_pay',
      type: 'checkout.session.completed',
      data: { object: { id: 'cs_ag', payment_status: 'paid', payment_intent: 'pi_ag_1', amount_total: 6000, currency: 'usd', metadata: { targetKind: 'bill', targetId: bill.id, billId: bill.id } } },
    }, nowSec)

    // Even an agent granted money: 'alone' MUST ask a person before a refund goes through
    const agent = { ...box.one('person', 'scout')!, may: { ...box.one('person', 'scout')?.may, money: 'alone' as const } }
    const refundPayment: Payment = {
      id: newId(), dir: 'back', way: 'card', for: 'part', amount: 2000, currency: 'USD', bill: bill.id, why: 'Partial refund', by: agent.id, at: nowMs,
    }
    const verdict = weigh(agent, [{ id: newId(), of: 'payment', item: refundPayment.id, was: null, now: refundPayment, by: agent.id, at: nowMs }])
    expect(verdict.leash).toBe('asks')

    // Only after a person approves and commits it does Stripe refund execute
    refundsCreated.length = 0
    expect(await stripe.executeRefund(refundPayment)).toMatchObject({ ok: false, why: 'unreserved' })
    box.put('person', agent)
    const deed: Deed = { id: newId(), by: agent.id, tool: 'refund', state: 'asks', at: Date.now(), told: 'Return one payment',
      changes: [{ id: newId(), of: 'payment', item: refundPayment.id, was: null, now: refundPayment, by: agent.id, at: nowMs }] }
    await expect(reserve(refundPayment, 'ines')).rejects.toBeInstanceOf(RefundConflict)
    await expect(reserve({ ...refundPayment, amount: refundPayment.amount + 1 }, 'ines', deed)).rejects.toThrow('Refund changed')
    await expect(reserve(refundPayment, 'ines', { ...deed, at: 1 })).rejects.toThrow('Refund changed')
    await reserve(refundPayment, 'ines', deed)
    await expect(reserve(refundPayment, 'ines', deed)).rejects.toThrow()
    const owner = box.one('person', 'ines')!
    box.patch('person', owner.id, { access: 'guest' })
    expect(await stripe.executeRefund(refundPayment)).toMatchObject({ ok: false, why: 'changed' })
    box.put('person', owner)
    const exec = await stripe.executeRefund(refundPayment)
    expect(exec.ok).toBe(true)
    expect(refundsCreated).toHaveLength(1)
    expect(refundsCreated[0]?.payment_intent).toBe('pi_ag_1')
    expect(refundsCreated[0]?.amount).toBe('2000')
  })

  const paid = (id: string, pi: string, bill: Bill, amount: number) => ({
    id, type: 'checkout.session.completed',
    data: { object: { id: `cs_${pi}`, payment_status: 'paid', payment_intent: pi, amount_total: amount, currency: bill.currency.toLowerCase(), metadata: { targetKind: 'bill', targetId: bill.id, billId: bill.id } } },
  })
  const back = (bill: Bill, amount: number, at: number): Payment => ({ id: newId(), dir: 'back', way: 'card', for: 'part', amount, currency: bill.currency, bill: bill.id, why: 'Came back broken', by: 'ines', at })
  const setUpAt = async (from: number) => {
    const time = { now: from }
    const all = await setup(() => time.now)
    await all.vault.put('stripe', { key: validKey, webhook: webhookSecret }, 'ines')
    refundsCreated.length = 0
    refundsThere.length = 0
    answers.refunds = 200
    return { ...all, time, sec: () => Math.floor(time.now / 1000) }
  }
  const NOON = Date.UTC(2026, 11, 25, 12, 0, 0), MINUTES = 60_000

  it('writes a refund down once: the one given here is not written again when Stripe tells of it, and two given there are both', async () => {
    const { box, stripe, sec, reserve } = await setUpAt(NOON), bill = makeBill(box, 9000)
    await sendWebhook(stripe, paid('evt_r0', 'pi_r', bill, 9000), sec())

    const ours = back(bill, 2000, NOON)
    await reserve(ours)
    expect(await stripe.executeRefund(ours)).toEqual({ ok: true, sent: 2000 })
    await sendWebhook(stripe, { id: 'evt_r1', type: 'charge.refunded', data: { object: { payment_intent: 'pi_r', currency: 'usd', amount_refunded: 2000 } } }, sec())
    const given = () => box.all('payment').filter((one) => one.dir === 'back' && one.bill === bill.id).map((one) => one.amount)
    expect(given()).toEqual([2000])

    refundsThere.push({ id: 're_a', amount: 1000, currency: 'usd', status: 'succeeded', payment_intent: 'pi_r' })
    await sendWebhook(stripe, { id: 'evt_r2', type: 'charge.refunded', data: { object: { payment_intent: 'pi_r', currency: 'usd', amount_refunded: 3000 } } }, sec())
    refundsThere.push({ id: 're_b', amount: 500, currency: 'usd', status: 'succeeded', payment_intent: 'pi_r' })
    await sendWebhook(stripe, { id: 'evt_r3', type: 'charge.refunded', data: { object: { payment_intent: 'pi_r', currency: 'usd', amount_refunded: 3500 } } }, sec())
    expect(given()).toEqual([2000, 1000, 500])

    // Asked once more, by the round or by a restart: nothing goes out twice.
    await stripe.look()
    expect(refundsCreated).toHaveLength(1)
  })

  it('sends a refund over both card payments of a bill, later when Stripe is down, and refuses an excess before it can be written', async () => {
    const { box, stripe, time, sec, reserve } = await setUpAt(NOON), bill = makeBill(box, 9000)
    await sendWebhook(stripe, paid('evt_s1', 'pi_s1', bill, 4000), sec())
    await sendWebhook(stripe, paid('evt_s2', 'pi_s2', bill, 5000), sec())

    const most = back(bill, 6000, NOON)
    await reserve(most)
    answers.refunds = 429
    expect(await stripe.executeRefund(most)).toMatchObject({ ok: false, again: true })
    const told = box.all('notice').length
    answers.refunds = 200
    time.now += 5 * MINUTES
    await stripe.look()
    expect(refundsCreated.map((one) => [one.payment_intent, one.amount])).toEqual([['pi_s1', '4000'], ['pi_s2', '2000']])
    expect(box.all('notice').length).toBe(told)

    // 3000 is left on the card. More than that is not sent in part and not in silence.
    const over = back(bill, 3500, time.now)
    await expect(reserve(over)).rejects.toBeInstanceOf(RefundConflict)
    expect(box.one('payment', over.id)).toBeUndefined()
    await stripe.look()
    expect(refundsCreated).toHaveLength(2)
    expect(box.all('notice').length).toBe(told)
  })

  it('holds both paths, atomically races two reservations, and reconciles one lost response after restart', async () => {
    const { box, restart, keep, reserve, sec } = await setUpAt(NOON), bill = makeBill(box, 1000)
    await sendWebhook(restart(), paid('evt_cap', 'pi_cap', bill, 1000), sec())
    const refunds = [back(bill, 700, NOON), back(bill, 700, NOON)]
    const results = await Promise.allSettled(refunds.map(one => reserve(one)))
    expect(results.map(r => r.status).sort()).toEqual(['fulfilled', 'rejected'])
    const refund = refunds[results.findIndex(r => r.status === 'fulfilled')]!
    let paused = true
    const stripe = restart(() => paused ? 'OUTBOUND_PAUSED' : null)
    const before = answers.requests
    await expect(stripe.executeRefund(refund)).rejects.toThrow('OUTBOUND_PAUSED')
    await expect(stripe.look()).rejects.toThrow('OUTBOUND_PAUSED')
    expect(answers.requests).toBe(before)
    expect(refundsCreated).toHaveLength(0)
    paused = false
    expect(await stripe.executeRefund({ ...refund, amount: 701 })).toMatchObject({ ok: false })
    box.patch('bill', bill.id, { number: 'revised' })
    expect(await stripe.executeRefund(refund)).toMatchObject({ ok: false, why: 'changed' })
    box.put('bill', { ...bill, ...box.one('bill', bill.id)!, number: bill.number })
    expect(answers.requests).toBe(before)
    answers.lose = true
    expect(await stripe.executeRefund(refund)).toEqual({ ok: false, why: 'unknown' })
    const parts = () => keep.beside(run => allocations(run, refund.id))
    expect(await parts()).toMatchObject([{ amount: 700, state: 'unknown' }])
    const next = restart(), seen = refundsThere.splice(0)
    await next.look()
    expect(refundsCreated).toHaveLength(1)
    refundsThere.push(...seen)
    const event = { id: 'evt_ack', type: 'charge.refunded', data: { object: { payment_intent: 'pi_cap' } } }
    for (const id of ['evt_ack', 'evt_ack', 'evt_again']) expect((await sendWebhook(next, { ...event, id }, sec())).status).toBe(200)
    await next.look()
    expect(await parts()).toMatchObject([{ amount: 700, state: 'confirmed' }])
    expect(await keep.beside(run => [...run('SELECT debit,credit FROM refund_posting')])).toEqual([{ debit: 700, credit: 700 }])
    expect(refundsCreated).toHaveLength(1)
    expect(box.all('payment').filter(p => p.dir === 'back' && p.bill === bill.id)).toEqual([refund])
  })

  it('persists the winning claim and reconciles on the scheduled server path after reopening the database', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'refund-restart-')), now = Date.now()
    const bill: Bill = { ...makeBill(new Box(memorySource(), bare()), 1000), state: 'paid', paid: '2026-12-25' }
    const capture: Payment = { ...back(bill, 1000, now), dir: 'in', key: 'stripe/pi_reopen', for: 'rest' }
    let paused = true
    const start = async () => {
      const keep = sqliteKeep(folder)
      const os = await serve({ keep, first: () => { const start = bare({ currency: 'USD' }, { id: 'ines', name: 'Operator' }); return { ...start, person: [...start.person!, { id: 'olga', name: 'Olga', role: '', team: '', email: '', access: 'owner' }], bill: [bill], payment: [capture] } },
        who: () => 'ines', paused: () => paused ? 'OUTBOUND_PAUSED' : null,
        env: name => name === 'STRIPE_KEY' ? validKey : name === 'STRIPE_WEBHOOK' ? webhookSecret : undefined,
        fetch: (input, init) => fetch(baseUrl + new URL(String(input)).pathname + new URL(String(input)).search, init),
      })
      const run = () => os.fetch(new Request('http://shop.test/api/jobs/cards', { method: 'POST', headers: { origin: 'http://shop.test' } }))
      return { os, run, keep }
    }
    refundsThere.length = 0
    refundsCreated.length = 0
    const before = answers.requests
    let live = await start()
    try {
      // Each waits for a second person first. The balance is claimed when she says yes, and there is only enough for one.
      for (let n = 0; n < 2; n++) {
        const refund = back(bill, 700, now)
        await live.os.write('ines', [{ id: newId(), of: 'payment', item: refund.id, was: null, now: refund, by: 'ines', at: now }])
      }
      const held = waiting(live.os)
      expect(held).toHaveLength(2)
      const results = await Promise.allSettled(held.map(deed => secondYes(live.os, 'olga', deed)))
      expect(results.map(one => one.status).sort()).toEqual(['fulfilled', 'rejected'])
      await live.run()
      expect(answers.requests).toBe(before)
      expect(refundsCreated).toEqual([])
      paused = false
      answers.lose = true
      await live.run()
      const rows = () => live.keep.beside(run => [...run("SELECT state,amount FROM effect WHERE capture='pi_reopen'")])
      expect(await rows()).toEqual([{ state: 'unknown', amount: 700 }])
      await live.os.close()
      live = await start()
      await live.run()
      await live.run()
      expect(refundsCreated).toHaveLength(1)
      expect(await rows()).toEqual([{ state: 'confirmed', amount: 700 }])
      expect(live.os.box.all('payment').filter(one => one.dir === 'back')).toHaveLength(1)
      expect(await live.keep.beside(run => [...run('SELECT debit, credit FROM refund_posting')])).toEqual([{ debit: 700, credit: 700 }])
    } finally { answers.lose = false; await live.os.close(); rmSync(folder, { recursive: true, force: true }) }
  })

  it('keeps an old paid checkout until the shared retry allowance can check it', async () => {
    const { retryAt } = await import('../workspace/src/server/foundation.ts')
    const { box, stripe, time, keep } = await setUpAt(NOON), bill = makeBill(box, 4200)
    try {
      const page = await stripe.startCheckout({ kind: 'bill', id: bill.id, origin: 'http://127.0.0.1', returnPath: '/o/x' })
      sessions.set(page!.sessionId, { ...sessions.get(page!.sessionId)!, status: 'complete', payment_status: 'paid', payment_intent: { id: 'pi_deferred' } })
      time.now += 4 * 24 * 60 * MINUTES
      for (let n = 0; n < 20; n++) await retryAt(keep, 'email', true, time.now)
      await stripe.look()
      expect(box.one('bill', bill.id)?.state).toBe('sent')
      expect(await keep.secrets.get('stripe/session/' + page!.sessionId)).toBeTruthy()
      time.now += MINUTES
      await stripe.look()
      expect(box.one('bill', bill.id)?.state).toBe('paid')
    } finally { await keep.close() }
  })

  it('finds a payment nobody told it of, in its own round', async () => {
    const { box, stripe, time } = await setUpAt(NOON), bill = makeBill(box, 4200)
    const page = await stripe.startCheckout({ kind: 'bill', id: bill.id, origin: 'http://127.0.0.1', returnPath: '/o/x' })
    sessions.set(page!.sessionId, { ...sessions.get(page!.sessionId)!, status: 'complete', payment_status: 'paid', payment_intent: { id: 'pi_quiet' } })
    feesByPi.set('pi_quiet', { fee: 152, currency: 'usd' })
    time.now += 5 * MINUTES
    await stripe.look()
    expect(box.one('bill', bill.id)?.state).toBe('paid')
    expect(box.all('bill').find((one) => one.key === 'stripe-fee/pi_quiet')?.lines[0]?.price).toBe(152)
  })

  it('keeps one page open for one bill: the same again, and the old one shut when the amount changed', async () => {
    const { box, stripe, time, sec } = await setUpAt(NOON), bill = makeBill(box, 8000)
    const open = () => stripe.startCheckout({ kind: 'bill', id: bill.id, origin: 'http://127.0.0.1', returnPath: '/o/y' })
    const first = await open()
    time.now += 2 * MINUTES
    expect((await open())?.sessionId).toBe(first?.sessionId)
    await sendWebhook(stripe, paid('evt_p1', 'pi_p1', bill, 3000), sec())
    const second = await open()
    expect(second?.sessionId).not.toBe(first?.sessionId)
    expect(sessions.get(first!.sessionId)?.status).toBe('expired')
    expect(sessions.get(second!.sessionId)?.amount_total).toBe(5000)
  })

  it('tells the owner once of money for something that was called off, and takes no page of another shop', async () => {
    const { box, stripe, time, sec } = await setUpAt(NOON), bill = makeBill(box, 3000)
    const page = await stripe.startCheckout({ kind: 'bill', id: bill.id, origin: 'http://127.0.0.1', returnPath: '/o/z' })
    box.patch('bill', bill.id, { state: 'draft' })
    const before = box.all('notice').length
    sessions.set(page!.sessionId, { ...sessions.get(page!.sessionId)!, status: 'complete', payment_status: 'paid', payment_intent: { id: 'pi_off' } })
    for (let i = 0; i < 3; i++) { await stripe.checkPending('bill', bill.id, page!.sessionId); time.now += 5 * MINUTES }
    expect(box.all('payment').filter((one) => one.bill === bill.id)).toHaveLength(0)
    expect(box.all('notice').length).toBe(before + 1)

    const other = makeBill(box, 3000)
    sessions.set('cs_other_shop_1', { id: 'cs_other_shop_1', status: 'complete', payment_status: 'paid', payment_intent: { id: 'pi_other' }, amount_total: 3000, currency: 'usd', metadata: {} })
    expect(await stripe.checkPending('bill', other.id, 'cs_other_shop_1')).toBe(false)
    expect((await sendWebhook(stripe, { id: 'evt_other', type: 'checkout.session.completed', data: { object: sessions.get('cs_other_shop_1') } }, sec())).status).toBe(200)
    expect(box.one('bill', other.id)?.state).toBe('sent')
  })

  it('asks Stripe to send the event again when the book did not take it', async () => {
    const { box, stripe, sec } = await setUpAt(NOON), bill = makeBill(box, 1000), real = box.settled.bind(box)
    let refuse = true
    box.settled = async () => { const got = await real(); return refuse && box.all('payment').some((one) => one.key === 'stripe/pi_full') ? { state: 'refused' as const, why: 'full' } : got }
    expect((await sendWebhook(stripe, paid('evt_full', 'pi_full', bill, 1000), sec())).status).toBe(500)
    refuse = false
    expect((await sendWebhook(stripe, paid('evt_full', 'pi_full', bill, 1000), sec())).status).toBe(200)
    expect(box.all('payment').filter((one) => one.key === 'stripe/pi_full')).toHaveLength(1)
  })
})
