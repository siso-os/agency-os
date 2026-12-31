import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { createOwnCompatHost, type OwnAdapters } from '../../workspace/src/own/compat/host.ts'
import { verifyManifest, type OwnCompatManifest, type Route } from '../../workspace/src/own/compat/manifest.ts'
import type { Identity, LocalSession, OwnRequest } from '../../workspace/src/own/compat/guard.ts'

// This suite is also part of the workspace's Vitest project.
const test: (name: string, run: () => void | Promise<void>) => void =
  process.env.VITEST ? (await import('vitest')).it : (await import('node:test')).test

const manifest: OwnCompatManifest.v1 = {
  schema: 'agency-os.own-compat/1', appId: 'acorn', origin: 'https://acorn.test', cookieJar: 'own.acorn.',
  allowedCapabilities: ['view.read', 'book.read', 'book.write', 'sign.in'],
  allowedRoutes: [
    { path: '/m/*', method: 'GET', capability: 'view.read' },
    { path: '/m/book/*', method: 'GET', capability: 'book.read' },
    { path: '/m/book/save', method: 'POST', capability: 'book.write' },
    { path: '/legacy/sign-in', method: 'POST', capability: 'sign.in' },
    { path: '/oidc/callback', method: 'GET', capability: 'sign.in' },
  ],
  legacyAuthRoutes: ['/legacy/sign-in'], oidcCallbacks: ['/oidc/callback'],
}
const binding: Identity = {
  principalId: 'reader', sessionEpoch: 2, roles: ['staff'], origin: manifest.origin, cookieJar: manifest.cookieJar,
}
const request: OwnRequest = { binding, target: '/m/book/7?tab=all', method: 'GET', capability: 'book.read' }
const places = [{ id: 'acorn', behind: '/*', runs: true }, { id: 'books', behind: '/m/book/*', runs: true }]

function setup(m = manifest) {
  const live: LocalSession = {
    ...binding, grants: m.allowedCapabilities.map(capability => ({ role: 'staff', capability })),
  }
  const seen: string[] = []
  const accept: OwnAdapters['running'] = async (out, who, to) => {
    assert.deepEqual(who, binding)
    assert.equal(out.credentials, 'omit')
    assert.equal(out.redirect, 'manual')
    seen.push(out.url)
    return Response.json({ ...to, method: out.method, body: await out.text() })
  }
  const adapters: OwnAdapters = { running: accept, through: accept, current: () => live }
  return { dispatch: createOwnCompatHost(m, adapters, places), live, adapters, seen }
}

for (const kind of ['running', 'through'] as const) {
  test(kind + ' resolves the longest matching place and preserves the query and method', async () => {
    const { dispatch, seen } = setup()
    const result = await dispatch(kind, request)
    assert.ok(result.ok)
    assert.deepEqual(await result.response.json(), {
      appId: 'acorn', capability: 'book.read', place: 'books', here: '#/books/7?tab=all',
      there: request.target, method: 'GET', body: '',
    })
    const write = await dispatch(kind, { ...request, method: 'POST', capability: 'book.write', target: '/m/book/save', body: 'page=4' })
    assert.ok(write.ok)
    assert.equal((await write.response.json()).body, 'page=4')
    assert.deepEqual(seen, [manifest.origin + request.target, manifest.origin + '/m/book/save'])
  })
}

const badBindings: [string, Partial<Identity>, string][] = [
  ['another principal', { principalId: 'guest' }, 'DENY_PRINCIPAL_MISMATCH'],
  ['stale epoch', { sessionEpoch: 1 }, 'DENY_ROLE_REVOKED'],
  ['inactive role', { roles: ['owner'] }, 'DENY_ROLE_REVOKED'],
  ['revoked identity', { revokedAt: 0 }, 'DENY_ROLE_REVOKED'],
  ['changed origin', { origin: 'https://northstar.test' }, 'DENY_ORIGIN_MISMATCH'],
  ['host jar', { cookieJar: 'bos' }, 'DENY_COOKIE_JAR_MISMATCH'],
  ['another app jar', { cookieJar: 'own.northstar.' }, 'DENY_COOKIE_JAR_MISMATCH'],
]
for (const [name, change, reason] of badBindings) test('reject ' + name, async () => {
  const { dispatch, seen } = setup()
  for (const kind of ['running', 'through'] as const) {
    assert.deepEqual(await dispatch(kind, { ...request, binding: { ...binding, ...change } }), { ok: false, reason })
  }
  assert.deepEqual(seen, [])
})

test('a missing binding fails and unverified extra claims never reach the adapter', async () => {
  const { dispatch, seen } = setup()
  const unbound = { ...request, binding: undefined } as unknown as OwnRequest
  assert.deepEqual(await dispatch('through', unbound), { ok: false, reason: 'DENY_PRINCIPAL_MISMATCH' })
  const inflated = { ...binding, access: 'owner', grants: ['everything'] }
  assert.ok((await dispatch('through', { ...request, binding: inflated })).ok)
  assert.equal(seen.length, 1)
})

test('reads roles, session revocation and active grants on every call', async () => {
  const { dispatch, live, seen, adapters } = setup()
  assert.ok((await dispatch('through', request)).ok)
  live.roles = []
  assert.deepEqual(await dispatch('through', request), { ok: false, reason: 'DENY_ROLE_REVOKED' })
  live.roles = ['staff']
  for (const grants of [[], [{ role: 'owner', capability: 'book.read' }], [{ role: 'staff', capability: 'book.read', revokedAt: 0 }]]) {
    live.grants = grants
    assert.deepEqual(await dispatch('through', request), { ok: false, reason: 'DENY_CAPABILITY_FORBIDDEN' })
  }
  live.revokedAt = 0
  assert.deepEqual(await dispatch('running', request), { ok: false, reason: 'DENY_ROLE_REVOKED' })
  adapters.current = () => null
  assert.deepEqual(await dispatch('through', request), { ok: false, reason: 'DENY_PRINCIPAL_MISMATCH' })
  assert.equal(seen.length, 1)
})

test('neither an unlisted capability nor a weaker grant can open a specific route', async () => {
  const { dispatch, live, seen } = setup()
  live.grants = [...live.grants, { role: 'staff', capability: 'extra' }]
  for (const capability of ['extra', 'view.read', 'book.write']) {
    assert.deepEqual(await dispatch('running', { ...request, capability }), { ok: false, reason: 'DENY_CAPABILITY_FORBIDDEN' })
  }
  assert.deepEqual(seen, [])
})

test('invalid targets, hidden escapes and method changes fail before dispatch', async () => {
  const { dispatch, seen, adapters } = setup()
  for (const target of ['/other', '/m/book/../admin', '/m/book/%2e%2E/7', '/m/book/%252e%252e', '/m//book', '//acorn.test',
    'https://acorn.test/m/book', '/m/book/https:evil', '/m/book/%2fadmin', '/m/book/\\admin', '/m/book/save', '/m/book/auth']) {
    assert.deepEqual(await dispatch('through', { ...request, target }), { ok: false, reason: 'DENY_ROUTE_NOT_ALLOWED' }, target)
  }
  delete adapters.through
  assert.deepEqual(await dispatch('through', request), { ok: false, reason: 'DENY_ROUTE_NOT_ALLOWED' })
  assert.deepEqual(seen, [])
})

test('manifest rejects wildcard authority and traversal, including on auth lists', () => {
  const withPath = (path: string): OwnCompatManifest => ({ ...manifest, allowedRoutes: [...manifest.allowedRoutes, { path, method: 'GET', capability: 'view.read' }] })
  for (const path of ['*', '/*', '/**', '/m/**', '/api/*', '/admin/*', '/AUTH/*', '/api/admin/*', '/privileged/*', '/oidc/*']) {
    assert.deepEqual(verifyManifest(withPath(path)), { ok: false, reason: 'DENY_OVERBROAD_WILDCARD' }, path)
  }
  for (const path of ['/m/../book', '/m/%2e%2e', '/m//book', 'https://acorn.test', '/m/./book']) {
    assert.deepEqual(verifyManifest(withPath(path)), { ok: false, reason: 'DENY_ROUTE_NOT_ALLOWED' }, path)
  }
  assert.throws(() => setup({ ...manifest, legacyAuthRoutes: ['/legacy/*'] }), /DENY_ROUTE_NOT_ALLOWED/)
  assert.throws(() => setup({ ...manifest, cookieJar: 'own.northstar.' }), /DENY_COOKIE_JAR_MISMATCH/)
  assert.throws(() => setup({ ...manifest, origin: manifest.origin + '/other' }), /DENY_ORIGIN_MISMATCH/)
  assert.throws(() => setup({ ...manifest, allowedCapabilities: [] }), /DENY_CAPABILITY_FORBIDDEN/)
  for (const invalid of [null, {}, { ...manifest, open: true }, { ...manifest, allowedRoutes: [null] }]) {
    assert.deepEqual(verifyManifest(invalid), { ok: false, reason: 'DENY_INVALID_MANIFEST' })
  }
})

test('the only catch-all is a read-only view with fixed and app-specific exclusions', async () => {
  const view: Route = { path: '/*', method: 'GET', capability: 'view.read', readOnlyView: true, deny: ['/private'] }
  const m = { ...manifest, allowedRoutes: [...manifest.allowedRoutes, view] }
  const { dispatch } = setup(m)
  view.deny!.length = 0 // Editing the input cannot widen a running host.
  const read = { ...request, target: '/catalog', capability: 'view.read' }
  assert.ok((await dispatch('running', read)).ok)
  for (const target of ['/private', '/private/1', '/admin/1', '/auth', '/api/data', '/oidc/callback/', '/legacy/sign-in/extra']) {
    assert.deepEqual(await dispatch('running', { ...read, target }), { ok: false, reason: 'DENY_ROUTE_NOT_ALLOWED' })
  }
  assert.deepEqual(await dispatch('through', { ...read, method: 'POST' }), { ok: false, reason: 'DENY_ROUTE_NOT_ALLOWED' })
})

for (const [path, method] of [['/legacy/sign-in', 'POST'], ['/oidc/callback', 'GET']] as const) {
  test(path + ' requires one local S256 transaction on the pinned origin and session', async () => {
    const { dispatch, adapters, seen, live } = setup()
    const sign = { binding, target: path + '?state=demo', method, capability: 'sign.in' }
    const missing = { ok: false, reason: 'DENY_PKCE' }
    assert.deepEqual(await dispatch('running', sign), missing)
    const verifier = 'acorn'.repeat(10)
    const challenge = createHash('sha256').update(verifier).digest('base64url')
    adapters.consumePkce = () => ({ verifier, challenge: 'wrong' })
    assert.deepEqual(await dispatch('through', sign), missing)
    let fresh = true
    adapters.consumePkce = (who, at, state) => {
      if (!fresh || at !== path || state !== 'demo' || who.principalId !== binding.principalId) return null
      fresh = false
      return { verifier, challenge }
    }
    for (const suffix of ['', '?state=demo&state=again', '?state=unknown']) {
      assert.deepEqual(await dispatch('running', { ...sign, target: path + suffix }), missing)
    }
    for (const [, change, reason] of badBindings) {
      assert.deepEqual(await dispatch('running', { ...sign, binding: { ...binding, ...change } }), { ok: false, reason })
    }
    assert.ok((await dispatch('running', sign)).ok)
    assert.deepEqual(await dispatch('through', sign), missing)
    live.revokedAt = 1
    assert.deepEqual(await dispatch('running', sign), { ok: false, reason: 'DENY_ROLE_REVOKED' })
    assert.deepEqual(seen, [manifest.origin + sign.target])
  })
}
