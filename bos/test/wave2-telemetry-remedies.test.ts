// @vitest-environment jsdom
// Proof suite for Wave 2 W2-PR05: zero-cost BOS server telemetry (p50/p95/p99, slow-SQL > 100ms,
// W3C traceparent, zero-PII hear-users), /healthz & /api/ops/metrics via watch.ts, and watch.tsx remedies.
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { setLocale, ToastProvider } from '@siso-blocks/ui'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Source } from '../workspace/src/base/model.ts'
import type { Run } from '../workspace/src/runs/names.ts'
import type { Keep, Run as SqlRun } from '../workspace/src/server/sql.ts'
import {
  createTelemetry,
  instrumentRun,
  LatencyRing,
  METRICS_SCHEMA,
  mintTraceparent,
  normalizeRouteGroup,
  normalizeSql,
  parseTraceparent,
  resolveTraceparent,
  sanitizeAgentFaultReport,
  sanitizeHearUsersFault,
} from '../workspace/src/server/telemetry.ts'
import { openWatch, type Telling } from '../workspace/src/server/watch.ts'
import type { Watching } from '../workspace/src/watch/names.ts'
import { ALARM_REMEDIES, MENDER_LABELS, remediesForWatch, WAIT_LABELS } from '../workspace/src/watch/remedies.ts'
import Watch from '../workspace/src/watch/watch.tsx'

/** Lightweight in-memory Keep['beside'] adapter implementing the `about` table for watch.ts tests in jsdom. */
function memoryAboutKeep(): Pick<Keep, 'beside' | 'big'> {
  const about = new Map<string, string>()
  const run: SqlRun = (sql, ...args) => {
    if (/^\s*SELECT\s+1\s+AS\s+n\b/i.test(sql)) return [{ n: 1 }]
    if (/^\s*SELECT\s+value\s+FROM\s+about\s+WHERE\s+key\s*=\s*\?/i.test(sql)) {
      const val = about.get(String(args[0] ?? ''))
      return val === undefined ? [] : [{ value: val }]
    }
    if (/^\s*INSERT\s+OR\s+REPLACE\s+INTO\s+about\b/i.test(sql)) {
      about.set(String(args[0] ?? ''), String(args[1] ?? ''))
      return []
    }
    return []
  }
  return { beside: async (work) => work(run) }
}

describe('bounded latency ring buffer & percentiles', () => {
  it('computes exact p50, p95, p99 and bounds memory over continuous wrap-around', () => {
    const ring = new LatencyRing(100)
    expect(ring.percentiles()).toEqual({ p50: 0, p95: 0, p99: 0 })

    // Push 1..100ms in reverse order to verify numeric sorting
    for (let ms = 100; ms >= 1; ms--) ring.push(ms)
    expect(ring.count).toBe(100)
    expect(ring.percentiles()).toEqual({ p50: 50, p95: 95, p99: 99 })

    // Overwrite the full ring with 500 samples in 201..300ms (simulating 24/7 operation)
    for (let i = 0; i < 400; i++) ring.push(999)
    for (let ms = 201; ms <= 300; ms++) ring.push(ms)
    expect(ring.count).toBe(100)
    expect(ring.percentiles()).toEqual({ p50: 250, p95: 295, p99: 299 })
  })

  it('tracks per-route-group and overall percentiles with bounded route cardinality', () => {
    const telemetry = createTelemetry({ began: 1_000, maxSamples: 64, maxRouteGroups: 3, now: () => 6_000 })
    for (let i = 1; i <= 20; i++) telemetry.recordRequest(`/api/orders/${1000 + i}?token=abc`, i * 10, i === 20 ? 500 : 200)
    telemetry.recordRequest('/in/beat/super-secret-beat-key-123456', 12, 204)
    telemetry.recordRequest('/api/watch', 5, 200)
    // Exceeds maxRouteGroups -> safely folded into 'other'
    telemetry.recordRequest('/api/extra-one', 40, 200)
    telemetry.recordRequest('/api/extra-two', 60, 200)

    const snap = telemetry.snapshot(6_000)
    expect(snap.schema).toBe(METRICS_SCHEMA)
    expect(snap.uptimeMs).toBe(5_000)
    expect(snap.requests.total).toBe(24)
    expect(snap.requests.errors).toBe(1)
    expect(Object.keys(snap.requests.byRoute)).toEqual(['/api/orders/:id', '/api/watch', '/in/beat/:key', 'other'])
    expect(snap.requests.byRoute['/api/orders/:id']!.latencyMs).toEqual({ p50: 100, p95: 190, p99: 200 })
    expect(JSON.stringify(snap)).not.toContain('super-secret-beat-key-123456')
    expect(JSON.stringify(snap)).not.toContain('token=abc')
    expect(normalizeRouteGroup('/o/customer-link-998877?email=a@b.test')).toBe('/o/:key')
  })
})

describe('slow-SQL > 100ms recording & strict bind/PII scrubbing', () => {
  it('ignores fast queries <= 100ms and scrubs all literals, bind values, emails, phones, and secrets', () => {
    const plantedSecret = ['top', 'secret', 'vault', 'val', '884422'].join('-')
    const plantedEmail = 'customer.private@example.test'
    const plantedPhone = '+1-202-555-0199'
    const plantedToken = ['tok', 'live', 'a1b2c3d4e5f6g7h8i9j0'].join('_')

    const telemetry = createTelemetry({
      began: 1_000,
      slowSqlThresholdMs: 100,
      maxSlowQueries: 4,
      knownSecrets: () => [plantedSecret],
    })

    // Under/at threshold: must NOT be recorded
    expect(telemetry.recordSql('SELECT 1', 15)).toBe(false)
    expect(telemetry.recordSql('SELECT 1', 100)).toBe(false)

    // Over threshold with planted PII/secrets embedded in SQL literals and comments
    const dirtySql = `SELECT id FROM customers -- ${plantedEmail} ${plantedPhone}\nWHERE email = '${plantedEmail}' AND phone = '${plantedPhone}' AND note = '${plantedSecret}' AND id IN (101, 102, 103) AND auth = '${plantedToken}'`
    expect(telemetry.recordSql(dirtySql, 142.678, '/api/customers/42', 5_000)).toBe(true)

    // Instrument a runner that receives sensitive bind parameters: bind values must NEVER reach telemetry
    const bindSecret = ['bind', 'param', 'never', 'logged', '998877'].join('-')
    const fakeRun = (sql: string, ..._args: unknown[]) => {
      const start = performance.now()
      while (performance.now() - start < 2) { /* tiny busy wait for deterministic >1ms test */ }
      return [{ sql }]
    }
    const tightTelemetry = createTelemetry({ slowSqlThresholdMs: 1, knownSecrets: () => [plantedSecret] })
    const timed = instrumentRun(fakeRun, tightTelemetry, '/api/orders/99')
    timed('SELECT value FROM items WHERE id = ? AND email = ?', bindSecret, plantedEmail)

    const snap = telemetry.snapshot(10_000)
    const serialized = JSON.stringify(snap)
    expect(snap.slowSqlCount).toBe(1)
    expect(snap.slowQueries).toHaveLength(1)
    expect(snap.slowQueries[0]!.durationMs).toBe(142.68)
    expect(snap.slowQueries[0]!.route).toBe('/api/customers/:id')
    expect(snap.slowQueries[0]!.sql).toContain('IN (?)')
    expect(serialized).not.toContain(plantedSecret)
    expect(serialized).not.toContain(plantedEmail)
    expect(serialized).not.toContain(plantedPhone)
    expect(serialized).not.toContain(plantedToken)

    const tightSerialized = JSON.stringify(tightTelemetry.snapshot())
    expect(tightSerialized).not.toContain(bindSecret)
    expect(tightSerialized).not.toContain(plantedEmail)

    // Verify normalizeSql strips double-quoted PII literals too
    const cleanedDouble = normalizeSql(`SELECT * FROM users WHERE email = "${plantedEmail}" AND token = "${plantedSecret}"`, [plantedSecret])
    expect(cleanedDouble).not.toContain(plantedEmail)
    expect(cleanedDouble).not.toContain(plantedSecret)
  })
})

describe('W3C traceparent parsing, propagation & minting', () => {
  it('mints valid 00-<32hex>-<16hex>-01 headers and propagates inbound trace IDs with a new span', () => {
    const minted = mintTraceparent()
    expect(minted.raw).toMatch(/^00-[0-9a-f]{32}-[0-9a-f]{16}-01$/)
    expect(parseTraceparent(minted.raw)).toEqual(minted)

    // Rejects invalid W3C traceparents (all-zero traceId, all-zero parentId, version ff, malformed)
    expect(parseTraceparent('00-00000000000000000000000000000000-1111111111111111-01')).toBeNull()
    expect(parseTraceparent('00-4bf92f3577b34da6a3ce929d0e0e4736-0000000000000000-01')).toBeNull()
    expect(parseTraceparent('ff-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01')).toBeNull()
    expect(parseTraceparent('not-a-traceparent')).toBeNull()

    // Propagates inbound valid traceId while minting a new spanId
    const inbound = '00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01'
    const req = new Request('http://team.test/api/watch', { headers: { traceparent: inbound } })
    const resolved = resolveTraceparent(req)
    expect(resolved.propagated).toBe(true)
    expect(resolved.traceId).toBe('4bf92f3577b34da6a3ce929d0e0e4736')
    expect(resolved.incomingParentId).toBe('00f067aa0ba902b7')
    expect(resolved.parentId).not.toBe('00f067aa0ba902b7')
    expect(resolved.raw).toMatch(/^00-4bf92f3577b34da6a3ce929d0e0e4736-[0-9a-f]{16}-01$/)

    // Mints a fresh traceId when missing or invalid
    const fresh = resolveTraceparent(new Request('http://team.test/api/watch', { headers: { traceparent: 'bad' } }))
    expect(fresh.propagated).toBe(false)
    expect(fresh.raw).toMatch(/^00-[0-9a-f]{32}-[0-9a-f]{16}-01$/)
  })
})

describe('zero-PII hear-users fault sanitizer', () => {
  it('strips visitor_words, Authorization/Cookie headers, emails, phone numbers, and tokens from agent fault reports', () => {
    const secret = ['my', 'private', 'bearer', '99887766'].join('-')
    const rawReport = {
      id: 'snag.checkout-500',
      source: 'visitor' as const,
      kind: 'customers',
      page: '/o/secret-customer-order-id?email=buyer@example.test',
      summary: `Checkout failed for buyer@example.test (+1-202-555-0199) Authorization: Bearer ${secret} visitor_words="Please ship to my house at 12 Oak St"`,
      visitor_words: 'I tried paying with my personal card and my phone is +84 90 123 4567',
      visitorWords: 'Customer typed private message here',
      words: 'Raw user note',
      headers: {
        authorization: `Bearer ${secret}`,
        cookie: 'session=super-secret-cookie-value',
      },
      authorization: `Bearer ${secret}`,
      cookie: 'session=super-secret-cookie-value',
      traceId: '4bf92f3577b34da6a3ce929d0e0e4736',
      at: 1_700_000_000_000,
    }

    const sanitized = sanitizeAgentFaultReport(rawReport, [secret])
    const json = JSON.stringify(sanitized)

    expect(sanitized.id).toBe('snag.checkout-500')
    expect(sanitized.source).toBe('visitor')
    expect(sanitized.page).toBe('/o/:key')
    expect(sanitized.traceId).toBe('4bf92f3577b34da6a3ce929d0e0e4736')
    expect('visitor_words' in sanitized).toBe(false)
    expect('visitorWords' in sanitized).toBe(false)
    expect('headers' in sanitized).toBe(false)
    expect(json).not.toContain('visitor_words')
    expect(json).not.toContain('personal card')
    expect(json).not.toContain('Customer typed private message')
    expect(json).not.toContain('Raw user note')
    expect(json).not.toContain('buyer@example.test')
    expect(json).not.toContain('555-0199')
    expect(json).not.toContain('90 123 4567')
    expect(json).not.toContain(secret)
    expect(json).not.toContain('super-secret-cookie-value')
    expect(json).not.toContain('secret-customer-order-id')

    // Direct sanitizeHearUsersFault produces identical safe output
    expect(sanitizeHearUsersFault(rawReport, [secret])).toEqual(sanitized)
  })
})

describe('watch.ts HTTP routes (/healthz, /api/ops/metrics) & wrapFetch telemetry', () => {
  it('enforces auth on /api/ops/metrics, serves /healthz, attaches traceparent, and strips all PII/bind values', async () => {
    const box = new Box(memorySource(), bare({}, { id: 'ann', name: 'Ann' }))
    box.patch('house', 'house', { zone: 'UTC' })
    const keep = memoryAboutKeep()
    const told: Telling[] = []
    const opsToken = ['ops', 'metrics', 'proof', 'token', '776655'].join('-')
    const now = Date.now()

    const watch = await openWatch({
      keep,
      box,
      vault: { get: async () => null },
      tell: async (one) => { told.push(one) },
      began: now - 5_000,
      opsAuth: {
        opsToken,
        isOwner: (req) => req.headers.get('x-test-role') === 'owner',
        isAuthenticated: (req) => req.headers.has('x-test-role'),
      },
    })

    // Unauthenticated request to /api/ops/metrics MUST fail closed with 401
      const unauth = await watch.handle(new Request('http://team.test/api/ops/metrics'))
      expect(unauth).not.toBeNull()
      expect(unauth!.status).toBe(401)
      expect(unauth!.headers.get('traceparent')).toMatch(/^00-[0-9a-f]{32}-[0-9a-f]{16}-01$/)
      expect(await unauth!.json()).toEqual({ error: 'Authentication required' })

      // Authenticated non-owner MUST receive 403
      const nonOwner = await watch.handle(new Request('http://team.test/api/ops/metrics', { headers: { 'x-test-role': 'member' } }))
      expect(nonOwner!.status).toBe(403)
      expect(await nonOwner!.json()).toEqual({ error: 'Owner access required' })

      // /healthz returns 200 ok with valid traceparent and zero internal business fields
      const inboundTrace = '00-abcdef0123456789abcdef0123456789-1234567890abcdef-01'
      const healthz = await watch.handle(new Request('http://team.test/healthz', { headers: { traceparent: inboundTrace } }))
      expect(healthz!.status).toBe(200)
      expect(healthz!.headers.get('traceparent')).toMatch(/^00-abcdef0123456789abcdef0123456789-[0-9a-f]{16}-01$/)
      const healthBody = await healthz!.json() as { ok: boolean; schema: string; uptimeMs: number }
      expect(healthBody.ok).toBe(true)
      expect(healthBody.schema).toBe('healthz/1')
      expect(healthBody.uptimeMs).toBeGreaterThanOrEqual(0)

      // Wrap a real fetch handler with watch.wrapFetch to verify latency tracking, 5xx fault recording, and traceparent
      let sawHeader: string | null = null
      const wrapped = watch.wrapFetch(async (req) => {
        sawHeader = req.headers.get('traceparent')
        const url = new URL(req.url)
        if (url.pathname === '/api/boom') return new Response(JSON.stringify({ why: 'fail' }), { status: 500 })
        return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'content-type': 'application/json' } })
      })

      const okRes = await wrapped(new Request('http://team.test/api/orders/12345'))
      expect(okRes.status).toBe(200)
      expect(sawHeader).toMatch(/^00-[0-9a-f]{32}-[0-9a-f]{16}-01$/)
      expect(okRes.headers.get('traceparent')).toBe(sawHeader)

      const boomRes = await wrapped(new Request('http://team.test/api/boom', { headers: { authorization: 'Bearer hidden-header-secret-999' } }))
      expect(boomRes.status).toBe(500)
      expect(boomRes.headers.get('traceparent')).toMatch(/^00-[0-9a-f]{32}-[0-9a-f]{16}-01$/)

      // Record a slow SQL and a noisy fault with visitor_words & PII
      watch.telemetry.recordSql("SELECT * FROM rows WHERE email = 'leak@example.test' AND code = 42", 185, '/api/orders/12345')
      watch.recordFault({
        id: 'visitor.report',
        source: 'visitor',
        kind: 'customers',
        page: '/o/order-secret-abc?email=leak@example.test',
        summary: 'Form failed for leak@example.test +1-202-555-0199',
        visitor_words: 'NEVER_EXPOSE_VISITOR_WORDS',
      })
      await watch.job({ id: 'lists', name: ['Lists', 'Danh sách'], how: 'failed' }, now)

      // Authorized owner request to /api/ops/metrics via bearer opsToken returns deterministic schema
      const metricsRes = await wrapped(new Request('http://team.test/api/ops/metrics', {
        headers: { authorization: `Bearer ${opsToken}`, traceparent: inboundTrace },
      }))
      expect(metricsRes.status).toBe(200)
      expect(metricsRes.headers.get('traceparent')).toMatch(/^00-abcdef0123456789abcdef0123456789-[0-9a-f]{16}-01$/)

      const metrics = await metricsRes.json() as {
        schema: string
        uptimeMs: number
        requests: { total: number; errors: number; byRoute: Record<string, unknown> }
        latencyMs: { p50: number; p95: number; p99: number }
        slowSqlCount: number
        slowQueries: { sql: string; durationMs: number }[]
        faults: { id: string; summary: string }[]
      }
      const rawJson = JSON.stringify(metrics)

      expect(metrics.schema).toBe('ops.metrics/1')
      expect(metrics.uptimeMs).toBeGreaterThanOrEqual(0)
      expect(metrics.requests.total).toBeGreaterThanOrEqual(5)
      expect(metrics.requests.errors).toBeGreaterThanOrEqual(1)
      expect(metrics.requests.byRoute['/api/orders/:id']).toBeDefined()
      expect(metrics.latencyMs.p50).toBeGreaterThanOrEqual(0)
      expect(metrics.latencyMs.p95).toBeGreaterThanOrEqual(metrics.latencyMs.p50)
      expect(metrics.latencyMs.p99).toBeGreaterThanOrEqual(metrics.latencyMs.p95)
      expect(metrics.slowSqlCount).toBe(1)
      expect(metrics.slowQueries).toHaveLength(1)
      expect(metrics.faults.map((f) => f.id)).toEqual(expect.arrayContaining(['http.500', 'visitor.report', 'job.lists']))

      // Assert zero PII / bind values / headers / visitor_words in metrics JSON
      expect(rawJson).not.toContain('leak@example.test')
      expect(rawJson).not.toContain('555-0199')
      expect(rawJson).not.toContain('NEVER_EXPOSE_VISITOR_WORDS')
      expect(rawJson).not.toContain('hidden-header-secret-999')
      expect(rawJson).not.toContain(opsToken)
      expect(rawJson).not.toContain('order-secret-abc')
  })
})

describe('watch.tsx actionable remedies rendering from remedies.ts', () => {
  const MINUTE = 60_000
  let at: HTMLElement
  let root: ReturnType<typeof createRoot>

  beforeEach(() => {
    setLocale('en')
    sessionStorage.clear()
    at = document.body.appendChild(document.createElement('div'))
    root = createRoot(at)
  })

  afterEach(async () => {
    await act(async () => { root.unmount() })
    at.remove()
  })

  const makeBox = (lang: 'en' | 'vi', more: Partial<Source> = {}) => {
    const held = bare({}, { id: 'ann', name: 'Ann' })
    held.house![0]!.lang = lang
    return new Box(Object.assign(memorySource(), more) as Source, held)
  }
  const makeWatching = (part: Partial<Watching> = {}): Watching => ({
    now: Date.now(),
    looked: Date.now() - 2 * MINUTE,
    wrong: [],
    things: [],
    copies: { looked: 0, many: 0 },
    outside: { can: true, on: false },
    ...part,
  })
  const makeRun = (id: string, state: Run['state']): Run => ({
    id,
    every: MINUTE,
    state,
    last: Date.now() - MINUTE,
    next: Date.now(),
    took: 5,
  })

  async function renderWatch(lang: 'en' | 'vi', watching: Watching, runs: Run[]) {
    setLocale(lang)
    const none = async () => watching
    await act(async () => {
      root.render(
        h(
          ToastProvider,
          null,
          h(
            BoxContext,
            {
              value: makeBox(lang, {
                watch: { look: none, copy: none, outside: none, try: none, add: none, end: none, seen: none },
                runs: { list: async () => runs, lines: async () => [], now: async () => runs[0]! },
              }),
            },
            h(Watch),
          ),
        ),
      )
    })
  }

  it('collects deduplicated remedies for active alarms, failed jobs, late heartbeats, and backup warnings', () => {
    const active = remediesForWatch({
      wrong: [{ kind: 'customers' }],
      failedJobs: [{ id: 'lists' }],
      lateThings: true,
      copyWrong: 'old',
      offsiteRed: true,
    })
    expect(active.map((r) => r.kind)).toEqual(['customers', 'jobs', 'arrive', 'old', 'backup'])
  })

  it('renders bilingual actionable remedy cards in English and Vietnamese when alarms or checks fail, and none when healthy', async () => {
    // Healthy: no remedy section rendered
    await renderWatch('en', makeWatching(), [makeRun('rules', 'well')])
    expect(at.querySelector('.ws-watch-remedies')).toBeNull()

    const since = Date.now() - 5 * MINUTE
    const failingWatch = makeWatching({
      wrong: [
        {
          id: 'snag.checkout',
          kind: 'customers',
          level: 'now',
          name: ['Customers', 'Khách hàng'],
          line: ['Checkout does not open', 'Trang thanh toán không mở được'],
          page: 'problems',
          since,
          times: 1,
          next: since,
        },
      ],
      things: [{ id: 't1', name: 'Front till', every: 3_600_000, last: since - 7_200_000, late: true, address: 'https://shop.test/in/beat/k1' }],
    })
    const failingRuns = [makeRun('rules', 'well'), makeRun('lists', 'failed')]

    // English rendering
    await renderWatch('en', failingWatch, failingRuns)
    const enSection = at.querySelector('.ws-watch-remedies')
    expect(enSection).not.toBeNull()
    expect(enSection!.textContent).toContain(ALARM_REMEDIES.customers.nextStep[0])
    expect(enSection!.textContent).toContain(ALARM_REMEDIES.jobs.nextStep[0])
    expect(enSection!.textContent).toContain(ALARM_REMEDIES.arrive.nextStep[0])
    expect(enSection!.textContent).toContain(MENDER_LABELS.agent[0])
    expect(enSection!.textContent).toContain(WAIT_LABELS[ALARM_REMEDIES.customers.waitsFor][0])
    expect(enSection!.textContent).not.toContain(ALARM_REMEDIES.customers.waitsFor)

    // Vietnamese rendering
    await renderWatch('vi', failingWatch, failingRuns)
    const viSection = at.querySelector('.ws-watch-remedies')
    expect(viSection).not.toBeNull()
    expect(viSection!.textContent).toContain(ALARM_REMEDIES.customers.nextStep[1])
    expect(viSection!.textContent).toContain(ALARM_REMEDIES.jobs.nextStep[1])
    expect(viSection!.textContent).toContain(ALARM_REMEDIES.arrive.nextStep[1])
    expect(viSection!.textContent).toContain(MENDER_LABELS.agent[1])
    expect(viSection!.textContent).toContain(WAIT_LABELS[ALARM_REMEDIES.customers.waitsFor][1])
  })
})
