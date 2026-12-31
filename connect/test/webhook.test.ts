// origin: siso build. Tests for webhook security: verify before parse, 5-minute window, once-only dedupe, quick 200 response with work after.
import { describe, expect, it } from 'vitest'
import { createWebhookHandler, memoryOnceGate, signStripePayload, verifyStripeWebhook } from '../src/index.ts'

describe('webhook handler', () => {
  const secret = `whsec_${'pretend'.repeat(4)}`

  it('verifies signature BEFORE parsing body so garbage with bad signature returns 401 and never invokes parse', async () => {
    let parseCalled = false
    let eventCalled = false
    const handler = createWebhookHandler({
      providerId: 'stripe',
      verify: (req, raw) => verifyStripeWebhook(req, raw, secret),
      parse: () => { parseCalled = true; return {} },
      onEvent: async () => { eventCalled = true },
    })

    const req = new Request('http://127.0.0.1/in/stripe', {
      method: 'POST',
      headers: { 'stripe-signature': 't=1700000000,v1=0000000000000000000000000000000000000000000000000000000000000000' },
      body: 'not-even-json {{{',
    })
    const res = await handler.handle(req)
    expect(res.status).toBe(401)
    expect(parseCalled).toBe(false)
    expect(eventCalled).toBe(false)
  })

  it('refuses webhooks older than five minutes even with a valid signature', async () => {
    const nowSec = 1_700_000_000
    const staleSec = nowSec - 301
    const body = JSON.stringify({ id: 'evt_stale_1', type: 'checkout.session.completed' })
    const sig = await signStripePayload(body, secret, staleSec)
    let processed = 0
    const handler = createWebhookHandler({
      providerId: 'stripe',
      now: () => nowSec * 1000,
      verify: (req, raw) => verifyStripeWebhook(req, raw, secret),
      onEvent: async () => { processed += 1 },
    })

    const res = await handler.handle(new Request('http://127.0.0.1/in/stripe', {
      method: 'POST',
      headers: { 'stripe-signature': sig },
      body,
    }))
    expect(res.status).toBe(400)
    expect(processed).toBe(0)
  })

  it('says 200 only when the work is done, runs it once, and asks for the event again when the work failed', async () => {
    const nowSec = 1_700_000_000
    const body = JSON.stringify({ id: 'evt_once_1', type: 'checkout.session.completed', data: { ok: true } })
    const sig = await signStripePayload(body, secret, nowSec - 10)
    let fails = true, runs = 0, finish!: () => void
    const gate = new Promise<void>((resolve) => { finish = resolve })
    const wrong: unknown[] = []
    const handler = createWebhookHandler({
      providerId: 'stripe', now: () => nowSec * 1000, once: memoryOnceGate(), verify: (req, raw) => verifyStripeWebhook(req, raw, secret),
      onEvent: async () => { runs += 1; if (fails) throw new Error('disk full'); await gate },
      onError: (error) => { wrong.push(error) },
    })
    const deliver = () => handler.handle(new Request('http://127.0.0.1/in/stripe', { method: 'POST', headers: { 'stripe-signature': sig }, body }))

    // Work that failed: the sender hears 500 and the event is not used up.
    expect((await deliver()).status).toBe(500)
    expect(wrong).toHaveLength(1)

    // The next delivery runs it. A copy that comes meanwhile is told to wait, and starts nothing.
    fails = false
    const second = deliver()
    await new Promise((resolve) => setTimeout(resolve, 5))
    expect((await deliver()).status).toBe(503)
    finish()
    expect((await second).status).toBe(200)
    expect(runs).toBe(2)

    // From then on it is done.
    expect((await deliver()).status).toBe(200)
    expect(runs).toBe(2)
  })
})
