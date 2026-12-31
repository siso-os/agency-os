// origin: siso build. Stripe provider: restricted key verification, hosted Checkout sessions, refunds, fees, and HMAC-SHA256 webhook verification.
import { encodeUtf8, equalBytes, fromHex, hmacSha256 } from '../crypto.ts'
import { classifyHttpStatus, httpConnectError, malformedBodyError, networkTimeoutError, readSafeJsonResponse } from '../http.ts'
import { ConnectError, type ProviderSpec } from '../provider.ts'
import type { VerifyResult } from '../webhook.ts'

export const STRIPE_API = 'https://api.stripe.com'

// Stripe counts some currencies its own way (docs.stripe.com/currencies, "Specify amounts"): 5 ISK is sent as 500, though the krona has no
// decimals any more, and 5 ariary as 5. Sent as a host holds them, they would be charged a hundred times too little or too much.
const WHOLE = new Set('BIF CLP DJF GNF JPY KMF KRW MGA PYG RWF VND VUV XAF XOF XPF'.split(' '))
const THOUSANDTHS = new Set('BHD JOD KWD OMR TND'.split(' '))
const stripeDigits = (currency: string) => (WHOLE.has(currency) ? 0 : THOUSANDTHS.has(currency) ? 3 : 2)
/** How many decimals the host keeps an amount with. */
export type Digits = (currency: string) => number

/** From the smallest unit the host keeps to the amount Stripe wants for it. */
export function toStripeAmount(amount: number, currency: string, digits: Digits): number {
  const code = currency.toUpperCase(), step = stripeDigits(code) - digits(code)
  const sent = step >= 0 ? amount * 10 ** step : amount / 10 ** -step
  if (!Number.isSafeInteger(sent)) throw new ConnectError('stripe_amount', ['This amount cannot be paid by card in this currency.', 'Số tiền này không thể trả bằng thẻ với loại tiền này.'])
  return sent
}

/** And back again. NaN when Stripe names a part of a unit that the host does not keep. */
export function fromStripeAmount(amount: number, currency: string, digits: Digits): number {
  const code = currency.toUpperCase(), step = stripeDigits(code) - digits(code), kept = step >= 0 ? amount / 10 ** step : amount * 10 ** -step
  return code && Number.isSafeInteger(kept) ? kept : Number.NaN
}

export const stripeProvider: ProviderSpec = {
  id: 'stripe',
  name: 'Stripe',
  auth: 'keys',
  capabilities: ['payments', 'refunds', 'webhooks'],
  docsUrl: 'https://dashboard.stripe.com/apikeys',
  fields: [
    { id: 'key', label: ['Restricted key', 'Khoá giới hạn'], secret: true, shape: /^rk_(live|test)_[A-Za-z0-9]{16,200}$/, like: 'rk_live_…' },
    { id: 'webhook', label: ['Webhook signing secret', 'Khoá ký webhook'], secret: true, shape: /^whsec_[A-Za-z0-9]{16,200}$/, like: 'whsec_…' },
  ],
}

/** Verifies a Stripe-Signature header (`t=<sec>,v1=<hex>,...`) against raw bytes BEFORE parsing JSON. */
export async function verifyStripeWebhook(
  request: Request,
  raw: Uint8Array<ArrayBuffer>,
  webhookSecret: string,
): Promise<VerifyResult> {
  const header = request.headers.get('stripe-signature')
  if (!header || !webhookSecret) return { ok: false, reason: 'signature', status: 401 }

  let timestampSec = 0
  const signatures: string[] = []
  for (const part of header.split(',')) {
    const eq = part.indexOf('=')
    if (eq <= 0) continue
    const k = part.slice(0, eq).trim()
    const v = part.slice(eq + 1).trim()
    if (k === 't' && /^\d+$/.test(v)) timestampSec = Number(v)
    else if (k === 'v1' && /^[0-9a-f]{64}$/i.test(v)) signatures.push(v)
  }
  if (!timestampSec || signatures.length === 0) return { ok: false, reason: 'signature', status: 401 }

  const prefix = encodeUtf8(`${timestampSec}.`)
  const signedPayload = new Uint8Array(new ArrayBuffer(prefix.byteLength + raw.byteLength))
  signedPayload.set(prefix, 0)
  signedPayload.set(raw, prefix.byteLength)

  const expected = await hmacSha256(webhookSecret, signedPayload)
  const matched = signatures.some((hex) => {
    const bytes = fromHex(hex)
    return bytes !== null && equalBytes(bytes, expected)
  })
  if (!matched) return { ok: false, reason: 'signature', status: 401 }

  // Read event id + type only AFTER signature succeeded.
  let id = ''
  let type: string | undefined
  try {
    const body = JSON.parse(new TextDecoder().decode(raw)) as { id?: unknown; type?: unknown }
    if (typeof body.id === 'string') id = body.id
    if (typeof body.type === 'string') type = body.type
  } catch {
    return { ok: false, reason: 'format', status: 400 }
  }
  if (!id) return { ok: false, reason: 'format', status: 400 }
  return { ok: true, event: { id, timestampMs: timestampSec * 1000, ...(type ? { type } : {}) } }
}

/** Builds a Stripe-Signature header (used in tests against 127.0.0.1 pretend servers). */
export async function signStripePayload(raw: string, webhookSecret: string, timestampSec: number): Promise<string> {
  const bytes = await hmacSha256(webhookSecret, `${timestampSec}.${raw}`)
  let hex = ''
  for (const b of bytes) hex += b.toString(16).padStart(2, '0')
  return `t=${timestampSec},v1=${hex}`
}

export interface StripeCheckoutInput {
  readonly amount: number
  readonly currency: string
  readonly name: string
  readonly description?: string
  readonly customerEmail?: string
  readonly successUrl: string
  readonly cancelUrl: string
  readonly clientReferenceId: string
  readonly metadata: Record<string, string>
  /** When the page stops taking money, in seconds since 1970: Stripe takes 30 minutes to 24 hours from now. */
  readonly expiresAt?: number
  readonly idempotencyKey: string
}

export interface StripeCheckoutSession {
  readonly id: string
  readonly url: string
  readonly status: string
  readonly paymentStatus: string
  readonly amountTotal: number
  readonly currency: string
  readonly paymentIntentId?: string
  readonly fee?: number
  readonly feeCurrency?: string
  readonly metadata: Record<string, string>
}

export interface StripeRefundResult {
  readonly id: string
  /** What the host wrote on it when it asked for the refund. */
  readonly metadata: Record<string, string>
  readonly amount: number
  readonly currency: string
  readonly status: string
  readonly paymentIntentId?: string
}

export interface StripeClientOptions {
  readonly key: string
  /** How many decimals the host keeps an amount of a currency with. */
  readonly digits: Digits
  readonly apiBase?: string
  readonly fetch?: typeof fetch
  /** How long to wait for one answer (15 seconds). */
  readonly waitMs?: number
}

/** Lightweight Web-Standard Stripe API client (`fetch` only, Node + Workers). */
export function createStripeClient(options: StripeClientOptions) {
  const base = (options.apiBase ?? STRIPE_API).replace(/\/$/, '')
  const way = options.fetch ?? fetch, { digits } = options

  async function request(
    method: 'GET' | 'POST',
    path: string,
    params?: Record<string, string>,
    idempotencyKey?: string,
  ): Promise<{ status: number; body: Record<string, unknown>; malformed: boolean; retryAfterMs?: number }> {
    const headers: Record<string, string> = {
      authorization: `Bearer ${options.key}`,
      accept: 'application/json',
      ...(idempotencyKey ? { 'idempotency-key': idempotencyKey } : {}),
    }
    let url = `${base}${path}`
    let body: string | undefined
    if (params && method === 'POST') {
      headers['content-type'] = 'application/x-www-form-urlencoded'
      body = new URLSearchParams(params).toString()
    } else if (params && method === 'GET') {
      const qs = new URLSearchParams(params).toString()
      if (qs) url += (url.includes('?') ? '&' : '?') + qs
    }
    let response: Response
    try {
      response = await way(url, {
        method,
        headers,
        ...(body !== undefined ? { body } : {}),
        redirect: 'manual',
        signal: AbortSignal.timeout(options.waitMs ?? 15_000),
      })
    } catch {
      throw networkTimeoutError('stripe_network', ['Could not reach Stripe right now. Try again shortly.', 'Không kết nối được Stripe lúc này. Hãy thử lại sau ít phút.'])
    }
    const jsonRes = await readSafeJsonResponse(response, { maxBytes: 500_000 })
    return {
      status: response.status,
      body: jsonRes.ok ? jsonRes.data : {},
      malformed: !jsonRes.ok,
      ...(jsonRes.retryAfterMs !== undefined ? { retryAfterMs: jsonRes.retryAfterMs } : {}),
    }
  }

  const wordsOf = (raw: unknown): Record<string, string> =>
    Object.fromEntries(Object.entries(raw && typeof raw === 'object' ? raw : {}).filter((one): one is [string, string] => typeof one[1] === 'string'))

  function extractRefund(raw: Record<string, unknown>): StripeRefundResult {
    const currency = String(raw.currency ?? '').toUpperCase()
    return {
      id: String(raw.id ?? ''),
      amount: fromStripeAmount(Number(raw.amount ?? 0), currency, digits),
      currency,
      status: String(raw.status ?? ''),
      metadata: wordsOf(raw.metadata),
      ...(typeof raw.payment_intent === 'string' ? { paymentIntentId: raw.payment_intent } : {}),
    }
  }

  function extractSession(raw: Record<string, unknown>): StripeCheckoutSession {
    const currency = String(raw.currency ?? '').toUpperCase()
    const pi = raw.payment_intent
    const piObj = pi && typeof pi === 'object' ? (pi as Record<string, unknown>) : undefined
    const paymentIntentId = typeof pi === 'string' ? pi : typeof piObj?.id === 'string' ? piObj.id : undefined
    const charge = piObj?.latest_charge && typeof piObj.latest_charge === 'object' ? (piObj.latest_charge as Record<string, unknown>) : undefined
    const bt = charge?.balance_transaction && typeof charge.balance_transaction === 'object' ? (charge.balance_transaction as Record<string, unknown>) : undefined
    const feeCurrency = typeof bt?.currency === 'string' ? bt.currency.toUpperCase() : undefined
    const fee = typeof bt?.fee === 'number' && feeCurrency ? fromStripeAmount(bt.fee, feeCurrency, digits) : Number.NaN
    return {
      id: String(raw.id ?? ''),
      url: String(raw.url ?? ''),
      status: String(raw.status ?? ''),
      paymentStatus: String(raw.payment_status ?? ''),
      amountTotal: fromStripeAmount(Number(raw.amount_total ?? 0), currency, digits),
      currency,
      ...(paymentIntentId ? { paymentIntentId } : {}),
      ...(fee > 0 && feeCurrency ? { fee, feeCurrency } : {}),
      metadata: wordsOf(raw.metadata),
    }
  }

  return {
    /** Verifies the restricted key without creating or charging anything. */
    async verifyKey(): Promise<{ ok: true; label: string } | { ok: false; retryable: boolean }> {
      try {
        const res = await request('GET', '/v1/balance')
        if (res.status === 200) {
          if (res.malformed) return { ok: false, retryable: false }
          const mode = options.key.startsWith('rk_test_') ? 'Stripe (test)' : 'Stripe'
          return { ok: true, label: mode }
        }
        // A restricted key with checkout-only permission may return 403 on /v1/balance with a Stripe error object.
        const err = res.body.error as { type?: string; code?: string } | undefined
        if (res.status === 403 && err?.type === 'invalid_request_error') {
          const check = await request('GET', '/v1/checkout/sessions', { limit: '1' })
          if (check.status === 200 && !check.malformed) return { ok: true, label: options.key.startsWith('rk_test_') ? 'Stripe (test)' : 'Stripe' }
        }
        return { ok: false, retryable: classifyHttpStatus(res.status).retryable }
      } catch {
        return { ok: false, retryable: true }
      }
    },

    /** Creates a Stripe Hosted Checkout Session (no card number ever touches our server). */
    async createCheckoutSession(input: StripeCheckoutInput): Promise<StripeCheckoutSession> {
      if (!Number.isSafeInteger(input.amount) || input.amount <= 0) {
        throw new ConnectError('stripe_amount', ['Payment amount must be greater than zero.', 'Số tiền thanh toán phải lớn hơn 0.'])
      }
      const params: Record<string, string> = {
        mode: 'payment',
        success_url: input.successUrl,
        cancel_url: input.cancelUrl,
        client_reference_id: input.clientReferenceId,
        'line_items[0][quantity]': '1',
        'line_items[0][price_data][currency]': input.currency.toLowerCase(),
        'line_items[0][price_data][unit_amount]': String(toStripeAmount(input.amount, input.currency, digits)),
        'line_items[0][price_data][product_data][name]': input.name.slice(0, 120),
        ...(input.description ? { 'line_items[0][price_data][product_data][description]': input.description.slice(0, 250) } : {}),
        ...(input.customerEmail ? { customer_email: input.customerEmail } : {}),
        ...(input.expiresAt ? { expires_at: String(input.expiresAt) } : {}),
      }
      for (const [k, v] of Object.entries(input.metadata)) {
        params[`metadata[${k}]`] = v
        params[`payment_intent_data[metadata][${k}]`] = v
      }
      const res = await request('POST', '/v1/checkout/sessions', params, input.idempotencyKey)
      if (res.status !== 200 && res.status !== 201) {
        throw httpConnectError('stripe', res.status, {
          code: 'stripe_checkout_failed',
          plain: ['Could not open card payment right now. Try again in a moment.', 'Chưa mở được trang thanh toán thẻ lúc này. Hãy thử lại sau ít phút.'],
          ...(res.retryAfterMs !== undefined ? { retryAfterMs: res.retryAfterMs } : {}),
        })
      }
      if (res.malformed) throw malformedBodyError('stripe', res.status)
      const session = extractSession(res.body)
      if (!session.id || !session.url) {
        throw new ConnectError('stripe_checkout_empty', ['Stripe did not return a payment page address.', 'Stripe chưa trả về đường dẫn trang thanh toán.'], { errorClass: 'malformed_body', retryable: false })
      }
      return session
    },

    /** Retrieves a Checkout Session (expanding payment_intent -> latest_charge -> balance_transaction for fees). */
    async retrieveCheckoutSession(sessionId: string): Promise<StripeCheckoutSession> {
      const path = `/v1/checkout/sessions/${encodeURIComponent(sessionId)}`
      let res = await request('GET', `${path}?expand[]=payment_intent.latest_charge.balance_transaction`)
      // A key that may not read the fee may still read whether it was paid.
      if (res.status === 403) res = await request('GET', path)
      if (res.status !== 200) {
        throw httpConnectError('stripe', res.status, {
          code: 'stripe_retrieve_failed',
          plain: ['Could not check the card payment status with Stripe.', 'Chưa kiểm tra được trạng thái thanh toán với Stripe.'],
          ...(res.retryAfterMs !== undefined ? { retryAfterMs: res.retryAfterMs } : {}),
        })
      }
      if (res.malformed) throw malformedBodyError('stripe', res.status)
      return extractSession(res.body)
    },

    /** Fetches a PaymentIntent with its latest charge's balance_transaction to read the exact Stripe fee. */
    async retrieveFeeForPaymentIntent(paymentIntentId: string): Promise<{ fee: number; currency: string } | null> {
      const res = await request('GET', `/v1/payment_intents/${encodeURIComponent(paymentIntentId)}?expand[]=latest_charge.balance_transaction`)
      if (res.status !== 200 || res.malformed) return null
      const charge = res.body.latest_charge && typeof res.body.latest_charge === 'object' ? (res.body.latest_charge as Record<string, unknown>) : undefined
      const bt = charge?.balance_transaction && typeof charge.balance_transaction === 'object' ? (charge.balance_transaction as Record<string, unknown>) : undefined
      if (typeof bt?.fee !== 'number' || typeof bt.currency !== 'string') return null
      const currency = bt.currency.toUpperCase(), fee = fromStripeAmount(bt.fee, currency, digits)
      return fee > 0 ? { fee, currency } : null
    },

    /** Closes a checkout page nobody has paid on, so that a second one opened for the same thing cannot be paid as well. */
    async expireCheckoutSession(sessionId: string): Promise<boolean> {
      const res = await request('POST', `/v1/checkout/sessions/${encodeURIComponent(sessionId)}/expire`, {})
      return res.status === 200 && !res.malformed
    },

    /** Every refund of a payment. The event of a refund does not carry them, so whoever hears of one asks here. */
    async listRefunds(paymentIntentId: string): Promise<StripeRefundResult[]> {
      const res = await request('GET', '/v1/refunds', { payment_intent: paymentIntentId, limit: '100' })
      if (res.status !== 200) {
        throw httpConnectError('stripe', res.status, {
          code: 'stripe_refunds_unread',
          plain: ['Could not read the refunds at Stripe.', 'Không đọc được các khoản hoàn tiền ở Stripe.'],
          ...(res.retryAfterMs !== undefined ? { retryAfterMs: res.retryAfterMs } : {}),
        })
      }
      if (res.malformed) throw malformedBodyError('stripe', res.status)
      return (Array.isArray(res.body.data) ? (res.body.data as Record<string, unknown>[]) : []).map(extractRefund)
    },

    /** Issues a refund on Stripe (always gated behind a person's approval in the workspace). */
    async createRefund(input: { paymentIntentId: string; amount: number; currency: string; metadata?: Record<string, string>; reason?: 'duplicate' | 'fraudulent' | 'requested_by_customer'; idempotencyKey: string }): Promise<StripeRefundResult> {
      const params: Record<string, string> = {
        payment_intent: input.paymentIntentId,
        amount: String(toStripeAmount(input.amount, input.currency, digits)),
        ...Object.fromEntries(Object.entries(input.metadata ?? {}).map(([name, words]) => [`metadata[${name}]`, words])),
        ...(input.reason ? { reason: input.reason } : {}),
      }
      const res = await request('POST', '/v1/refunds', params, input.idempotencyKey)
      if (res.status !== 200 && res.status !== 201) {
        throw httpConnectError('stripe', res.status, {
          code: 'stripe_refund_failed',
          plain: ['Could not send the refund to Stripe.', 'Không gửi được yêu cầu hoàn tiền tới Stripe.'],
          ...(res.retryAfterMs !== undefined ? { retryAfterMs: res.retryAfterMs } : {}),
        })
      }
      if (res.malformed) throw malformedBodyError('stripe', res.status)
      return extractRefund(res.body)
    },
  }
}
