// origin: siso build. Strict dependency health check contract for `/api/health`.
// Never reports `ok: true` when a dependency returns an auth error (`-NOAUTH`), RESP protocol error,
// structured `{ ok: false }` / `{ error }` reply, thrown error, or timeout. Pure, time-boxed, and redacted.

export type DependencyProbe = (signal: AbortSignal) => Promise<unknown>

export interface DependencySpec {
  readonly name: string
  /** Critical dependencies drive `status: 'down'` when failing; non-critical ones drive `status: 'degraded'`. Defaults to `true`. */
  readonly critical?: boolean
  /** Per-probe timeout in milliseconds. Defaults to `1500`. */
  readonly timeoutMs?: number
  readonly probe: DependencyProbe
}

export interface DependencyProbeResult {
  readonly ok: boolean
  readonly latencyMs: number
  readonly error?: string
}

export type HealthStatus = 'ok' | 'degraded' | 'down'

export interface StrictHealthPayload {
  /** Strictly `true` only when every dependency reports `ok: true`. Never `true` on `-NOAUTH` or protocol errors. */
  readonly ok: boolean
  readonly schema: 'health/1'
  readonly status: HealthStatus
  readonly uptimeMs: number
  readonly checkedAt: number
  readonly dependencies: Record<string, DependencyProbeResult>
  readonly release?: string
}

export interface StrictHealthCheckOptions {
  readonly dependencies: readonly DependencySpec[]
  readonly startedAtMs: number
  readonly release?: string
  /** HTTP status when `status === 'degraded'`. Defaults to `503` so blind uptime probes cannot treat auth errors as healthy. */
  readonly degradedHttpStatus?: 200 | 503
  readonly clock?: () => number
}

export interface StrictHealthCheckOutcome {
  readonly httpStatus: 200 | 503
  readonly payload: StrictHealthPayload
}

const DEFAULT_TIMEOUT_MS = 1500
const TIMEOUT_SIGNAL = 'dependency-probe-timeout'

const RESP_ERROR_MARKERS = [
  '-NOAUTH',
  '-ERR',
  '-LOADING',
  '-READONLY',
  '-BUSY',
  '-CLUSTERDOWN',
  '-WRONGTYPE',
  '-MOVED',
  '-ASK',
  '-EXECABORT',
] as const

const SAFE_ERROR_CODES = new Set<string>([
  ...RESP_ERROR_MARKERS,
  'timeout',
  'unavailable',
  'protocol_error',
  'auth_error',
  'unhealthy',
])

const VALID_DEP_NAME = /^[a-z][a-z0-9_-]{0,47}$/

function classifyErrorString(value: string): string {
  const trimmed = value.trim()
  if (!trimmed) return 'unavailable'
  for (const marker of RESP_ERROR_MARKERS) {
    if (trimmed === marker || trimmed.startsWith(`${marker} `) || trimmed.startsWith(`${marker}\r`) || trimmed.startsWith(`${marker}\n`)) {
      return marker
    }
  }
  if (trimmed.startsWith('-')) return 'protocol_error'
  if (SAFE_ERROR_CODES.has(trimmed)) return trimmed
  return 'unavailable'
}

/**
 * Classifies a raw dependency probe reply without leaking driver messages, hosts, or credentials.
 * Invariant: any RESP error line (`-NOAUTH`, `-ERR`, `-*`), `{ ok: false }`, non-empty `{ error }`, or `false`
 * ALWAYS classifies as `{ ok: false }`.
 */
export function classifyDependencyReply(reply: unknown): { ok: boolean; error?: string } {
  if (reply === false) return { ok: false, error: 'unavailable' }
  if (typeof reply === 'string') {
    const trimmed = reply.trim()
    if (trimmed.startsWith('-')) {
      return { ok: false, error: classifyErrorString(trimmed) }
    }
    return { ok: true }
  }
  if (reply && typeof reply === 'object' && !Array.isArray(reply)) {
    const record = reply as Record<string, unknown>
    if (record.ok === false) {
      const code = typeof record.error === 'string' ? classifyErrorString(record.error) : 'unavailable'
      return { ok: false, error: code }
    }
    if (typeof record.error === 'string' && record.error.trim().length > 0) {
      return { ok: false, error: classifyErrorString(record.error) }
    }
    if (record.error !== undefined && record.error !== null && record.error !== false && record.error !== '') {
      return { ok: false, error: 'unavailable' }
    }
  }
  return { ok: true }
}

/** Runs one dependency probe with a hard timeout and strict non-lying reply classification. */
export async function probeDependency(spec: DependencySpec, clock: () => number = Date.now): Promise<DependencyProbeResult> {
  const timeoutMs = spec.timeoutMs !== undefined && Number.isFinite(spec.timeoutMs) && spec.timeoutMs > 0
    ? Math.floor(spec.timeoutMs)
    : DEFAULT_TIMEOUT_MS
  const started = clock()
  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort()
      reject(new Error(TIMEOUT_SIGNAL))
    }, timeoutMs)
  })
  try {
    const reply = await Promise.race([Promise.resolve().then(() => spec.probe(controller.signal)), deadline])
    const verdict = classifyDependencyReply(reply)
    const latencyMs = Math.max(0, Math.round(clock() - started))
    return verdict.ok
      ? { ok: true, latencyMs }
      : { ok: false, latencyMs, error: verdict.error ?? 'unavailable' }
  } catch (error) {
    const latencyMs = Math.max(0, Math.round(clock() - started))
    const code = error instanceof Error && error.message === TIMEOUT_SIGNAL ? 'timeout' : 'unavailable'
    return { ok: false, latencyMs, error: code }
  } finally {
    if (timer !== undefined) clearTimeout(timer)
    controller.abort()
  }
}

/**
 * Evaluates all configured dependencies in parallel and builds a strict `health/1` response.
 * Any failing dependency forces `payload.ok === false` (never reports green while degraded or down).
 */
export async function checkDependencies({
  dependencies,
  startedAtMs,
  release,
  degradedHttpStatus = 503,
  clock = Date.now,
}: StrictHealthCheckOptions): Promise<StrictHealthCheckOutcome> {
  const seen = new Set<string>()
  for (const spec of dependencies) {
    if (!VALID_DEP_NAME.test(spec.name)) throw new Error(`Invalid dependency name: ${spec.name}`)
    if (seen.has(spec.name)) throw new Error(`Duplicate dependency name: ${spec.name}`)
    seen.add(spec.name)
  }

  const settled = await Promise.all(
    dependencies.map(async (spec) => ({
      spec,
      result: await probeDependency(spec, clock),
    })),
  )

  const results: Record<string, DependencyProbeResult> = {}
  let criticalDown = false
  let anyDown = false
  for (const { spec, result } of settled) {
    results[spec.name] = result
    if (!result.ok) {
      anyDown = true
      if (spec.critical ?? true) criticalDown = true
    }
  }

  const status: HealthStatus = criticalDown ? 'down' : anyDown ? 'degraded' : 'ok'
  const checkedAt = clock()
  const payload: StrictHealthPayload = {
    ok: status === 'ok',
    schema: 'health/1',
    status,
    uptimeMs: Math.max(0, Math.floor(checkedAt - startedAtMs)),
    checkedAt,
    dependencies: results,
    ...(release !== undefined ? { release } : {}),
  }
  const httpStatus: 200 | 503 = status === 'ok' ? 200 : status === 'down' ? 503 : degradedHttpStatus
  return { httpStatus, payload }
}
