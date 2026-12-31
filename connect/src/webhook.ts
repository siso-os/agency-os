// origin: siso build. Inbound webhook handler: verify signature before reading, refuse stale (>5 min), run each event once, and say 200 only
// when its work is done. An answer of 200 tells the sender to forget the event, so work that failed after it would be lost for good.
import { sha256Hex } from './crypto.ts'

export interface VerifiedWebhook {
  /** Provider's unique event identifier (deduped once). */
  readonly id: string
  /** Event timestamp in epoch milliseconds. */
  readonly timestampMs: number
  /** Optional provider event type string. */
  readonly type?: string
}

export type VerifyResult =
  | { readonly ok: true; readonly event: VerifiedWebhook }
  | { readonly ok: false; readonly reason: 'signature' | 'timestamp' | 'format'; readonly status?: number }

/** What became of an event: it ran now, it had run before, the same id came with another body, or another copy of it is running. */
export type Once = 'first' | 'duplicate' | 'mismatch' | 'running'

/** Runs the work of an event once. Work that throws gives the key back, so the sender's next try runs it again. */
export interface OnceGate {
  run(key: string, fingerprint: string, work: () => Promise<void>): Promise<Once>
}

export interface WebhookConfig<T = unknown> {
  /** Namespace prefix for deduplication keys (e.g. 'stripe', 'resend-inbound'). */
  readonly providerId: string
  /**
   * Verifies raw bytes + headers BEFORE the body is parsed.
   * Must return `{ ok: false, reason: 'signature' }` if signature fails without throwing on malformed JSON.
   */
  readonly verify: (request: Request, raw: Uint8Array<ArrayBuffer>) => Promise<VerifyResult>
  /** Parses the verified raw bytes into the domain payload (only called after signature + timestamp pass). */
  readonly parse?: (raw: Uint8Array<ArrayBuffer>, verified: VerifiedWebhook, request: Request) => T | Promise<T>
  /** Deduplication gate (the host hands in one that keeps its keys; the default forgets them with the process). */
  readonly once?: OnceGate
  /** Maximum age of a webhook timestamp in seconds (default 300 = 5 minutes). */
  readonly maxAgeSec?: number
  /** Maximum future clock skew in seconds (default 60). */
  readonly maxFutureSec?: number
  /** The work. It must be safe to run twice: a process that dies after the work and before the answer is asked again. */
  readonly onEvent: (event: VerifiedWebhook, payload: T) => Promise<void>
  /** Told of work that threw. The sender is answered 500 and tries again. */
  readonly onError?: (error: unknown, event: VerifiedWebhook) => void
  readonly now?: () => number
}

const DEFAULT_MAX_AGE_SEC = 300
const DEFAULT_MAX_FUTURE_SEC = 60

const plain = (body: string, status: number) =>
  new Response(body, {
    status,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
  })

/** Keeps its keys in memory: for tests, and for work that does no harm when it runs again after a restart. */
export function memoryOnceGate(): OnceGate {
  const seen = new Map<string, { fingerprint: string; done: boolean }>()
  return {
    async run(key, fingerprint, work) {
      const had = seen.get(key)
      if (had) return had.fingerprint !== fingerprint ? 'mismatch' : had.done ? 'duplicate' : 'running'
      const mine = { fingerprint, done: false }
      seen.set(key, mine)
      try { await work() } catch (error) { seen.delete(key); throw error }
      mine.done = true
      return 'first'
    },
  }
}

/** Checks timestamp freshness: refuses events older than `maxAgeSec` (default 5 min) or too far in the future. */
export function isFreshTimestamp(timestampMs: number, nowMs: number, maxAgeSec = DEFAULT_MAX_AGE_SEC, maxFutureSec = DEFAULT_MAX_FUTURE_SEC): boolean {
  if (!Number.isFinite(timestampMs) || timestampMs <= 0) return false
  const ageMs = nowMs - timestampMs
  return ageMs <= maxAgeSec * 1000 && ageMs >= -maxFutureSec * 1000
}

export function createWebhookHandler<T = unknown>(config: WebhookConfig<T>) {
  const clock = config.now ?? Date.now
  const maxAgeSec = config.maxAgeSec ?? DEFAULT_MAX_AGE_SEC
  const maxFutureSec = config.maxFutureSec ?? DEFAULT_MAX_FUTURE_SEC
  const once = config.once ?? memoryOnceGate()
  const defaultParse = (raw: Uint8Array<ArrayBuffer>): T => JSON.parse(new TextDecoder().decode(raw)) as T

  return {
    /** Handle a raw webhook request: verify signature BEFORE parsing, enforce the 5-minute window, run the work once, then answer. */
    async handle(request: Request, rawBytes?: Uint8Array<ArrayBuffer>): Promise<Response> {
      if (request.method !== 'POST') return plain('Method not allowed', 405)
      const raw = rawBytes ?? new Uint8Array(await request.arrayBuffer())

      // 1. Signature verification happens BEFORE reading/parsing the body.
      const verified = await config.verify(request, raw)
      if (!verified.ok) {
        const status = verified.status ?? (verified.reason === 'signature' ? 401 : 400)
        return plain(verified.reason === 'signature' ? 'Invalid signature' : verified.reason === 'timestamp' ? 'Expired webhook' : 'Invalid webhook', status)
      }

      // 2. Refuse timestamps older than 5 minutes (or far in the future).
      if (!isFreshTimestamp(verified.event.timestampMs, clock(), maxAgeSec, maxFutureSec)) {
        return plain('Expired webhook', 400)
      }

      // 3. Parse only AFTER signature and timestamp checks succeed.
      let payload: T
      try {
        payload = await (config.parse ?? defaultParse)(raw, verified.event, request)
      } catch {
        return plain('Invalid payload', 400)
      }

      // 4. Run each event id once (provider-scoped key + hash of the body), and answer for what became of it.
      const key = `webhook/${config.providerId}/${verified.event.id}`
      try {
        const ran = await once.run(key, await sha256Hex(raw), () => config.onEvent(verified.event, payload))
        if (ran === 'mismatch') return plain('Event conflict', 409)
        if (ran === 'running') return plain('Still working on it', 503)
        return plain('ok', 200)
      } catch (error) {
        config.onError?.(error, verified.event)
        return plain('Try again', 500)
      }
    },
  }
}
