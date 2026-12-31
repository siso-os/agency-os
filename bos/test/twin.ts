// origin: siso build. Lightweight offline integration twin harness for bos/test: simulates third-party HTTP/service endpoints
// with zero network egress, deterministic accelerated clock, fault injection, request logs, and provenance checks.

export type ProvenanceKind = 'captured' | 'reconstructed' | 'assumed'
export interface TwinProvenance {
  readonly ref: string
  readonly kind: ProvenanceKind
  readonly note?: string
}

export interface TwinRouteReply {
  readonly status: number
  readonly body: unknown
  readonly headers?: Readonly<Record<string, string>>
}

export interface TwinRoute<S> {
  readonly method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  readonly path: RegExp
  readonly provenance: TwinProvenance
  readonly handle: (ctx: { state: S; url: URL; body: unknown; faults: ReadonlySet<string>; now: number }) => TwinRouteReply | undefined
}

export interface TwinDef<S> {
  readonly name: string
  readonly initial: () => S
  readonly routes: readonly TwinRoute<S>[]
}

export interface TwinScenario {
  readonly id: string
  readonly faults?: readonly string[]
}

export interface TwinRequestLog {
  readonly method: string
  readonly url: string
  readonly status: number
  readonly at: number
  readonly faulted: boolean
}

export interface TwinClock {
  now: () => number
  advance: (ms: number) => void
}

/** Deterministic controllable clock for offline integration tests. */
export function twinClock(start = Date.parse('2026-04-01T00:00:00Z')): TwinClock {
  let current = start
  return {
    now: () => current,
    advance: (ms: number) => {
      if (!Number.isFinite(ms) || ms < 0) throw new RangeError('twinClock.advance requires a non-negative finite duration')
      current += ms
    },
  }
}

/** Validate that every route declares non-empty provenance metadata. */
export function checkProvenance<S>(def: TwinDef<S>): string[] {
  const issues: string[] = []
  def.routes.forEach((route, i) => {
    if (!route.provenance.ref.trim()) issues.push(`routes[${i}]: missing provenance.ref`)
    if (!['captured', 'reconstructed', 'assumed'].includes(route.provenance.kind)) issues.push(`routes[${i}]: invalid provenance.kind`)
  })
  return issues
}

/** Start an in-memory offline twin; unmatched requests fail with 599 instead of ever touching the network. */
export function startTwin<S>(def: TwinDef<S>, scenario: TwinScenario = { id: 'default' }, clock: TwinClock = twinClock()) {
  const state = def.initial()
  const faults = new Set(scenario.faults ?? [])
  const log: TwinRequestLog[] = []
  const usedProvenance = new Set<string>()

  const fetchImpl = async (input: string | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === 'string' ? new URL(input) : input
    const method = (init?.method ?? 'GET').toUpperCase()
    const rawBody = typeof init?.body === 'string' ? init.body : undefined
    let body: unknown = undefined
    if (rawBody) { try { body = JSON.parse(rawBody) } catch { body = rawBody } }
    for (const route of def.routes) {
      if (route.method !== method || !route.path.test(url.pathname)) continue
      const reply = route.handle({ state, url, body, faults, now: clock.now() })
      if (!reply) continue
      usedProvenance.add(`${route.provenance.kind}:${route.provenance.ref}`)
      log.push({ method, url: url.toString(), status: reply.status, at: clock.now(), faulted: faults.size > 0 && reply.status >= 400 })
      return new Response(typeof reply.body === 'string' ? reply.body : JSON.stringify(reply.body), {
        status: reply.status,
        headers: { 'content-type': 'application/json', ...(reply.headers ?? {}) },
      })
    }
    log.push({ method, url: url.toString(), status: 599, at: clock.now(), faulted: true })
    throw new Error(`TWIN_UNMATCHED_REQUEST:${method} ${url.pathname}`)
  }

  return {
    state,
    clock,
    log,
    fetch: fetchImpl,
    provenanceUsed: () => [...usedProvenance],
  }
}
