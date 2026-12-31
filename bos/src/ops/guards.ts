// origin: siso build (kit2-running); HLC adapted from packages/ui/ours/device-sync/sync.ts
// Pure operational guards for job lifecycle, probes, retries, clocks, masking, cutoffs, and transitions.

export interface StopRequestFence {
  sessionId: string
  generation: number
  requestedAtMs: number
}

export interface StopPollResponse {
  sessionId: string
  generation?: number
  startedAtMs: number
  state: string
  confirmed?: boolean
  timedOut?: boolean
}

/** Accept a stop/shutdown poll only if it belongs to the same session and started after the stop request. */
export function acceptStopConfirmation(request: StopRequestFence, response: StopPollResponse): boolean {
  if (response.sessionId !== request.sessionId) return false
  if (response.generation != null && response.generation < request.generation) return false
  if (response.startedAtMs < request.requestedAtMs) return false
  if (response.generation == null && response.startedAtMs === request.requestedAtMs) return false
  return isShutdownProof(response)
}

/** Reject empty, partial, unknown, or hung poll payloads as proof that a live job stopped. */
export function isShutdownProof(payload: unknown): boolean {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return false
  const record = payload as Record<string, unknown>
  if (record.timedOut === true) return false
  const state = record.state
  if (state !== 'stopped' && state !== 'idle' && state !== 'off') return false
  if (record.confirmed === false) return false
  return record.confirmed === true || state === 'stopped' || state === 'off'
}

/** Binds deferred end/stop timers to one session ID so restarting cancels or ignores stale callbacks. */
export class SessionTimerGuard {
  private activeSessionId: string | null = null
  private pending = new Map<string, ReturnType<typeof setTimeout>>()

  startSession(sessionId: string): void {
    this.cancelAll()
    this.activeSessionId = sessionId
  }

  schedule(sessionId: string, delayMs: number, run: () => void): void {
    this.cancel(sessionId)
    const id = setTimeout(() => {
      this.pending.delete(sessionId)
      if (this.activeSessionId !== sessionId) return
      run()
    }, delayMs)
    this.pending.set(sessionId, id)
  }

  acknowledge(sessionId: string): void {
    this.cancel(sessionId)
  }

  cancel(sessionId: string): void {
    const id = this.pending.get(sessionId)
    if (id != null) clearTimeout(id)
    this.pending.delete(sessionId)
  }

  cancelAll(): void {
    for (const id of this.pending.values()) clearTimeout(id)
    this.pending.clear()
  }
}

export interface DeferredCommand {
  sessionId: string
  generation: number
}

export interface ActiveSessionRef {
  sessionId: string
  generation: number
  active: boolean
}

/** Refuse queued retries or deferred commands whose owning session/generation no longer matches. */
export function shouldRunDeferredCommand(command: DeferredCommand, current: ActiveSessionRef): boolean {
  return current.active && command.sessionId === current.sessionId && command.generation === current.generation
}

/** Re-check current generation and fault state before writing a delayed alert. */
export function shouldRaiseAlert(
  current: { generation: number; faultActive: boolean },
  scheduled: { generation: number },
): boolean {
  return current.faultActive && current.generation === scheduled.generation
}

export type ProbeOutcome = 'ok' | 'empty' | 'unknown' | 'unreadable' | 'unreachable'

const CHALLENGE_PATTERNS = /cf-challenge|cloudflare|attention required|verify you are human|captcha|bot protection/i

/** Distinguish unreachable, bot-challenge/unknown, unreadable, empty-list, and healthy responses. */
export function classifyProbeStatus(statusCode: number | null, body?: unknown): ProbeOutcome {
  if (statusCode == null || statusCode <= 0 || statusCode === 408 || statusCode === 429 || statusCode >= 500) {
    return 'unreachable'
  }
  if (statusCode === 403 || statusCode === 418) return 'unknown'
  if (typeof body === 'string') {
    if (CHALLENGE_PATTERNS.test(body)) return 'unknown'
    const trimmed = body.trim()
    if (!trimmed) return statusCode >= 200 && statusCode < 300 ? 'empty' : 'unknown'
    try {
      const parsed: unknown = JSON.parse(trimmed)
      return classifyParsedBody(statusCode, parsed)
    } catch {
      return statusCode >= 200 && statusCode < 300 ? 'unreadable' : 'unknown'
    }
  }
  if (statusCode >= 200 && statusCode < 300) return classifyParsedBody(statusCode, body)
  return 'unknown'
}

function classifyParsedBody(statusCode: number, body: unknown): ProbeOutcome {
  if (statusCode < 200 || statusCode >= 300) return 'unknown'
  if (body == null) return 'empty'
  if (Array.isArray(body)) return body.length === 0 ? 'empty' : 'ok'
  if (typeof body === 'object') {
    const rec = body as Record<string, unknown>
    if (Array.isArray(rec.items)) return rec.items.length === 0 ? 'empty' : 'ok'
    if (Array.isArray(rec.data)) return rec.data.length === 0 ? 'empty' : 'ok'
    return Object.keys(rec).length === 0 ? 'empty' : 'ok'
  }
  return 'unreadable'
}

export interface PollUntilOptions<T> {
  read: () => Promise<T>
  isDone: (value: T) => boolean
  intervalMs: number
  deadlineMs: number
  onError?: (error: unknown) => void
}

/** Poll until isDone or deadline; reports every read error and always clears both timers on exit. */
export function pollUntilState<T>(opts: PollUntilOptions<T>): Promise<{ done: boolean; value?: T; errors: number }> {
  return new Promise((resolve) => {
    let settled = false
    let errors = 0
    let intervalId: ReturnType<typeof setInterval> | null = null
    let deadlineId: ReturnType<typeof setTimeout> | null = null

    const finish = (result: { done: boolean; value?: T; errors: number }) => {
      if (settled) return
      settled = true
      if (intervalId != null) clearInterval(intervalId)
      if (deadlineId != null) clearTimeout(deadlineId)
      resolve(result)
    }

    const tick = async () => {
      if (settled) return
      try {
        const value = await opts.read()
        if (settled) return
        if (opts.isDone(value)) finish({ done: true, value, errors })
      } catch (error) {
        errors += 1
        opts.onError?.(error)
      }
    }

    deadlineId = setTimeout(() => finish({ done: false, errors }), opts.deadlineMs)
    intervalId = setInterval(() => { void tick() }, opts.intervalMs)
    void tick()
  })
}

/** Run an action under a bounded lock so a hung prior call releases the user within timeoutMs. */
export async function withBoundedLock<T>(
  action: () => Promise<T>,
  timeoutMs: number,
  onTimeout?: () => void,
): Promise<{ ok: true; value: T } | { ok: false; timedOut: true }> {
  let timer: ReturnType<typeof setTimeout> | null = null
  try {
    const result = await Promise.race([
      action().then((value) => ({ ok: true as const, value })),
      new Promise<{ ok: false; timedOut: true }>((resolve) => {
        timer = setTimeout(() => {
          onTimeout?.()
          resolve({ ok: false, timedOut: true })
        }, timeoutMs)
      }),
    ])
    return result
  } finally {
    if (timer != null) clearTimeout(timer)
  }
}

/** Holds one idempotency key per logical action across retries, rotating only after acknowledgement. */
export class IdempotencyKeyStore {
  private keys = new Map<string, string>()
  private seq = 0
  private readonly makeKey: (action: string, seq: number) => string

  constructor(makeKey?: (action: string, seq: number) => string) {
    this.makeKey = makeKey ?? ((action, seq) => stepKey({ tenant: 'action', entity: action, workflow: 'retry', attempt: seq }))
  }

  keyFor(action: string): string {
    const existing = this.keys.get(action)
    if (existing) return existing
    this.seq += 1
    const created = this.makeKey(action, this.seq)
    this.keys.set(action, created)
    return created
  }

  ack(action: string): void {
    this.keys.delete(action)
  }
}

const ALPHA_32 = 'abcdefghjkmnpqrstvwxyzABCDEFGHIJ'

function fnv1a64Pair(input: string): [number, number] {
  let h1 = 0x811c9dc5
  let h2 = 0x01000193
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i)
    h1 ^= code
    h1 = Math.imul(h1, 0x01000193) >>> 0
    h2 ^= code + i
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0
  }
  return [h1 >>> 0, h2 >>> 0]
}

function encodeNoDigits(a: number, b: number): string {
  let out = ''
  let x = a >>> 0
  let y = b >>> 0
  for (let i = 0; i < 6; i += 1) {
    out += ALPHA_32[x & 31]
    x >>>= 5
  }
  for (let i = 0; i < 6; i += 1) {
    out += ALPHA_32[y & 31]
    y >>>= 5
  }
  return out
}

/** Deterministic idempotency/step key containing zero personal data and zero digit runs. */
export function stepKey(scope: { tenant: string; entity: string; workflow: string; attempt: number }): string {
  const raw = `${scope.tenant}\u0000${scope.entity}\u0000${scope.workflow}\u0000${scope.attempt}`
  const [h1, h2] = fnv1a64Pair(raw)
  const [h3, h4] = fnv1a64Pair(`r:${raw}`)
  return `sk_${encodeNoDigits(h1, h2)}${encodeNoDigits(h3, h4)}`
}

export interface RetryBudgetConfig {
  maxTries: number
  windowMs: number
  baseDelayMs?: number
  maxDelayMs?: number
  random?: () => number
}

export type RetryGrant =
  | { ok: true; delayMs: number; remaining: number }
  | { ok: false; refillAt: number }

/** Shared sliding-window retry budget with capped exponential backoff and jitter. */
export class RetryBudget {
  private hits: number[] = []
  private readonly cfg: Required<Omit<RetryBudgetConfig, 'random'>> & { random: () => number }

  constructor(cfg: RetryBudgetConfig) {
    this.cfg = {
      maxTries: cfg.maxTries,
      windowMs: cfg.windowMs,
      baseDelayMs: cfg.baseDelayMs ?? 1_000,
      maxDelayMs: cfg.maxDelayMs ?? 60_000,
      random: cfg.random ?? Math.random,
    }
  }

  take(nowMs = Date.now()): RetryGrant {
    this.hits = this.hits.filter((ts) => nowMs - ts < this.cfg.windowMs)
    if (this.hits.length >= this.cfg.maxTries) {
      return { ok: false, refillAt: this.hits[0]! + this.cfg.windowMs }
    }
    const attempt = this.hits.length
    this.hits.push(nowMs)
    const exp = Math.min(this.cfg.maxDelayMs, this.cfg.baseDelayMs * (2 ** attempt))
    const jitter = Math.floor(exp * 0.2 * this.cfg.random())
    return {
      ok: true,
      delayMs: Math.min(this.cfg.maxDelayMs, exp + jitter),
      remaining: this.cfg.maxTries - this.hits.length,
    }
  }
}

/** Parse HTTP Retry-After header (delay seconds or HTTP-date) into an epoch timestamp in ms. */
export function parseRetryAfter(header: string | null | undefined, nowMs = Date.now()): number | null {
  if (!header) return null
  const trimmed = header.trim()
  if (/^\d+$/.test(trimmed)) return nowMs + Number(trimmed) * 1_000
  const parsed = Date.parse(trimmed)
  if (Number.isNaN(parsed)) return null
  return Math.max(nowMs, parsed)
}

/** Hybrid Logical Clock helpers adapted from packages/ui/ours/device-sync/sync.ts. */
export function hlcEncode(ms: number, c: number, deviceId: string): string {
  return `${String(Math.max(0, Math.floor(ms))).padStart(13, '0')}-${String(c).padStart(4, '0')}-${deviceId}`
}

export function hlcParse(hlc: string): { ms: number; c: number; deviceId: string } {
  const [ms, c, ...rest] = hlc.split('-')
  return { ms: Number(ms), c: Number(c), deviceId: rest.join('-') }
}

export function hlcTick(prev: string | undefined, wallMs: number, deviceId: string): string {
  const p = prev ? hlcParse(prev) : { ms: 0, c: 0 }
  return wallMs > p.ms ? hlcEncode(wallMs, 0, deviceId) : hlcEncode(p.ms, p.c + 1, deviceId)
}

export function hlcReceive(local: string | undefined, remote: string, wallMs: number, deviceId: string): string {
  const l = local ? hlcParse(local) : { ms: 0, c: 0 }
  const r = hlcParse(remote)
  const ms = Math.max(l.ms, r.ms, wallMs)
  let c = 0
  if (ms === l.ms && ms === r.ms) c = Math.max(l.c, r.c) + 1
  else if (ms === l.ms) c = l.c + 1
  else if (ms === r.ms) c = r.c + 1
  return hlcEncode(ms, c, deviceId)
}

/** Mask an email address for UI drawers and refusal notices (never expose full address). */
export function maskEmail(value: string): string {
  return value.replace(/([A-Za-z0-9._%+-])([A-Za-z0-9._%+-]*)(@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/g, (_m, first: string, rest: string, domain: string) => {
    if (!rest) return `*${domain}`
    return `${first}***${domain}`
  })
}

/** Return '—' when a count has never been read (null/undefined/NaN), never '0'. */
export function formatWaitingCount(count: number | null | undefined): string {
  if (count == null || !Number.isFinite(count)) return '—'
  return String(Math.trunc(count))
}

/** Convert an ISO timestamp to YYYY-MM-DD in the business's IANA time zone. */
export function localDateKey(iso: string, timeZone = 'UTC'): string {
  const parsed = new Date(iso)
  if (Number.isNaN(parsed.getTime())) return ''
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(parsed)
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  return `${get('year')}-${get('month')}-${get('day')}`
}

export interface ReportCutoffInput {
  day: string
  today: string
  sentAt?: string | null
  cutoffTime: string
  nowTime: string
}

export type ReportCutoffResult =
  | { allowed: true; late: boolean }
  | { allowed: false; reason: 'future' | 'locked' }

/** Lock sent reports after cutoff, allow one late send if unsent, and refuse future days. */
export function checkReportCutoff(input: ReportCutoffInput): ReportCutoffResult {
  if (input.day > input.today) return { allowed: false, reason: 'future' }
  const pastCutoff = input.day < input.today || input.nowTime > input.cutoffTime
  if (input.sentAt) {
    return pastCutoff ? { allowed: false, reason: 'locked' } : { allowed: true, late: false }
  }
  return { allowed: true, late: pastCutoff }
}

export type TransitionTable<S extends string, C extends string> = Partial<Record<S, Partial<Record<C, S>>>>

export type TransitionResult<S extends string> =
  | { ok: true; state: S }
  | { ok: false; code: 409; reason: string }

/** Pure data-driven state-transition guard: rejects illegal moves with 409 and zero side effects. */
export function transitionState<S extends string, C extends string>(
  table: TransitionTable<S, C>,
  from: S,
  command: C,
): TransitionResult<S> {
  const next = table[from]?.[command]
  if (!next) {
    return { ok: false, code: 409, reason: `Cannot run "${command}" from "${from}"` }
  }
  return { ok: true, state: next }
}
