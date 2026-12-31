// origin: siso build. Provider tests against pretend 127.0.0.1 HTTP servers + isolation check (no bos/ or node:* imports in connect/src).
import { readdirSync, readFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  createGoogleCalendarClient,
  createStripeClient,
  fromStripeAmount,
  parseCloudflareEmail,
  parseResendInbound,
  signCloudflareEmail,
  signResendInbound,
  toStripeAmount,
  verifyCloudflareEmail,
  verifyResendInbound,
} from '../src/index.ts'
import { parseRawEmail } from '../workers/cloudflare-email-worker.ts'

describe('package isolation (Node + Cloudflare Workers, zero bos imports)', () => {
  it('connect/src and connect/workers have zero imports from bos/ and zero node:* built-ins', () => {
    for (const dir of ['../src', '../workers']) {
      const root = join(import.meta.dirname, dir)
      const files = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts'))
      expect(files.length).toBeGreaterThanOrEqual(2)
      for (const rel of files) {
        const text = readFileSync(join(root, rel), 'utf8')
        expect(text, `${rel} must not import from bos/`).not.toMatch(/from\s+['"][^'"]*bos\//)
        expect(text, `${rel} must not import node:*`).not.toMatch(/from\s+['"]node:/)
      }
    }
  })
})

describe('providers against pretend 127.0.0.1 servers', () => {
  let server: Server
  const written: [id: string, summary: string][] = []
  let baseUrl: string

  beforeAll(async () => {
    server = createServer(async (req, res) => {
      const chunks: Buffer[] = []
      for await (const chunk of req) chunks.push(Buffer.from(chunk))
      const raw = Buffer.concat(chunks).toString('utf8')

      // Stripe endpoints
      if (req.url === '/v1/balance' && req.headers.authorization === `Bearer rk_test_${'pretend'.repeat(3)}`) {
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ object: 'balance', livemode: false }))
        return
      }
      if (req.url === '/v1/checkout/sessions' && req.method === 'POST') {
        const params = new URLSearchParams(raw)
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({
          id: 'cs_test_123',
          url: `${baseUrl}/hosted/cs_test_123`,
          status: 'open',
          payment_status: 'unpaid',
          amount_total: Number(params.get('line_items[0][price_data][unit_amount]')),
          currency: params.get('line_items[0][price_data][currency]'),
          metadata: { billId: params.get('metadata[billId]') ?? '' },
        }))
        return
      }
      if (req.url?.startsWith('/v1/checkout/sessions/cs_test_123') && req.method === 'GET') {
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({
          id: 'cs_test_123',
          url: `${baseUrl}/hosted/cs_test_123`,
          status: 'complete',
          payment_status: 'paid',
          amount_total: 5000,
          currency: 'usd',
          payment_intent: {
            id: 'pi_test_123',
            latest_charge: { balance_transaction: { fee: 175, currency: 'usd' } },
          },
          metadata: { billId: 'bill-1' },
        }))
        return
      }
      if (req.url === '/v1/refunds' && req.method === 'POST') {
        const params = new URLSearchParams(raw)
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({
          id: 're_test_1',
          amount: Number(params.get('amount') ?? 5000),
          currency: 'usd',
          status: 'succeeded',
          payment_intent: params.get('payment_intent'),
        }))
        return
      }

      // Google Calendar endpoints
      if (req.url === '/calendars' && req.method === 'POST') {
        const body = JSON.parse(raw) as { summary: string }
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ id: 'cal-ours-1', summary: body.summary }))
        return
      }
      if (req.url?.startsWith('/calendars/primary/events')) {
        if (req.url.includes('syncToken=expired-token')) {
          res.writeHead(410, { 'content-type': 'application/json' })
          res.end(JSON.stringify({ error: { code: 410 } }))
          return
        }
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({
          nextSyncToken: 'sync-tok-2',
          items: [
            {
              id: 'ev-1',
              status: 'confirmed',
              summary: 'Dentist',
              start: { dateTime: '2026-12-26T10:00:00Z' },
              end: { dateTime: '2026-12-26T11:00:00Z' },
            },
          ],
        }))
        return
      }
      if (req.url?.startsWith('/calendars/cal-ours-1/events')) {
        const said = JSON.parse(raw) as { id?: string; summary: string }, id = req.url.split('/')[4] ?? said.id!, had = written.find((one) => one[0] === id)
        const status = req.method === 'PATCH' ? (had ? 200 : 404) : had ? 409 : 200
        if (status === 200) { if (had) had[1] = said.summary; else written.push([id, said.summary]) }
        res.writeHead(status, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ id }))
        return
      }

      res.writeHead(401, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ error: { message: 'unauthorized' } }))
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  })

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve())))
  })

  it('Stripe client verifies restricted key, opens Checkout, retrieves fee, and issues refunds', async () => {
    const stripe = createStripeClient({ digits: () => 2, key: `rk_test_${'pretend'.repeat(3)}`, apiBase: baseUrl })
    expect(await stripe.verifyKey()).toEqual({ ok: true, label: 'Stripe (test)' })

    const created = await stripe.createCheckoutSession({
      amount: 5000,
      currency: 'USD',
      name: 'Invoice #101',
      successUrl: 'http://127.0.0.1/ok',
      cancelUrl: 'http://127.0.0.1/cancel',
      clientReferenceId: 'bill-1',
      metadata: { billId: 'bill-1' },
      idempotencyKey: 'idem-1',
    })
    expect(created.id).toBe('cs_test_123')
    expect(created.url).toContain('/hosted/cs_test_123')

    const checked = await stripe.retrieveCheckoutSession('cs_test_123')
    expect(checked.paymentStatus).toBe('paid')
    expect(checked.paymentIntentId).toBe('pi_test_123')
    expect(checked.fee).toBe(175)

    const refund = await stripe.createRefund({ paymentIntentId: 'pi_test_123', amount: 2500, currency: 'USD', idempotencyKey: 'ref-1' })
    expect(refund.id).toBe('re_test_1')
    expect(refund.amount).toBe(2500)
  })

  it('sends the amount Stripe means: krona and shilling with two zeros, ariary without, dong and dollar as they are', () => {
    const digits = (code: string) => ({ VND: 0, JPY: 0, ISK: 0, UGX: 0, KWD: 3 })[code] ?? 2
    for (const [code, ours, theirs] of [['USD', 1050, 1050], ['VND', 250_000, 250_000], ['JPY', 500, 500], ['ISK', 5, 500], ['UGX', 5, 500], ['MGA', 500, 5], ['KWD', 1250, 1250]] as const) {
      expect(toStripeAmount(ours, code, digits)).toBe(theirs)
      expect(fromStripeAmount(theirs, code.toLowerCase(), digits)).toBe(ours)
    }
    expect(fromStripeAmount(550, 'ISK', digits)).toBeNaN()
  })

  it('Resend Inbound and Cloudflare Email verify signatures and normalize payloads', async () => {
    const svixSecret = `whsec_${btoa('pretend-svix-key-bytes-12345678')}`
    const resendBody = JSON.stringify({
      type: 'email.received',
      data: {
        email_id: 'em_1',
        from: 'Ada Lovelace <ada@example.test>',
        to: ['hello@shop.test'],
        subject: 'Question about invoice',
        text: 'Hello there!',
        headers: { 'Message-ID': '<m1@example.test>' },
      },
    })
    const resendHeaders = await signResendInbound(resendBody, svixSecret, 'msg_1', 1_700_000_000)
    const resendReq = new Request('http://127.0.0.1/in/email/resend', { method: 'POST', headers: resendHeaders, body: resendBody })
    const resendRes = await verifyResendInbound(resendReq, new TextEncoder().encode(resendBody) as Uint8Array<ArrayBuffer>, svixSecret)
    expect(resendRes.ok).toBe(true)
    const normalized = parseResendInbound(JSON.parse(resendBody) as Record<string, unknown>, 'msg_1')
    expect(normalized?.from).toBe('ada@example.test')
    expect(normalized?.fromName).toBe('Ada Lovelace')
    expect(normalized?.messageId).toBe('<m1@example.test>')

    // Cloudflare Email Routing
    const cfSecret = ['cf', 'pretend', 'token', '1234567890'].join('_')
    const rawMime = 'From: Bob <bob@example.test>\r\nSubject: Order\r\nMessage-ID: <m2@example.test>\r\n\r\nHi team!'
    const parsedMime = parseRawEmail(rawMime)
    expect(parsedMime.text).toBe('Hi team!')
    const cfBody = JSON.stringify({ id: 'cf-1', from: parsedMime.headers.from, to: ['hello@shop.test'], subject: parsedMime.headers.subject, text: parsedMime.text, headers: parsedMime.headers })
    const cfHeaders = await signCloudflareEmail(cfBody, cfSecret, 1_700_000_000, 'cf-1')
    const cfReq = new Request('http://127.0.0.1/in/email/cloudflare', { method: 'POST', headers: cfHeaders, body: cfBody })
    expect((await verifyCloudflareEmail(cfReq, new TextEncoder().encode(cfBody) as Uint8Array<ArrayBuffer>, cfSecret)).ok).toBe(true)
    expect(parseCloudflareEmail(JSON.parse(cfBody) as Record<string, unknown>, 'cf-1')?.from).toBe('bob@example.test')
  })

  it('Google Calendar client creates dedicated calendar, handles syncToken & 410 reset, and tags pushed events', async () => {
    const gcal = createGoogleCalendarClient({ getToken: async () => 'tok-1', apiBase: baseUrl })
    const cal = await gcal.createCalendar('Studio', 'UTC')
    expect(cal.id).toBe('cal-ours-1')

    const list = await gcal.listEvents('primary', { timeMin: '2026-12-25T00:00:00Z' })
    expect(list.nextSyncToken).toBe('sync-tok-2')
    expect(list.items).toHaveLength(1)
    expect(list.items[0]?.summary).toBe('Dentist')

    const reset = await gcal.listEvents('primary', { syncToken: 'expired-token' })
    expect(reset.resetSyncToken).toBe(true)

    await gcal.upsertEvent('cal-ours-1', {
      id: 'c0ffee0001',
      summary: 'Design review',
      startMs: Date.parse('2026-12-27T09:00:00Z'),
      endMs: Date.parse('2026-12-27T10:00:00Z'),
      workspaceDay: 'day-1',
    })
    await gcal.upsertEvent('cal-ours-1', { id: 'c0ffee0001', summary: 'Design review, later', startMs: Date.parse('2026-12-27T10:00:00Z'), endMs: Date.parse('2026-12-27T11:00:00Z'), workspaceDay: 'day-1' })
    expect(written).toEqual([['c0ffee0001', 'Design review, later']])
  })
})
