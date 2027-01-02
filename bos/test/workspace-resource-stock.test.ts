// @vitest-environment node
// Operational resource stock & vendor credit watch + strict non-lying `/api/health` dependency contract.
import { describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Keep, Run as SqlRun } from '../workspace/src/server/sql.ts'
import { openWatch, type Telling } from '../workspace/src/server/watch.ts'
import { checkDependencies, classifyDependencyReply, probeDependency } from '../workspace/src/watch/dependency-health.ts'
import {
  decideStockPages,
  evaluateStockItem,
  filterTenantEvaluations,
  formatMinorUnits,
  markStockPageSent,
  parseMinorUnits,
  runStockWatch,
  safeStockText,
  stockKey,
  stockToWatchRaisings,
  type StockAlertState,
  type StockPage,
  type StockReader,
} from '../workspace/src/watch/resource-stock.ts'

const HOUR = 3_600_000
const T0 = Date.UTC(2027, 0, 2, 12, 0, 0)

function memoryAboutKeep(): Pick<Keep, 'beside' | 'big'> {
  const table = new Map<string, string>()
  const run: SqlRun = (sql, ...args) => {
    if (/^\s*SELECT\s+1\s+AS\s+n\b/i.test(sql)) return [{ n: 1 }]
    if (/^\s*SELECT\s+value\s+FROM\s+about\s+WHERE\s+key\s*=\s*\?/i.test(sql)) {
      const val = table.get(String(args[0] ?? ''))
      return val === undefined ? [] : [{ value: val }]
    }
    if (/^\s*INSERT\s+OR\s+REPLACE\s+INTO\s+about\b/i.test(sql)) {
      table.set(String(args[0] ?? ''), String(args[1] ?? ''))
      return []
    }
    return []
  }
  return {
    beside: async <T>(work: (r: SqlRun) => T) => work(run),
    big: undefined,
  }
}

describe('minor-unit parsing, formatting, and redaction', () => {
  it('rounds decimal currency strings DOWN to integer minor units so balances are never overstated', () => {
    expect(parseMinorUnits('0.10')).toBe(10)
    expect(parseMinorUnits('10.999')).toBe(1099)
    expect(parseMinorUnits('12')).toBe(1200)
    expect(parseMinorUnits('3.3')).toBe(330)
    expect(() => parseMinorUnits('-1.00')).toThrow()
    expect(() => parseMinorUnits('abc')).toThrow()
  })

  it('formats positive and negative integer minor units cleanly', () => {
    expect(formatMinorUnits(10)).toBe('$0.10')
    expect(formatMinorUnits(330)).toBe('$3.30')
    expect(formatMinorUnits(-525)).toBe('-$5.25')
    expect(formatMinorUnits(1000, '£')).toBe('£10.00')
    expect(() => formatMinorUnits(1.5)).toThrow()
  })

  it('scrubs IPv4 addresses, emails, bearer headers, and long tokens from stock errors', () => {
    const raw = 'Connect failed 198.51.100.42:8080 for ops@example.test Authorization: Bearer secretTokenValue1234567890'
    const cleaned = safeStockText(raw)
    expect(cleaned).not.toContain('198.51.100.42')
    expect(cleaned).not.toContain('ops@example.test')
    expect(cleaned).not.toContain('secretTokenValue1234567890')
    expect(cleaned).toContain('<address>')
  })
})

describe('operational resource stock evaluation', () => {
  it('evaluates clean pool stock without counting reserved or test-only items, paging only when short', () => {
    const ok = evaluateStockItem({
      id: 'exit-ips',
      tenantId: 'tenant-a',
      kind: 'pool',
      label: ['Exit IP pool', 'Kho IP đầu ra'],
      unit: ['address', 'địa chỉ'],
      clean: 1,
      total: 4,
      reserved: 2,
      testOnly: 1,
      waiting: 1,
      minSpare: 0,
    })
    expect(ok.status).toBe('ok')
    expect(ok.problem).toBeUndefined()

    const deficit = evaluateStockItem({
      id: 'exit-ips',
      tenantId: 'tenant-a',
      kind: 'pool',
      label: ['Exit IP pool', 'Kho IP đầu ra'],
      unit: ['address', 'địa chỉ'],
      clean: 0,
      total: 3,
      reserved: 2,
      testOnly: 1,
      waiting: 1,
      minSpare: 0,
    })
    expect(deficit.status).toBe('short')
    expect(deficit.problem?.level).toBe('now')
    expect(deficit.problem?.title[0]).toContain('1 waiting')
    expect(deficit.problem?.title[0]).toContain('0 addresses clean')

    const headroom = evaluateStockItem({
      id: 'exit-ips',
      tenantId: 'tenant-a',
      kind: 'pool',
      label: ['Exit IP pool', 'Kho IP đầu ra'],
      unit: ['address', 'địa chỉ'],
      clean: 1,
      total: 4,
      waiting: 0,
      minSpare: 2,
    })
    expect(headroom.status).toBe('short')
    expect(headroom.problem?.level).toBe('morning')
    expect(headroom.problem?.title[0]).toContain('1 spare under 2')
  })

  it('evaluates vendor credit against rolling renewals and never begs for a top-up when covered', () => {
    const covered = evaluateStockItem({
      id: 'proxy-vendor',
      tenantId: 'tenant-a',
      kind: 'balance',
      label: ['Proxy vendor credit', 'Số dư nhà cung cấp proxy'],
      balanceCents: 10,
      dueWithinWindowCents: 0,
      windowDays: 7,
      nextRenewalOn: '2027-01-20',
      minLeftCents: 0,
    })
    expect(covered.status).toBe('ok')
    expect(covered.summary[0]).toContain('$0.10 left')

    const short = evaluateStockItem({
      id: 'proxy-vendor',
      tenantId: 'tenant-a',
      kind: 'balance',
      label: ['Proxy vendor credit', 'Số dư nhà cung cấp proxy'],
      balanceCents: 10,
      dueWithinWindowCents: 600,
      windowDays: 7,
      dueOn: '2027-01-05',
      minLeftCents: 0,
    })
    expect(short.status).toBe('short')
    expect(short.problem?.level).toBe('now')
    expect(short.problem?.title[0]).toContain('$5.90 short for renewals by 5 Jan')
  })

  it('supports metered credit balance, fallback monthly tries, and fails loud when unverified', () => {
    const lowBalance = evaluateStockItem({
      id: 'kyc-credits',
      tenantId: 'tenant-a',
      kind: 'quota',
      label: ['KYC credits', 'Tín dụng xác minh'],
      unit: ['check', 'lượt'],
      balanceCents: 198,
      minBalanceCents: 330,
      unitCostCents: 33,
    })
    expect(lowBalance.status).toBe('short')
    expect(lowBalance.problem?.message[0]).toContain('about 6 checks left')

    const fallbackOver = evaluateStockItem({
      id: 'sms-credits',
      tenantId: 'tenant-a',
      kind: 'quota',
      label: ['SMS credits', 'Tín dụng SMS'],
      unit: ['message', 'tin'],
      triesThisMonth: 28,
      maxTries: 25,
      fallbackReason: 'vendor returned 503',
    })
    expect(fallbackOver.status).toBe('short')
    expect(fallbackOver.problem?.title[0]).toContain('28 messages used')

    const unverified = evaluateStockItem({
      id: 'whatsapp-credits',
      tenantId: 'tenant-a',
      kind: 'quota',
      label: ['WhatsApp credits', 'Tín dụng WhatsApp'],
      unit: ['message', 'tin'],
      fallbackReason: 'no API key or usage file',
    })
    expect(unverified.status).toBe('unverified')
    expect(unverified.problem?.title[0]).toContain('Cannot verify WhatsApp credits')
  })
})

describe('multi-tenant isolation, cooldowns, and retry-on-failure', () => {
  it('isolates cooldowns strictly per tenant and retries undelivered pages on the next run', async () => {
    const evalA = evaluateStockItem({
      id: 'exit-ips',
      tenantId: 'alpha',
      kind: 'pool',
      label: ['Exit IP pool', 'Kho IP đầu ra'],
      unit: ['address', 'địa chỉ'],
      clean: 0,
      total: 1,
      waiting: 1,
    })
    const evalB = evaluateStockItem({
      id: 'exit-ips',
      tenantId: 'beta',
      kind: 'pool',
      label: ['Exit IP pool', 'Kho IP đầu ra'],
      unit: ['address', 'địa chỉ'],
      clean: 0,
      total: 1,
      waiting: 1,
    })
    expect(stockKey('alpha', 'exit-ips')).not.toBe(stockKey('beta', 'exit-ips'))

    let state: StockAlertState = { paged: {} }
    state = markStockPageSent(state, evalA.key, T0)

    const due = decideStockPages(state, [evalA, evalB], T0 + HOUR, 6 * HOUR)
    expect(due.map((p) => p.tenantId)).toEqual(['beta'])
    expect(filterTenantEvaluations([evalA, evalB], 'beta').map((e) => e.tenantId)).toEqual(['beta'])
    expect(() => stockKey('', 'exit-ips')).toThrow()

    const sent: StockPage[] = []
    const readers: StockReader[] = [
      {
        id: 'exit-ips',
        tenantId: 'beta',
        kind: 'pool',
        label: ['Exit IP pool', 'Kho IP đầu ra'],
        read: async () => ({
          id: 'exit-ips',
          tenantId: 'beta',
          kind: 'pool',
          label: ['Exit IP pool', 'Kho IP đầu ra'],
          unit: ['address', 'địa chỉ'],
          clean: 0,
          total: 2,
          waiting: 1,
        }),
      },
      {
        id: 'bad-reader',
        tenantId: 'gamma',
        kind: 'balance',
        label: ['Vendor balance', 'Số dư'],
        read: async () => { throw new Error('timeout hitting 198.51.100.9:5432 with api_key=supersecret123456') },
      },
      {
        id: 'spoofed',
        tenantId: 'alpha',
        kind: 'pool',
        label: ['Spoof check', 'Kiểm tra'],
        read: async () => ({
          id: 'spoofed',
          tenantId: 'beta',
          kind: 'pool',
          label: ['Spoof check', 'Kiểm tra'],
          unit: ['slot', 'suất'],
          clean: 5,
          total: 5,
          waiting: 0,
        }),
      },
    ]

    const first = await runStockWatch({
      readers,
      now: T0,
      send: async (page) => {
        if (page.tenantId === 'beta') return false
        sent.push(page)
        return true
      },
    })
    expect(first.failedKeys).toEqual(['beta:exit-ips'])
    expect(first.sentKeys).toContain('gamma:bad-reader')
    expect(first.sentKeys).toContain('alpha:spoofed')
    expect(JSON.stringify(first.evaluations)).not.toContain('198.51.100.9')
    expect(JSON.stringify(first.evaluations)).not.toContain('supersecret123456')

    const second = await runStockWatch({
      readers,
      state: first.state,
      now: T0 + HOUR,
      send: async (page) => {
        sent.push(page)
        return true
      },
    })
    expect(second.sentKeys).toEqual(['beta:exit-ips'])
    expect(second.pages).toHaveLength(1)
  })
})

describe('strict non-lying /api/health dependency contract', () => {
  it('never classifies Redis -NOAUTH or any RESP/protocol/object error as ok: true', () => {
    expect(classifyDependencyReply('+PONG')).toEqual({ ok: true })
    expect(classifyDependencyReply('+OK')).toEqual({ ok: true })
    expect(classifyDependencyReply(true)).toEqual({ ok: true })
    expect(classifyDependencyReply('-NOAUTH')).toEqual({ ok: false, error: '-NOAUTH' })
    expect(classifyDependencyReply('-NOAUTH Authentication required.')).toEqual({ ok: false, error: '-NOAUTH' })
    expect(classifyDependencyReply('-ERR invalid password')).toEqual({ ok: false, error: '-ERR' })
    expect(classifyDependencyReply('-LOADING Redis is loading the dataset')).toEqual({ ok: false, error: '-LOADING' })
    expect(classifyDependencyReply('-CLUSTERDOWN The cluster is down')).toEqual({ ok: false, error: '-CLUSTERDOWN' })
    expect(classifyDependencyReply('-CUSTOM host=198.51.100.1 secret=abc')).toEqual({ ok: false, error: 'protocol_error' })
    expect(classifyDependencyReply({ ok: true, error: '-NOAUTH' })).toEqual({ ok: false, error: '-NOAUTH' })
    expect(classifyDependencyReply({ ok: false, error: 'driver leaked secret host' })).toEqual({ ok: false, error: 'unavailable' })
    expect(classifyDependencyReply(false)).toEqual({ ok: false, error: 'unavailable' })
  })

  it('bounds probe runtime and reports timeout or unavailable without raw driver messages', async () => {
    const timedOut = await probeDependency({
      name: 'redis',
      timeoutMs: 25,
      probe: async (signal) => new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => reject(new Error('aborted')))
      }),
    })
    expect(timedOut.ok).toBe(false)
    expect(timedOut.error).toBe('timeout')

    const boom = await probeDependency({
      name: 'db',
      probe: async () => { throw new Error('ECONNREFUSED postgres://admin:pw@10.0.0.1:5432/prod') },
    })
    expect(boom.ok).toBe(false)
    expect(boom.error).toBe('unavailable')
  })

  it('marks /api/health ok: false on degraded non-critical Redis -NOAUTH and down on critical db failure', async () => {
    const degraded = await checkDependencies({
      startedAtMs: T0 - 5_000,
      release: 'sha-test-1',
      clock: () => T0,
      dependencies: [
        { name: 'db', critical: true, probe: async () => true },
        { name: 'redis', critical: false, probe: async () => '-NOAUTH' },
      ],
    })
    expect(degraded.httpStatus).toBe(503)
    expect(degraded.payload.ok).toBe(false)
    expect(degraded.payload.status).toBe('degraded')
    expect(degraded.payload.dependencies.db?.ok).toBe(true)
    expect(degraded.payload.dependencies.redis).toMatchObject({ ok: false, error: '-NOAUTH' })

    const softDegraded = await checkDependencies({
      startedAtMs: T0 - 5_000,
      degradedHttpStatus: 200,
      clock: () => T0,
      dependencies: [
        { name: 'db', critical: true, probe: async () => true },
        { name: 'redis', critical: false, probe: async () => '-NOAUTH' },
      ],
    })
    expect(softDegraded.httpStatus).toBe(200)
    expect(softDegraded.payload.ok).toBe(false)
    expect(softDegraded.payload.status).toBe('degraded')

    const down = await checkDependencies({
      startedAtMs: T0 - 5_000,
      clock: () => T0,
      dependencies: [
        { name: 'db', critical: true, probe: async () => false },
        { name: 'redis', critical: false, probe: async () => '+PONG' },
      ],
    })
    expect(down.httpStatus).toBe(503)
    expect(down.payload.ok).toBe(false)
    expect(down.payload.status).toBe('down')

    const healthy = await checkDependencies({
      startedAtMs: T0 - 5_000,
      clock: () => T0,
      dependencies: [
        { name: 'db', critical: true, probe: async () => true },
        { name: 'redis', critical: false, probe: async () => '+PONG' },
      ],
    })
    expect(healthy.httpStatus).toBe(200)
    expect(healthy.payload.ok).toBe(true)
    expect(healthy.payload.status).toBe('ok')
  })

  it('wires /api/health and resourceStock into openWatch without hiding -NOAUTH', async () => {
    const box = new Box(memorySource(), bare({}, { id: 'ann', name: 'Ann' }))
    box.patch('house', 'house', { zone: 'UTC' })
    const keep = memoryAboutKeep()
    const told: Telling[] = []
    const stockEval = evaluateStockItem({
      id: 'exit-ips',
      tenantId: 'house-1',
      kind: 'pool',
      label: ['Exit IP pool', 'Kho IP đầu ra'],
      unit: ['address', 'địa chỉ'],
      clean: 0,
      total: 2,
      waiting: 1,
    })

    const now = Date.now()
    const watch = await openWatch({
      keep,
      box,
      vault: { get: async () => null },
      tell: async (one) => { told.push(one) },
      began: now - 10_000,
      release: 'rel-abc123',
      dependencies: [
        { name: 'redis', critical: false, probe: async () => '-NOAUTH Authentication required' },
      ],
      resourceStock: () => [stockEval],
    })

    const res = await watch.handle(new Request('http://team.test/api/health'))
    expect(res).not.toBeNull()
    expect(res!.status).toBe(503)
    expect(res!.headers.get('cache-control')).toBe('no-store')
    expect(res!.headers.get('traceparent')).toMatch(/^00-[0-9a-f]{32}-[0-9a-f]{16}-01$/)
    const body = await res!.json() as { ok: boolean; status: string; release: string; dependencies: Record<string, { ok: boolean; error?: string }> }
    expect(body.ok).toBe(false)
    expect(body.status).toBe('degraded')
    expect(body.release).toBe('rel-abc123')
    expect(body.dependencies.redis).toMatchObject({ ok: false, error: '-NOAUTH' })

    const post = await watch.handle(new Request('http://team.test/api/health', { method: 'POST' }))
    expect(post!.status).toBe(405)

    const head = await watch.handle(new Request('http://team.test/api/health', { method: 'HEAD' }))
    expect(head!.status).toBe(503)

    const raisings = stockToWatchRaisings([stockEval], now)
    expect(raisings.has('feed.stock.house-1.exit-ips')).toBe(true)

    await watch.round(now)
    const shown = await watch.shown(now)
    expect(shown.wrong.map((w) => w.id)).toContain('feed.stock.house-1.exit-ips')
  })
})
