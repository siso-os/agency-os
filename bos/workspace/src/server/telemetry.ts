// origin: build. Zero-cost in-process server telemetry: fixed-memory latency percentiles (p50/p95/p99),
// slow-SQL scrubber (>100ms, zero bind values), W3C traceparent parser/minter, and zero-PII hear-users fault summaries.
import { clean, GONE } from '../watch/clean.ts'

export const METRICS_SCHEMA = 'ops.metrics/1' as const
export const DEFAULT_MAX_SAMPLES = 512
export const DEFAULT_MAX_ROUTE_GROUPS = 64
export const DEFAULT_SLOW_SQL_MS = 100
export const DEFAULT_MAX_SLOW_QUERIES = 32
export const DEFAULT_MAX_FAULTS = 32

export interface TraceContext {
  readonly version: string
  readonly traceId: string
  readonly parentId: string
  readonly traceFlags: string
  readonly sampled: boolean
  readonly raw: string
}

export interface ResolvedTraceContext extends TraceContext {
  readonly incomingParentId?: string
  readonly propagated: boolean
}

export interface Percentiles {
  readonly p50: number
  readonly p95: number
  readonly p99: number
}

export interface RouteMetrics {
  readonly count: number
  readonly errors: number
  readonly latencyMs: Percentiles
}

export interface SlowSqlEntry {
  readonly sql: string
  readonly durationMs: number
  readonly at: number
  readonly route?: string
}

export type FaultSource = 'visitor' | 'server' | 'job' | 'watch'

export interface RawFaultInput {
  id?: string
  source?: FaultSource
  kind?: string
  page?: string
  summary?: string
  error?: unknown
  count?: number
  at?: number
  traceId?: string
  /** Untrusted fields that MUST be stripped and never copied into diagnostics. */
  visitor_words?: unknown
  visitorWords?: unknown
  words?: unknown
  headers?: Record<string, unknown>
  authorization?: unknown
  cookie?: unknown
  [key: string]: unknown
}

export interface HearUsersFaultSummary {
  readonly id: string
  readonly source: FaultSource
  readonly kind: string
  readonly page: string
  readonly summary: string
  readonly count: number
  readonly at: number
  readonly traceId?: string
}

export interface OpsMetricsSnapshot {
  readonly schema: typeof METRICS_SCHEMA
  readonly uptimeMs: number
  readonly requests: {
    readonly total: number
    readonly errors: number
    readonly byRoute: Record<string, RouteMetrics>
  }
  readonly latencyMs: Percentiles
  readonly slowSqlCount: number
  readonly slowQueries: readonly SlowSqlEntry[]
  readonly faults: readonly HearUsersFaultSummary[]
}

export interface TelemetryOptions {
  began?: number
  maxSamples?: number
  maxRouteGroups?: number
  slowSqlThresholdMs?: number
  maxSlowQueries?: number
  maxFaults?: number
  now?: () => number
  knownSecrets?: () => Iterable<string>
}

export interface ServerTelemetry {
  readonly began: number
  readonly slowSqlThresholdMs: number
  recordRequest(pathname: string, durationMs: number, status?: number): void
  recordSql(sql: string, durationMs: number, route?: string, at?: number): boolean
  recordFault(raw: RawFaultInput): HearUsersFaultSummary
  snapshot(now?: number): OpsMetricsSnapshot
  reset(began?: number): void
}

const TRACEPARENT_RE = /^([0-9a-f]{2})-([0-9a-f]{32})-([0-9a-f]{16})-([0-9a-f]{2})$/
const TRACE_ID_RE = /^[0-9a-f]{32}$/
const ALL_ZERO_RE = /^0+$/

function randomHex(byteCount: number): string {
  const bytes = new Uint8Array(byteCount)
  for (let attempt = 0; attempt < 8; attempt++) {
    crypto.getRandomValues(bytes)
    let hex = ''
    for (let i = 0; i < bytes.length; i++) hex += bytes[i]!.toString(16).padStart(2, '0')
    if (!ALL_ZERO_RE.test(hex)) return hex
  }
  return '1'.padStart(byteCount * 2, '0')
}

/** Parses and validates a W3C traceparent header (`00-<32hex>-<16hex>-<2hex>`). */
export function parseTraceparent(header: string | null | undefined): TraceContext | null {
  if (typeof header !== 'string') return null
  const trimmed = header.trim().toLowerCase()
  const match = TRACEPARENT_RE.exec(trimmed)
  if (!match) return null
  const [, version, traceId, parentId, traceFlags] = match as unknown as [string, string, string, string, string]
  if (version === 'ff' || ALL_ZERO_RE.test(traceId) || ALL_ZERO_RE.test(parentId)) return null
  const sampled = (Number.parseInt(traceFlags, 16) & 0x01) === 1
  return { version, traceId, parentId, traceFlags, sampled, raw: `${version}-${traceId}-${parentId}-${traceFlags}` }
}

/** Mints a valid W3C traceparent (`00-<32hex>-<16hex>-01`). */
export function mintTraceparent(traceId?: string, sampled = true): TraceContext {
  const validTrace = typeof traceId === 'string' && TRACE_ID_RE.test(traceId.toLowerCase()) && !ALL_ZERO_RE.test(traceId)
    ? traceId.toLowerCase()
    : randomHex(16)
  const parentId = randomHex(8)
  const traceFlags = sampled ? '01' : '00'
  return { version: '00', traceId: validTrace, parentId, traceFlags, sampled, raw: `00-${validTrace}-${parentId}-${traceFlags}` }
}

/** Extracts an inbound W3C traceparent (propagating its traceId with a fresh span) or mints a new one. */
export function resolveTraceparent(input: string | Headers | Request | null | undefined): ResolvedTraceContext {
  const header = typeof input === 'string'
    ? input
    : input && typeof input === 'object' && 'headers' in input
      ? input.headers.get('traceparent')
      : input && typeof input === 'object' && typeof input.get === 'function'
        ? input.get('traceparent')
        : null
  const parsed = parseTraceparent(header)
  if (parsed) {
    const next = mintTraceparent(parsed.traceId, parsed.sampled)
    return { ...next, traceFlags: parsed.traceFlags, raw: `00-${parsed.traceId}-${next.parentId}-${parsed.traceFlags}`, incomingParentId: parsed.parentId, propagated: true }
  }
  return { ...mintTraceparent(undefined, true), propagated: false }
}

const round2 = (value: number): number => Math.round(value * 100) / 100

/** Fixed-memory circular buffer for exact p50/p95/p99 latency computation with zero heap growth. */
export class LatencyRing {
  readonly capacity: number
  private readonly samples: Float64Array
  private cursor = 0
  private size = 0

  constructor(capacity = DEFAULT_MAX_SAMPLES) {
    const safe = Number.isFinite(capacity) ? Math.floor(capacity) : DEFAULT_MAX_SAMPLES
    this.capacity = Math.min(Math.max(safe, 1), 4096)
    this.samples = new Float64Array(this.capacity)
  }

  get count(): number {
    return this.size
  }

  push(durationMs: number): void {
    const cleanMs = Number.isFinite(durationMs) && durationMs > 0 ? durationMs : 0
    this.samples[this.cursor] = cleanMs
    this.cursor = (this.cursor + 1) % this.capacity
    if (this.size < this.capacity) this.size += 1
  }

  percentiles(): Percentiles {
    if (this.size === 0) return { p50: 0, p95: 0, p99: 0 }
    const sorted = new Float64Array(this.size)
    if (this.size < this.capacity) {
      sorted.set(this.samples.subarray(0, this.size))
    } else {
      sorted.set(this.samples)
    }
    sorted.sort()
    const pick = (q: number): number => {
      const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil(q * sorted.length) - 1))
      return round2(sorted[idx]!)
    }
    return { p50: pick(0.5), p95: pick(0.95), p99: pick(0.99) }
  }

  reset(): void {
    this.cursor = 0
    this.size = 0
    this.samples.fill(0)
  }
}

const REDACT_PREFIXES = new Set(['o', 'p', 'r', 'v', 'd', 'k', 't', 'h'])
const INBOUND_KEY_PREFIXES = new Set(['beat', 'hook', 'sheet', 'bank'])
const DYNAMIC_SEGMENT_RE = /^(?:\d+|[0-9a-f]{8,}|[0-9a-f]{8}-[0-9a-f-]{16,}|[\w-]{20,})$/i

/** Maps raw request paths to bounded, low-cardinality route groups with zero tokens/IDs/query params. */
export function normalizeRouteGroup(rawPath: string): string {
  const bare = (rawPath || '/').split(/[?#]/, 1)[0]!.trim()
  if (!bare || bare === '/') return '/'
  const parts = bare.split('/').filter(Boolean)
  if (!parts.length) return '/'
  const [first = '', second = '', third = ''] = parts
  if (first === 'healthz' || (first === 'api' && second === 'healthz')) return '/healthz'
  if (first === 'api' && second === 'alive') return '/api/alive'
  if (first === 'api' && second === 'ops' && third === 'metrics') return '/api/ops/metrics'
  if (first === 'in' && INBOUND_KEY_PREFIXES.has(second) && parts.length >= 3) return `/in/${second}/:key`
  if (REDACT_PREFIXES.has(first) && parts.length >= 2) return `/${first}/:key`
  const capped = parts.slice(0, 3).map((segment, idx) => {
    if (idx >= 1 && (DYNAMIC_SEGMENT_RE.test(segment) || segment.includes('@'))) return ':id'
    return segment.replace(/[^\w.-]/g, '').slice(0, 32) || ':id'
  })
  return `/${capped.join('/')}${parts.length > 3 ? '/:id' : ''}`
}

const SQL_BLOCK_COMMENT_RE = /\/\*[\s\S]*?\*\//g
const SQL_LINE_COMMENT_RE = /--[^\r\n]*/g
const SQL_HEX_LITERAL_RE = /\b[xX]'(?:[0-9a-fA-F]*)'/g
const SQL_SINGLE_QUOTED_RE = /'(?:''|[^'])*'/g
const SQL_DOUBLE_QUOTED_LITERAL_RE = /((?:=|!=|<>|LIKE|ILIKE|VALUES\s*\(|,\s*)\s*)"(?:""|[^"])*"/gi
const SQL_DOUBLE_QUOTED_PII_RE = /"(?:[^"\\]|\\.)*(?:@|\s|\+\d|bearer|token|secret|pass)[^"]*"/gi
const SQL_NUMBER_LITERAL_RE = /(?<![\w$])-?\d+(?:\.\d+)?(?![\w$])/g
const SQL_IN_LIST_RE = /\bIN\s*\(\s*\?(?:\s*,\s*\?)+\s*\)/gi
const EXTRA_PHONE_RE = /(?<![\w:/.-])(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)|\d{2,4})[\s.-]\d{3,4}[\s.-]\d{3,4}(?![\w])/g
const EXTRA_EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi
const EXTRA_HEADER_RE = /\b(x-(?:ops|api|auth)-token|authorization|cookie|set-cookie)\s*[:=]\s*[^\s,;)}\]]+/gi
const VISITOR_WORDS_INLINE_RE = /"?(?:visitor_words|visitorWords)"?\s*[:=]\s*(?:"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|[^,;}\]\r\n]+)/gi

/** Strips all SQL literals, comments, bind values, and any accidental PII/secrets before telemetry storage. */
export function normalizeSql(sql: string, knownSecrets: Iterable<string> = []): string {
  let out = String(sql ?? '')
  out = out.replace(SQL_BLOCK_COMMENT_RE, ' ')
  out = out.replace(SQL_LINE_COMMENT_RE, ' ')
  out = out.replace(SQL_HEX_LITERAL_RE, '?')
  out = out.replace(SQL_SINGLE_QUOTED_RE, '?')
  out = out.replace(SQL_DOUBLE_QUOTED_LITERAL_RE, '$1?')
  out = out.replace(SQL_DOUBLE_QUOTED_PII_RE, '?')
  out = out.replace(SQL_NUMBER_LITERAL_RE, '?')
  out = out.replace(SQL_IN_LIST_RE, 'IN (?)')
  out = out.replace(/\s+/g, ' ').trim()
  out = clean(out, knownSecrets)
  out = out.replace(EXTRA_EMAIL_RE, GONE).replace(EXTRA_PHONE_RE, GONE).replace(EXTRA_HEADER_RE, `$1=${GONE}`)
  return out.slice(0, 240)
}

/** Wraps a SQL runner to measure duration without ever reading or storing bind parameter values. */
export function instrumentRun<TArgs extends unknown[], TResult>(
  run: (sql: string, ...args: TArgs) => TResult,
  telemetry: Pick<ServerTelemetry, 'recordSql'>,
  route?: string,
): (sql: string, ...args: TArgs) => TResult {
  return (sql: string, ...args: TArgs): TResult => {
    const start = performance.now()
    try {
      return run(sql, ...args)
    } finally {
      telemetry.recordSql(sql, performance.now() - start, route)
    }
  }
}

/** Strips visitor_words, Authorization/Cookie headers, emails, phone numbers, and tokens from diagnostic text. */
export function sanitizeHearUsersText(input: unknown, knownSecrets: Iterable<string> = []): string {
  const raw = typeof input === 'string'
    ? input
    : input instanceof Error
      ? `${input.name || 'Error'}: ${input.message || ''}`
      : input === null || input === undefined
        ? ''
        : String(input)
  let out = raw.replace(/[\u0000-\u001f\u007f]+/g, ' ')
  out = out.replace(VISITOR_WORDS_INLINE_RE, '')
  out = clean(out, knownSecrets)
  out = out.replace(EXTRA_HEADER_RE, `$1: ${GONE}`)
  out = out.replace(EXTRA_EMAIL_RE, GONE)
  out = out.replace(EXTRA_PHONE_RE, GONE)
  return out.replace(/\s+/g, ' ').trim().slice(0, 160)
}

const SAFE_TOKEN_RE = /[^a-zA-Z0-9._:-]/g
const VALID_SOURCES = new Set<FaultSource>(['visitor', 'server', 'job', 'watch'])

/**
 * Produces a zero-PII hear-users fault summary safe for ops metrics and agent diagnostics.
 * Explicitly drops `visitor_words`, `visitorWords`, `words`, `headers`, `authorization`, `cookie`, and any raw payloads.
 */
export function sanitizeHearUsersFault(raw: RawFaultInput, knownSecrets: Iterable<string> = [], now = Date.now()): HearUsersFaultSummary {
  const source: FaultSource = raw.source && VALID_SOURCES.has(raw.source) ? raw.source : 'server'
  const id = (typeof raw.id === 'string' ? raw.id.replace(SAFE_TOKEN_RE, '').slice(0, 64) : '') || `${source}.fault`
  const kind = (typeof raw.kind === 'string' ? raw.kind.replace(SAFE_TOKEN_RE, '').slice(0, 40) : '') || 'fault'
  const page = normalizeRouteGroup(typeof raw.page === 'string' ? raw.page : '/')
  const rawSummary = typeof raw.summary === 'string' && raw.summary.trim()
    ? raw.summary
    : raw.error instanceof Error
      ? raw.error.name || 'Error'
      : typeof raw.error === 'string'
        ? raw.error
        : kind
  const summary = sanitizeHearUsersText(rawSummary, knownSecrets) || kind
  const count = Number.isFinite(raw.count) && (raw.count as number) > 0 ? Math.min(Math.floor(raw.count as number), 1_000_000) : 1
  const at = Number.isFinite(raw.at) && (raw.at as number) >= 0 ? Math.floor(raw.at as number) : now
  const traceId = typeof raw.traceId === 'string' && TRACE_ID_RE.test(raw.traceId.toLowerCase()) && !ALL_ZERO_RE.test(raw.traceId)
    ? raw.traceId.toLowerCase()
    : undefined
  return { id, source, kind, page, summary, count, at, ...(traceId ? { traceId } : {}) }
}

/** Alias for sanitizing fault payloads before sharing with automated agents or ops diagnostics. */
export const sanitizeAgentFaultReport = sanitizeHearUsersFault

class CircularList<T> {
  private readonly capacity: number
  private readonly items: (T | undefined)[]
  private cursor = 0
  private size = 0

  constructor(capacity: number) {
    this.capacity = Math.min(Math.max(Math.floor(capacity) || 1, 1), 256)
    this.items = new Array<T | undefined>(this.capacity)
  }

  push(item: T): void {
    this.items[this.cursor] = item
    this.cursor = (this.cursor + 1) % this.capacity
    if (this.size < this.capacity) this.size += 1
  }

  values(): T[] {
    if (this.size === 0) return []
    const out: T[] = []
    const start = this.size < this.capacity ? 0 : this.cursor
    for (let i = 0; i < this.size; i++) {
      const entry = this.items[(start + i) % this.capacity]
      if (entry !== undefined) out.push(entry)
    }
    return out
  }

  clear(): void {
    this.cursor = 0
    this.size = 0
    this.items.fill(undefined)
  }
}

/** Creates a fixed-memory, zero-dependency in-process telemetry collector. */
export function createTelemetry(options: TelemetryOptions = {}): ServerTelemetry {
  const clock = options.now ?? Date.now
  const maxSamples = options.maxSamples ?? DEFAULT_MAX_SAMPLES
  const maxRouteGroups = Math.min(Math.max(Math.floor(options.maxRouteGroups ?? DEFAULT_MAX_ROUTE_GROUPS), 1), 256)
  const slowSqlThresholdMs = Number.isFinite(options.slowSqlThresholdMs) && (options.slowSqlThresholdMs as number) >= 0
    ? (options.slowSqlThresholdMs as number)
    : DEFAULT_SLOW_SQL_MS
  const knownSecrets = options.knownSecrets ?? (() => [])

  let began = options.began ?? clock()
  let totalRequests = 0
  let totalErrors = 0
  let slowSqlCount = 0

  const overallRing = new LatencyRing(maxSamples)
  const routes = new Map<string, { count: number; errors: number; ring: LatencyRing }>()
  const slowQueries = new CircularList<SlowSqlEntry>(options.maxSlowQueries ?? DEFAULT_MAX_SLOW_QUERIES)
  const faults = new CircularList<HearUsersFaultSummary>(options.maxFaults ?? DEFAULT_MAX_FAULTS)

  const bucketFor = (group: string) => {
    const existing = routes.get(group)
    if (existing) return existing
    const key = routes.size < maxRouteGroups ? group : 'other'
    let bucket = routes.get(key)
    if (!bucket) {
      bucket = { count: 0, errors: 0, ring: new LatencyRing(Math.min(maxSamples, 256)) }
      routes.set(key, bucket)
    }
    return bucket
  }

  return {
    get began() { return began },
    get slowSqlThresholdMs() { return slowSqlThresholdMs },

    recordRequest(pathname: string, durationMs: number, status = 200): void {
      const cleanMs = Number.isFinite(durationMs) && durationMs > 0 ? durationMs : 0
      const group = normalizeRouteGroup(pathname)
      const isError = status >= 500
      totalRequests += 1
      if (isError) totalErrors += 1
      overallRing.push(cleanMs)
      const bucket = bucketFor(group)
      bucket.count += 1
      if (isError) bucket.errors += 1
      bucket.ring.push(cleanMs)
    },

    recordSql(sql: string, durationMs: number, route?: string, at = clock()): boolean {
      const cleanMs = Number.isFinite(durationMs) && durationMs > 0 ? durationMs : 0
      if (cleanMs <= slowSqlThresholdMs) return false
      slowSqlCount += 1
      const entry: SlowSqlEntry = {
        sql: normalizeSql(sql, knownSecrets()),
        durationMs: round2(cleanMs),
        at: Math.floor(at),
        ...(route ? { route: normalizeRouteGroup(route) } : {}),
      }
      slowQueries.push(entry)
      return true
    },

    recordFault(raw: RawFaultInput): HearUsersFaultSummary {
      const cleanFault = sanitizeHearUsersFault(raw, knownSecrets(), clock())
      faults.push(cleanFault)
      return cleanFault
    },

    snapshot(now = clock()): OpsMetricsSnapshot {
      const byRoute: Record<string, RouteMetrics> = {}
      for (const group of [...routes.keys()].sort()) {
        const bucket = routes.get(group)!
        byRoute[group] = {
          count: bucket.count,
          errors: bucket.errors,
          latencyMs: bucket.ring.percentiles(),
        }
      }
      return {
        schema: METRICS_SCHEMA,
        uptimeMs: Math.max(0, Math.floor(now - began)),
        requests: {
          total: totalRequests,
          errors: totalErrors,
          byRoute,
        },
        latencyMs: overallRing.percentiles(),
        slowSqlCount,
        slowQueries: slowQueries.values(),
        faults: faults.values(),
      }
    },

    reset(nextBegan = clock()): void {
      began = nextBegan
      totalRequests = 0
      totalErrors = 0
      slowSqlCount = 0
      overallRing.reset()
      routes.clear()
      slowQueries.clear()
      faults.clear()
    },
  }
}
