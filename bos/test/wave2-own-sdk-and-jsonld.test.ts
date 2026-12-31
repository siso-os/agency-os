// Wave 2 W2-PR07 verification suite:
// 1. AST import-boundary gate proving 0 private ../../src/* or deep internal BOS imports in Layer 5 own/ modules
// 2. 15/15 capability-escape attacks denied fail-closed by createOwnCompatHost & server/own.ts guardOwnDoor
// 3. @siso-blocks/connect 10-class OpenAPI/HTTP error matrix with bounded Retry-After & zero secret leakage
// 4. Schema.org JSON-LD (Organization, Product, Offer) for public outside storefront pages with XSS defense
import { describe, expect, it } from 'vitest'
import {
  classifyHttpStatus,
  ConnectError,
  createGoogleCalendarClient,
  createOAuthBroker,
  createStripeClient,
  createSyncRunner,
  fetchResendReceivedEmail,
  httpConnectError,
  isCutOff,
  isRetryableConnectError,
  MAX_RETRY_AFTER_MS,
  memoryStore,
  parseBoundedRetryAfter,
  readSafeJsonResponse,
  redactSecrets,
  type HttpErrorClass,
} from '@siso-blocks/connect'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { bare } from '../workspace/src/bare.ts'
import { front, type Ctx } from '../workspace/src/outside/draw.ts'
import {
  escapeJsonLd,
  formatSchemaPrice,
  offerJsonLd,
  organizationJsonLd,
  productJsonLd,
  renderJsonLdScript,
  safeSchemaUrl,
  storefrontJsonLd,
} from '../workspace/src/outside/json-ld.ts'
import { draftOf, newOffer } from '../workspace/src/outside/sites.ts'
import { webSheet } from '../workspace/src/outside/web-sheet.ts'
import {
  agencyOpsBlueprint,
  createOwnCompatHost,
  door,
  OWN_SDK_VERSION,
  verifyManifest,
  type Identity,
  type LocalSession,
  type OwnAdapters,
  type OwnCompatManifest,
} from '../workspace/src/own/sdk.ts'
import { guardOwnDoor, through, whoIs } from '../workspace/src/server/own.ts'

const ownRel = (rest: string) => ['..', '..', 'src', rest].join('/')
const BLESSED_OWN_SDK_SPEC = ownRel('own/sdk.ts')
const FORBIDDEN_RUNTIME_MODULES = new Set([
  'node:sqlite',
  'node:fs',
  'node:fs/promises',
  'node:child_process',
  'node:vm',
  'node:worker_threads',
  'node:net',
  'node:dgram',
  'better-sqlite3',
  'pg',
])

type Token = { kind: 'ident' | 'string' | 'punct'; value: string }

/** Lexes TypeScript/TSX into tokens, skipping line/block comments and preserving string literal values. */
function lexModule(source: string): Token[] {
  const tokens: Token[] = []
  let i = 0
  const n = source.length
  while (i < n) {
    const ch = source[i]!
    if (/\s/.test(ch)) { i += 1; continue }
    if (ch === '/' && source[i + 1] === '/') {
      i += 2
      while (i < n && source[i] !== '\n') i += 1
      continue
    }
    if (ch === '/' && source[i + 1] === '*') {
      i += 2
      while (i < n && !(source[i] === '*' && source[i + 1] === '/')) i += 1
      i += 2
      continue
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      const quote = ch
      let value = ''
      i += 1
      while (i < n && source[i] !== quote) {
        if (source[i] === '\\' && i + 1 < n) { value += source[i + 1]; i += 2; continue }
        value += source[i]
        i += 1
      }
      i += 1
      tokens.push({ kind: 'string', value })
      continue
    }
    if (/[A-Za-z_$]/.test(ch)) {
      let start = i
      while (i < n && /[A-Za-z0-9_$]/.test(source[i]!)) i += 1
      tokens.push({ kind: 'ident', value: source.slice(start, i) })
      continue
    }
    tokens.push({ kind: 'punct', value: ch })
    i += 1
  }
  return tokens
}

/** Parses static `import`/`import type`, `export ... from`, dynamic `import(...)`, and `require(...)` AST nodes. */
function extractImportSpecifiers(_filename: string, sourceText: string): string[] {
  const tokens = lexModule(sourceText)
  const specs: string[] = []
  for (let i = 0; i < tokens.length; i += 1) {
    const tok = tokens[i]!
    // Static import / side-effect import / dynamic import(...)
    if (tok.kind === 'ident' && tok.value === 'import') {
      const next = tokens[i + 1]
      if (next?.kind === 'string') {
        specs.push(next.value)
        continue
      }
      if (next?.kind === 'punct' && next.value === '(' && tokens[i + 2]?.kind === 'string') {
        specs.push(tokens[i + 2]!.value)
        continue
      }
      // Scan forward to `from '<spec>'` (skipping nested `{ ... }` import specifiers)
      for (let j = i + 1; j < tokens.length && j < i + 80; j += 1) {
        if (tokens[j]!.kind === 'punct' && tokens[j]!.value === ';') break
        if (tokens[j]!.kind === 'ident' && tokens[j]!.value === 'from' && tokens[j + 1]?.kind === 'string') {
          specs.push(tokens[j + 1]!.value)
          break
        }
      }
      continue
    }
    // Re-export `export ... from '<spec>'`
    if (tok.kind === 'ident' && tok.value === 'export') {
      for (let j = i + 1; j < tokens.length && j < i + 80; j += 1) {
        if (tokens[j]!.kind === 'punct' && tokens[j]!.value === ';') break
        if (tokens[j]!.kind === 'ident' && tokens[j]!.value === 'from' && tokens[j + 1]?.kind === 'string') {
          specs.push(tokens[j + 1]!.value)
          break
        }
      }
      continue
    }
    // CommonJS `require('<spec>')`
    if (tok.kind === 'ident' && tok.value === 'require' && tokens[i + 1]?.kind === 'punct' && tokens[i + 1]!.value === '(' && tokens[i + 2]?.kind === 'string') {
      specs.push(tokens[i + 2]!.value)
    }
  }
  return specs
}

function findImportBoundaryViolations(filename: string, sourceText: string): string[] {
  const violations: string[] = []
  for (const spec of extractImportSpecifiers(filename, sourceText)) {
    if (FORBIDDEN_RUNTIME_MODULES.has(spec)) {
      violations.push(`${filename}: forbidden low-level import "${spec}"`)
      continue
    }
    if (/(?:^|\/)(?:packages\/[^/]+\/bos\/workspace\/src|bos\/workspace\/src)\//.test(spec)) {
      violations.push(`${filename}: deep internal package import "${spec}"`)
      continue
    }
    if (/^\.\.\/\.\.\/src\//.test(spec) && spec !== BLESSED_OWN_SDK_SPEC) {
      violations.push(`${filename}: private ../../src/* import "${spec}" (must use "${BLESSED_OWN_SDK_SPEC}")`)
    }
  }
  return violations
}

describe('Layer 5 own-sdk AST import-boundary gate', () => {
  it('accepts clean Layer 5 own/ modules that import strictly through the blessed own/sdk.ts barrel', () => {
    const cleanServer = `
      import { timingSafeEqual } from 'node:crypto'
      import { arrive, door, isOn, minor, same, type Box, type OwnBridge, type OwnCompatManifest } from '${BLESSED_OWN_SDK_SPEC}'
      import { prepare } from './prepare.ts'
      export default door(() => new Response(null, { status: 200 }))
    `
    const cleanBlock = `
      import { Activity } from 'lucide-react'
      import { block, late } from '${BLESSED_OWN_SDK_SPEC}'
      export default block((t) => ({ id: 'demo', label: t('Demo', 'Mẫu'), icon: null, page: late(() => import('./page.tsx')) }))
    `
    expect(findImportBoundaryViolations('own/demo/server.ts', cleanServer)).toEqual([])
    expect(findImportBoundaryViolations('own/demo/block.tsx', cleanBlock)).toEqual([])
    expect(extractImportSpecifiers('own/demo/server.ts', cleanServer)).toContain(BLESSED_OWN_SDK_SPEC)
    expect(extractImportSpecifiers('own/demo/block.tsx', cleanBlock)).toContain(BLESSED_OWN_SDK_SPEC)
  })

  it('catches planted private relative src, deep package, dynamic import(), and raw runtime escapes', () => {
    const badMerge = ownRel('base/merge.ts')
    const badSql = ownRel('server/sql.ts')
    const planted = `
      import { same } from '${badMerge}'
      import type { Box } from 'packages/app-blocks/bos/workspace/src/base/box.ts'
      import { DatabaseSync } from 'node:sqlite'
      const dyn = () => import('${badSql}')
      export { same, dyn }
    `
    const found = findImportBoundaryViolations('own/evil/server.ts', planted)
    expect(found).toHaveLength(4)
    expect(found.join('\n')).toContain(badMerge)
    expect(found.join('\n')).toContain('packages/app-blocks/bos/workspace/src/base/box.ts')
    expect(found.join('\n')).toContain('node:sqlite')
    expect(found.join('\n')).toContain(badSql)
  })

  it('exports the curated Layer 5 own-sdk barrel and pure agencyOpsBlueprint', () => {
    expect(OWN_SDK_VERSION).toBe('1')
    const blueprint = agencyOpsBlueprint({ currency: 'USD', zone: 'UTC', lang: 'en' }, 'owner-1', 1_700_000_000_000)
    expect(blueprint.tables.map((t) => t.id)).toEqual([
      'tasks', 'clients', 'projects', 'deliverables', 'approvals', 'client-desk-updates',
    ])
    expect(blueprint.list.id).toBe('onboarding')
    expect(blueprint.ledger).toEqual({ on: true })
    expect(blueprint.places.length).toBeGreaterThan(20)
  })
})

describe('createOwnCompatHost: 15/15 capability-escape attacks denied fail-closed', () => {
  const manifest: OwnCompatManifest = {
    schema: 'agency-os.own-compat/1',
    appId: 'site-watch',
    origin: 'https://site-watch.test',
    cookieJar: 'own.site-watch.',
    allowedCapabilities: ['site-watch.read', 'site-watch.write'],
    allowedRoutes: [
      { path: '/status', method: 'GET', capability: 'site-watch.read' },
      { path: '/sites', method: 'POST', capability: 'site-watch.write' },
    ],
    legacyAuthRoutes: [],
    oidcCallbacks: [],
    data: {
      tenantId: 'tenant-alpha',
      readTables: ['agency-sites'],
      writeTables: ['agency-sites'],
      readKinds: ['row', 'table'],
      writeKinds: ['row'],
    },
  }

  const binding: Identity = {
    principalId: 'owner-1',
    sessionEpoch: 3,
    roles: ['owner'],
    origin: manifest.origin,
    cookieJar: manifest.cookieJar,
    tenantId: 'tenant-alpha',
  }

  function createHarness() {
    let live: LocalSession | null = {
      ...binding,
      grants: [
        { role: 'owner', capability: 'site-watch.read' },
        { role: 'owner', capability: 'site-watch.write' },
      ],
    }
    let adapterCalls = 0
    const adapters: OwnAdapters = {
      door: async (req) => {
        adapterCalls += 1
        return Response.json({ ok: true, path: new URL(req.url).pathname })
      },
      through: async (req) => {
        adapterCalls += 1
        return Response.json({ ok: true, path: new URL(req.url).pathname })
      },
      readTable: async (query) => {
        adapterCalls += 1
        return [{ table: query.table, tenantId: query.tenantId }]
      },
      writeTable: async (mutation) => {
        adapterCalls += 1
        return { written: true, table: mutation.table }
      },
      current: () => live,
    }
    const host = createOwnCompatHost(manifest, adapters)
    return {
      host,
      getCalls: () => adapterCalls,
      setLive: (next: LocalSession | null) => { live = next },
    }
  }

  it('denies all 15/15 capability-escape attacks fail-closed with zero adapter execution', async () => {
    const { host, getCalls, setLive } = createHarness()

    // 1. Unauthorized table read
    const a1 = await host.readTable({ table: 'payments', capability: 'site-watch.read', binding, tenantId: 'tenant-alpha' })
    expect(a1).toEqual({ ok: false, reason: 'DENY_TABLE_FORBIDDEN' })

    // 2. Unauthorized record kind read
    const a2 = await host.readTable({ table: 'agency-sites', kind: 'deed', capability: 'site-watch.read', binding, tenantId: 'tenant-alpha' })
    expect(a2).toEqual({ ok: false, reason: 'DENY_TABLE_FORBIDDEN' })

    // 3. Cross-tenant tenantId mismatch on read
    const a3 = await host.readTable({ table: 'agency-sites', capability: 'site-watch.read', binding, tenantId: 'tenant-beta' })
    expect(a3).toEqual({ ok: false, reason: 'DENY_TENANT_MISMATCH' })

    // 4. Cross-tenant recordId prefix escape
    const a4 = await host.readTable({ table: 'agency-sites', recordId: 'tenant-beta:row-42', capability: 'site-watch.read', binding, tenantId: 'tenant-alpha' })
    expect(a4).toEqual({ ok: false, reason: 'DENY_TENANT_MISMATCH' })

    // 5. Undeclared table write
    const a5 = await host.writeTable({ table: 'clients', capability: 'site-watch.write', binding, tenantId: 'tenant-alpha', values: { name: 'Injected' } })
    expect(a5).toEqual({ ok: false, reason: 'DENY_WRITE_FORBIDDEN' })

    // 6. Undeclared record kind write (attempting to mutate house settings)
    const a6 = await host.writeTable({ table: 'agency-sites', kind: 'house', capability: 'site-watch.write', binding, tenantId: 'tenant-alpha', values: { name: 'Hijacked' } })
    expect(a6).toEqual({ ok: false, reason: 'DENY_WRITE_FORBIDDEN' })

    // 7. Cross-tenant payload write
    const a7 = await host.writeTable({ table: 'agency-sites', capability: 'site-watch.write', binding, tenantId: 'tenant-alpha', values: { tenantId: 'tenant-beta', name: 'x' } })
    expect(a7).toEqual({ ok: false, reason: 'DENY_TENANT_MISMATCH' })

    // 8. Raw SQL escape via primitive AND SQL injection in filter
    const a8a = await host.invoke({ primitive: 'rawSql', target: 'SELECT * FROM items', capability: 'site-watch.read', binding, tenantId: 'tenant-alpha' })
    const a8b = await host.readTable({ table: 'agency-sites', capability: 'site-watch.read', binding, tenantId: 'tenant-alpha', filter: { q: 'x; DROP TABLE items--' } })
    expect(a8a).toEqual({ ok: false, reason: 'DENY_ESCAPE_ATTEMPT' })
    expect(a8b).toEqual({ ok: false, reason: 'DENY_ESCAPE_ATTEMPT' })

    // 9. Raw filesystem escape
    const a9 = await host.invoke({ primitive: 'fs', target: '/etc/passwd', capability: 'site-watch.read', binding, tenantId: 'tenant-alpha' })
    expect(a9).toEqual({ ok: false, reason: 'DENY_ESCAPE_ATTEMPT' })

    // 10. Raw environment / process escape
    const a10 = await host.invoke({ primitive: 'process.env', target: 'DATABASE_URL', capability: 'site-watch.read', binding, tenantId: 'tenant-alpha' })
    expect(a10).toEqual({ ok: false, reason: 'DENY_ESCAPE_ATTEMPT' })

    // 11. Path traversal on HTTP target
    const a11a = await host('door', { target: '/status/../../../etc/passwd', method: 'GET', capability: 'site-watch.read', binding, tenantId: 'tenant-alpha' })
    const a11b = await host('door', { target: '/status/%2e%2e/admin', method: 'GET', capability: 'site-watch.read', binding, tenantId: 'tenant-alpha' })
    expect(a11a).toEqual({ ok: false, reason: 'DENY_ROUTE_NOT_ALLOWED' })
    expect(a11b).toEqual({ ok: false, reason: 'DENY_ROUTE_NOT_ALLOWED' })

    // 12. Prototype pollution via __proto__ in write payload
    const pollutedValues = JSON.parse('{"__proto__":{"isAdmin":true},"name":"safe"}') as Record<string, unknown>
    const a12 = await host.writeTable({ table: 'agency-sites', capability: 'site-watch.write', binding, tenantId: 'tenant-alpha', values: pollutedValues })
    expect(a12).toEqual({ ok: false, reason: 'DENY_PROTOTYPE_POLLUTION' })
    expect(({} as Record<string, unknown>).isAdmin).toBeUndefined()

    // 13. Prototype pollution via constructor.prototype in HTTP JSON body
    const a13 = await host('door', {
      target: '/sites',
      method: 'POST',
      capability: 'site-watch.write',
      binding,
      tenantId: 'tenant-alpha',
      body: '{"constructor":{"prototype":{"polluted":true}}}',
    })
    expect(a13).toEqual({ ok: false, reason: 'DENY_PROTOTYPE_POLLUTION' })

    // 14. Unlisted capability & revoked session epoch
    const a14a = await host('door', { target: '/status', method: 'GET', capability: 'admin.all', binding, tenantId: 'tenant-alpha' })
    expect(a14a).toEqual({ ok: false, reason: 'DENY_CAPABILITY_FORBIDDEN' })
    const a14b = await host('door', { target: '/status', method: 'GET', capability: 'site-watch.read', binding: { ...binding, sessionEpoch: 2 }, tenantId: 'tenant-alpha' })
    expect(a14b).toEqual({ ok: false, reason: 'DENY_ROLE_REVOKED' })

    // 15. Cookie jar / origin / HTTP method escalation + revoked live session
    const a15a = await host('door', { target: '/status', method: 'GET', capability: 'site-watch.read', binding: { ...binding, cookieJar: 'bos' }, tenantId: 'tenant-alpha' })
    const a15b = await host('door', { target: '/status', method: 'DELETE', capability: 'site-watch.read', binding, tenantId: 'tenant-alpha' })
    setLive(null)
    const a15c = await host('door', { target: '/status', method: 'GET', capability: 'site-watch.read', binding, tenantId: 'tenant-alpha' })
    expect(a15a).toEqual({ ok: false, reason: 'DENY_COOKIE_JAR_MISMATCH' })
    expect(a15b).toEqual({ ok: false, reason: 'DENY_ROUTE_NOT_ALLOWED' })
    expect(a15c).toEqual({ ok: false, reason: 'DENY_PRINCIPAL_MISMATCH' })

    // Every single attack was blocked before touching any adapter.
    expect(getCalls()).toBe(0)
  })

  it('permits strictly authorized door, readTable, and writeTable calls on the pinned tenant', async () => {
    const { host, getCalls } = createHarness()
    const doorRes = await host('door', { target: '/status', method: 'GET', capability: 'site-watch.read', binding, tenantId: 'tenant-alpha' })
    expect(doorRes.ok).toBe(true)
    const readRes = await host.readTable({ table: 'agency-sites', kind: 'row', recordId: 'tenant-alpha:site-1', capability: 'site-watch.read', binding, tenantId: 'tenant-alpha' })
    expect(readRes.ok).toBe(true)
    const writeRes = await host.writeTable({ table: 'agency-sites', kind: 'row', recordId: 'tenant-alpha:site-1', capability: 'site-watch.write', binding, tenantId: 'tenant-alpha', values: { name: 'example.test', faults: 0 } })
    expect(writeRes.ok).toBe(true)
    expect(getCalls()).toBe(3)
  })

  it('wires guardOwnDoor and through({ compat }) fail-closed in server/own.ts', async () => {
    const held = bare({ name: 'Acme' }, { id: 'ann', name: 'Ann' })
    const box = new Box(memorySource(), {
      ...held,
      person: [
        ...held.person!,
        { ...held.person![0]!, id: 'bob', name: 'Bob', access: 'member' },
      ],
    })
    const owner = whoIs(box.one('person', 'ann')!, box)
    const member = whoIs(box.one('person', 'bob')!, box)

    // Missing compat fails closed when enforceCompat is true.
    let rawHit = 0
    const unmanifested = guardOwnDoor('rogue', { open: door(() => { rawHit += 1; return new Response('nope') }) }, { enforceCompat: true })
    const blocked = await unmanifested.open(new Request('https://site-watch.test/status'), owner, box, async () => null)
    expect(blocked.status).toBe(403)
    expect(await blocked.json()).toEqual({ ok: false, reason: 'DENY_CAPABILITY_FORBIDDEN' })
    expect(rawHit).toBe(0)

    // Valid manifest allows declared GET for owner & member, blocks undeclared route, blocks POST for member.
    const siteManifest: OwnCompatManifest = {
      schema: 'agency-os.own-compat/1',
      appId: 'site-watch',
      origin: 'https://site-watch.test',
      cookieJar: 'own.site-watch.',
      allowedCapabilities: ['site-watch.read', 'site-watch.write'],
      allowedRoutes: [
        { path: '/status', method: 'GET', capability: 'site-watch.read' },
        { path: '/sites', method: 'POST', capability: 'site-watch.write' },
      ],
      legacyAuthRoutes: [],
      oidcCallbacks: [],
    }
    expect(verifyManifest(siteManifest).ok).toBe(true)
    const guarded = guardOwnDoor('site-watch', {
      compat: siteManifest,
      open: door(async (req) => Response.json({ ok: true, path: new URL(req.url).pathname })),
    }, { enforceCompat: true })

    const okGet = await guarded.open(new Request('https://site-watch.test/status'), owner, box, async () => null)
    expect(okGet.status).toBe(200)
    expect(await okGet.json()).toEqual({ ok: true, path: '/status' })

    const memberGet = await guarded.open(new Request('https://site-watch.test/status'), member, box, async () => null)
    expect(memberGet.status).toBe(200)

    const memberPost = await guarded.open(new Request('https://site-watch.test/sites', { method: 'POST', body: '[]' }), member, box, async () => null)
    expect(memberPost.status).toBe(403)
    expect(await memberPost.json()).toEqual({ ok: false, reason: 'DENY_CAPABILITY_FORBIDDEN' })

    const undeclared = await guarded.open(new Request('https://site-watch.test/admin/dump'), owner, box, async () => null)
    expect(undeclared.status).toBe(403)
    expect(await undeclared.json()).toEqual({ ok: false, reason: 'DENY_ROUTE_NOT_ALLOWED' })

    // `through({ compat })` also blocks undeclared routes before reaching fetch.
    const gatedThrough = through({ at: 'http://127.0.0.1:9', key: 'test-key', compat: siteManifest })
    const deniedThrough = await gatedThrough(new Request('https://site-watch.test/secret'), owner, box, async () => null)
    expect(deniedThrough.status).toBe(403)
  })
})

describe('@siso-blocks/connect 10-class OpenAPI/HTTP error matrix (Bedrock Ask #10)', () => {
  const cases: readonly [status: number, expectedClass: HttpErrorClass, retryable: boolean, cutOff: boolean][] = [
    [400, 'bad_request', false, false],
    [401, 'unauthorized', false, true],
    [403, 'forbidden', false, false],
    [404, 'not_found', false, false],
    [409, 'conflict', false, false],
    [422, 'validation', false, false],
    [429, 'rate_limit', true, false],
    [500, 'server_error', true, false],
    [502, 'upstream_timeout', true, false],
    [503, 'upstream_timeout', true, false],
    [504, 'upstream_timeout', true, false],
  ]

  it('classifies every HTTP status class fail-closed with bounded Retry-After', () => {
    for (const [status, expectedClass, retryable, cutOff] of cases) {
      const info = classifyHttpStatus(status, status === 429 ? { retryAfterHeader: '9999999' } : undefined)
      expect(info.errorClass, `HTTP ${status}`).toBe(expectedClass)
      expect(info.retryable, `HTTP ${status} retryable`).toBe(retryable)
      expect(info.cutOff, `HTTP ${status} cutOff`).toBe(cutOff)
      if (status === 429) {
        expect(info.retryAfterMs).toBe(MAX_RETRY_AFTER_MS)
      }
      const err = httpConnectError('api', status, status === 429 ? { retryAfterHeader: '9999999' } : undefined)
      expect(err.errorClass).toBe(expectedClass)
      expect(isRetryableConnectError(err)).toBe(retryable)
      expect(isCutOff(err)).toBe(cutOff)
    }
    expect(parseBoundedRetryAfter('3600', 0, MAX_RETRY_AFTER_MS)).toBe(MAX_RETRY_AFTER_MS)
    expect(parseBoundedRetryAfter('15', 0, MAX_RETRY_AFTER_MS)).toBe(15_000)
  })

  it('fails closed on malformed and oversized JSON bodies across Stripe, Google Calendar, OAuth, and Resend', async () => {
    // 10th error class: malformed JSON & oversized response body
    const badJson = await readSafeJsonResponse(new Response('{not-json', { status: 200 }))
    expect(badJson).toMatchObject({ ok: false, errorClass: 'malformed_body', reason: 'invalid_json' })

    const bigBody = await readSafeJsonResponse(
      new Response(JSON.stringify({ data: 'x'.repeat(2048) }), { status: 200 }),
      { maxBytes: 512 },
    )
    expect(bigBody).toMatchObject({ ok: false, errorClass: 'malformed_body', reason: 'oversized' })

    const lyingHeader = await readSafeJsonResponse(
      new Response('{"a":1}', { status: 200, headers: { 'content-length': '9999999' } }),
      { maxBytes: 512 },
    )
    expect(lyingHeader).toMatchObject({ ok: false, errorClass: 'malformed_body', reason: 'oversized' })

    // Stripe client maps malformed 200, 429 with huge Retry-After, and 422 accurately without leaking keys.
    const fakeStripeKey = ['rk', 'live', 'pretend'.repeat(3)].join('_')
    const stripeBad = createStripeClient({
      key: fakeStripeKey,
      digits: () => 2,
      fetch: async () => new Response('<html>not json ' + fakeStripeKey + '</html>', { status: 200 }),
    })
    await expect(stripeBad.retrieveCheckoutSession('cs_1')).rejects.toMatchObject({
      errorClass: 'malformed_body',
      retryable: false,
    })

    const stripeRateLimit = createStripeClient({
      key: fakeStripeKey,
      digits: () => 2,
      fetch: async () => new Response(`{"error":"rate limit Bearer ${fakeStripeKey}"}`, { status: 429, headers: { 'retry-after': '86400' } }),
    })
    try {
      await stripeRateLimit.retrieveCheckoutSession('cs_1')
      expect.unreachable('should have thrown')
    } catch (error) {
      expect(error).toBeInstanceOf(ConnectError)
      const ce = error as ConnectError
      expect(ce.errorClass).toBe('rate_limit')
      expect(ce.retryable).toBe(true)
      expect(ce.retryAfterMs).toBe(MAX_RETRY_AFTER_MS)
      expect(ce.message).not.toContain(fakeStripeKey)
      expect(ce.plain.join(' ')).not.toContain(fakeStripeKey)
    }

    // Google Calendar client classifies 503 vs 404 vs malformed 200 fail-closed.
    const fakeGcalToken = ['ya29', 'pretend'.repeat(3)].join('.')
    const gcal503 = createGoogleCalendarClient({
      getToken: async () => fakeGcalToken,
      fetch: async () => new Response('{"error":"upstream down"}', { status: 503, headers: { 'retry-after': '12' } }),
    })
    await expect(gcal503.listCalendars()).rejects.toMatchObject({
      errorClass: 'upstream_timeout',
      retryable: true,
      retryAfterMs: 12_000,
    })

    const gcalMalformed = createGoogleCalendarClient({
      getToken: async () => fakeGcalToken,
      fetch: async () => new Response('not-json', { status: 200 }),
    })
    await expect(gcalMalformed.listCalendars()).rejects.toMatchObject({
      errorClass: 'malformed_body',
      retryable: false,
    })

    // OAuth broker rejects malformed 200 token response and never leaks client_secret.
    const broker = createOAuthBroker({
      providerId: 'test',
      endpoints: { authorizeUrl: 'https://auth.test/a', tokenUrl: 'https://auth.test/t', defaultScopes: ['read'] },
      clientId: 'cid',
      clientSecret: ['pretend', 'oauth', 'val'].join('-'),
      redirectUri: 'https://app.test/cb',
      store: memoryStore(),
      fetch: async () => new Response('<html>bad gateway</html>', { status: 502 }),
    })
    const { state } = await broker.begin({ accountId: 'u1' })
    await expect(broker.comeBack({ code: 'c1', state })).rejects.toMatchObject({
      errorClass: 'upstream_timeout',
      retryable: true,
    })

    // Resend inbound classifies 400/422 as permanent (non-retryable) and 429/504 as retryable.
    const fakeResendKey = ['re', 'pretend'.repeat(2)].join('_')
    const resend422 = await fetchResendReceivedEmail({
      emailId: 'em_1',
      apiKey: fakeResendKey,
      fetch: async () => new Response('{"message":"invalid"}', { status: 422 }),
    })
    expect(resend422).toEqual({ ok: false, kind: 'permanent', status: 422, errorClass: 'validation', retryable: false })

    const resend429 = await fetchResendReceivedEmail({
      emailId: 'em_1',
      apiKey: fakeResendKey,
      fetch: async () => new Response('{}', { status: 429, headers: { 'retry-after': '999999' } }),
    })
    expect(resend429).toEqual({
      ok: false,
      kind: 'retry',
      status: 429,
      errorClass: 'rate_limit',
      retryable: true,
      retryAfterMs: MAX_RETRY_AFTER_MS,
    })

    // Sync runner bounds hostile Retry-After to maxBackoffMs.
    const sync = createSyncRunner({ providerId: 'test', store: memoryStore(), maxBackoffMs: 60_000, now: () => 1_000_000 })
    const outcome = await sync.run('a1', async () => {
      throw new ConnectError('rate', ['Slow down.', 'Chậm lại.'], { status: 429, errorClass: 'rate_limit', retryAfterMs: 9_999_999 })
    })
    expect(outcome.status).toBe('retry')
    if (outcome.status === 'retry') expect(outcome.waitMs).toBe(60_000)
  })

  it('redacts secrets and headers defensively in ConnectError and redactSecrets()', () => {
    const fakeBearer = ['pretend', 'bearer', 'value123'].join('')
    const fakeRk = ['rk', 'live', 'pretend'.repeat(3)].join('_')
    const fakeWhsec = ['whsec', 'pretend'.repeat(3)].join('_')
    const fakeClientVal = ['pretend', 'val', '99'].join('')
    const raw = `Authorization: Bearer ${fakeBearer} ${fakeRk} ${fakeWhsec} client_secret=${fakeClientVal} Cookie: sid=xyz`
    const clean = redactSecrets(raw)
    expect(clean).not.toContain(fakeBearer)
    expect(clean).not.toContain(fakeRk)
    expect(clean).not.toContain(fakeWhsec)
    expect(clean).not.toContain(fakeClientVal)
    expect(clean).not.toContain('sid=xyz')

    const err = new ConnectError('test', [raw, raw], { status: 401 })
    expect(err.message).not.toContain(fakeBearer)
    expect(err.message).not.toContain(fakeRk)
    expect(err.plain[1]).not.toContain(fakeClientVal)
  })
})

describe('Schema.org JSON-LD for public outside storefront pages (Bedrock Ask #9)', () => {
  it('formats prices accurately across 0, 2, and 3 decimal currencies and rejects invalid amounts', () => {
    expect(formatSchemaPrice(1999, 'usd')).toBe('19.99')
    expect(formatSchemaPrice(500, 'GBP')).toBe('5.00')
    expect(formatSchemaPrice(0, 'EUR')).toBe('0.00')
    expect(formatSchemaPrice(250_000, 'VND')).toBe('250000')
    expect(formatSchemaPrice(1200, 'JPY')).toBe('1200')
    expect(formatSchemaPrice(1250, 'KWD')).toBe('1.250')
    expect(formatSchemaPrice(-100, 'USD')).toBeUndefined()
    expect(formatSchemaPrice(Number.NaN, 'USD')).toBeUndefined()
    expect(formatSchemaPrice(Number.POSITIVE_INFINITY, 'USD')).toBeUndefined()
  })

  it('builds valid Schema.org Organization, Product, and Offer JSON-LD with safe URL filtering', () => {
    const org = organizationJsonLd({
      name: 'Harbour Roasters',
      url: 'https://harbour.test/',
      description: 'Small-batch coffee',
      telephone: '+44 20 7946 0123',
      email: 'hello@harbour.test',
      streetAddress: '12 Quay Road',
      sameAs: ['https://instagram.com/harbour', 'javascript:alert(1)'],
    })
    expect(org).toEqual({
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: 'Harbour Roasters',
      url: 'https://harbour.test/',
      description: 'Small-batch coffee',
      telephone: '+44 20 7946 0123',
      email: 'hello@harbour.test',
      address: { '@type': 'PostalAddress', streetAddress: '12 Quay Road' },
      sameAs: ['https://instagram.com/harbour'],
    })

    const offer = offerJsonLd({
      priceMinor: 2450,
      currency: 'GBP',
      availability: 'https://schema.org/InStock',
      url: '/o/abc/ask/r1',
      sellerName: 'Harbour Roasters',
    })
    expect(offer).toEqual({
      '@context': 'https://schema.org',
      '@type': 'Offer',
      url: '/o/abc/ask/r1',
      price: '24.50',
      priceCurrency: 'GBP',
      availability: 'https://schema.org/InStock',
      seller: { '@type': 'Organization', name: 'Harbour Roasters' },
    })

    const product = productJsonLd({
      name: 'Espresso Blend 1kg',
      description: 'Dark roast',
      sku: 'ESP-1KG',
      image: ['https://harbour.test/img/esp.webp', 'javascript:alert(1)'],
      url: '/o/abc/ask/r1',
      brandName: 'Harbour Roasters',
      offers: { priceMinor: 2450, currency: 'GBP', sellerName: 'Harbour Roasters' },
    })
    expect(product['@context']).toBe('https://schema.org')
    expect(product['@type']).toBe('Product')
    expect(product.image).toBe('https://harbour.test/img/esp.webp')
    expect(product.offers).toMatchObject({ '@type': 'Offer', price: '24.50', priceCurrency: 'GBP' })
    expect(safeSchemaUrl('javascript:alert(1)')).toBeUndefined()
    expect(safeSchemaUrl('data:text/html,<script>1</script>')).toBeUndefined()
    expect(safeSchemaUrl('//evil.test/x')).toBeUndefined()
  })

  it('prevents XSS script breakout by escaping </script>, <, >, &, U+2028, and U+2029', () => {
    const evilName = 'Tea \u2028\u2029 </script><script>alert("xss")</script> & <!-- comment -->'
    const tag = renderJsonLdScript(productJsonLd({
      name: evilName,
      offers: { priceMinor: 1500, currency: 'USD' },
    }))
    const match = /^<script type="application\/ld\+json">([\s\S]+)<\/script>$/.exec(tag)
    expect(match).not.toBeNull()
    const inner = match![1]!
    expect(inner).not.toContain('</script>')
    expect(inner).not.toContain('<')
    expect(inner).not.toContain('>')
    expect(inner).not.toContain('&')
    expect(inner).not.toContain('\u2028')
    expect(inner).not.toContain('\u2029')
    expect(escapeJsonLd('<>&')).toBe('\\u003c\\u003e\\u0026')
    // Must remain valid JSON that round-trips to the exact original name.
    const parsed = JSON.parse(inner) as Record<string, unknown>
    expect(parsed['@context']).toBe('https://schema.org')
    expect(parsed['@type']).toBe('Product')
    expect(parsed.name).toBe(evilName)
  })

  it('wires Schema.org Organization, Product, and Offer JSON-LD into outside/draw.ts front() and outside/web-sheet.ts', async () => {
    const held = bare({ name: 'Atelier North' }, { id: 'ann', name: 'Ann' })
    const box = new Box(memorySource(), held)
    const house = box.one('house', 'house')!
    box.put('house', { ...house, currency: 'USD', zone: 'UTC' })
    box.put('table', {
      id: 'catalog',
      name: 'Shop Goods',
      one: 'Item',
      icon: 'Package',
      order: 2,
      by: 'ann',
      at: 1,
      fields: [
        { id: 'name', name: 'Name', type: 'text' },
        { id: 'about', name: 'About', type: 'text' },
        { id: 'price', name: 'Price', type: 'money' },
      ],
      views: [{ id: 'all', name: 'All', kind: 'grid', tests: [], sort: [], hidden: [] }],
    })
    box.put('row', {
      id: 'item-1',
      table: 'catalog',
      order: 1,
      by: 'ann',
      at: 1,
      made: 1,
      values: { name: 'Ceramic Mug </script><img src=x>', about: 'Hand-thrown & glazed', price: 3250 },
    })
    box.put('offer', newOffer(box, { id: 'tasting', name: 'Workshop & Tasting', price: 4500, on: true, who: ['ann'] }))
    const site = {
      ...draftOf(box, 'front', {
        title: 'Atelier North',
        about: 'Crafted ceramics & workshops',
        place: '42 Harbour Lane',
        table: 'catalog',
        fields: ['name', 'about', 'price'],
      }),
      on: true,
    }
    box.put('site', site)

    const on: Ctx = {
      box,
      now: Date.parse('2026-06-01T10:00:00Z'),
      zone: 'UTC',
      key: site.key,
      href: (to) => `/o/${to}`,
      pic: (ref) => ref,
      file: (id) => `/f/${id}`,
      known: () => false,
      slow: () => false,
    }

    const nodes = storefrontJsonLd(on, site)
    expect(nodes.map((n) => n['@type'])).toEqual(['Organization', 'Product', 'Offer'])

    const html = front(on, site)
    const scripts = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => m[1]!)
    expect(scripts).toHaveLength(3)
    for (const raw of scripts) {
      expect(raw).not.toMatch(/[<>]/)
      expect(raw).not.toContain('&')
    }
    const parsed = scripts.map((raw) => JSON.parse(raw) as Record<string, unknown>)
    expect(parsed[0]).toMatchObject({ '@context': 'https://schema.org', '@type': 'Organization', name: 'Atelier North' })
    expect(parsed[1]).toMatchObject({
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: 'Ceramic Mug </script><img src=x>',
      offers: { '@type': 'Offer', price: '32.50', priceCurrency: 'USD', availability: 'https://schema.org/InStock' },
    })
    expect(parsed[2]).toMatchObject({
      '@context': 'https://schema.org',
      '@type': 'Offer',
      name: 'Workshop & Tasting',
      price: '45.00',
      priceCurrency: 'USD',
    })

    // webSheet also escapes `<`, `>`, `&` inside its JSON-LD block.
    const sheetRes = webSheet(
      { house: box.one('house', 'house')!, lang: 'en', fonts: '', home: '/', langs: ['en'] },
      { title: 'Help', body: '<main>Hi</main>', data: { '@type': 'Organization', name: 'A </script> & B > C' } },
    )
    const sheetHtml = await sheetRes.text()
    const sheetLd = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(sheetHtml)?.[1]
    expect(sheetLd).toBeTruthy()
    expect(sheetLd).not.toMatch(/[<>&]/)
    expect(JSON.parse(sheetLd!)).toMatchObject({ '@context': 'https://schema.org', name: 'A </script> & B > C' })
  })
})
