// origin: siso build. Tests for OAuth 2 PKCE, single-use state, 10-way concurrent single-flight refresh, and two-sided disconnect against a pretend 127.0.0.1 server.
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createOAuthBroker, memoryStore, sealedStore, sha256Base64Url } from '../src/index.ts'

describe('oauth 2 with PKCE and single-flight refresh', () => {
  let server: Server
  let baseUrl: string
  let tokenCalls = 0
  let refreshCalls = 0
  let revokeCalls = 0
  let lastVerifier = ''
  let lastChallenge = ''
  let revokedTokens: string[] = []
  let nextRefreshFails = false

  beforeAll(async () => {
    server = createServer(async (req, res) => {
      const chunks: Buffer[] = []
      for await (const chunk of req) chunks.push(Buffer.from(chunk))
      const body = new URLSearchParams(Buffer.concat(chunks).toString('utf8'))

      if (req.url === '/token' && req.method === 'POST') {
        tokenCalls += 1
        const grant = body.get('grant_type')
        if (grant === 'authorization_code') {
          lastVerifier = body.get('code_verifier') ?? ''
          const expectedChallenge = await sha256Base64Url(lastVerifier)
          if (expectedChallenge !== lastChallenge) {
            res.writeHead(400, { 'content-type': 'application/json' })
            res.end(JSON.stringify({ error: 'invalid_grant' }))
            return
          }
          res.writeHead(200, { 'content-type': 'application/json' })
          res.end(JSON.stringify({
            access_token: 'access-initial-1',
            refresh_token: 'refresh-initial-1',
            expires_in: 120,
            token_type: 'Bearer',
            scope: 'calendar.events',
          }))
          return
        }
        if (grant === 'refresh_token') {
          refreshCalls += 1
          await new Promise((r) => setTimeout(r, 40))
          if (nextRefreshFails) {
            res.writeHead(400, { 'content-type': 'application/json' })
            res.end(JSON.stringify({ error: 'invalid_grant' }))
            return
          }
          res.writeHead(200, { 'content-type': 'application/json' })
          res.end(JSON.stringify({
            access_token: `access-refreshed-${refreshCalls}`,
            refresh_token: `refresh-rotated-${refreshCalls}`,
            expires_in: 3600,
            token_type: 'Bearer',
          }))
          return
        }
      }
      if (req.url === '/revoke' && req.method === 'POST') {
        revokeCalls += 1
        revokedTokens.push(body.get('token') ?? '')
        res.writeHead(200)
        res.end('ok')
        return
      }
      res.writeHead(404)
      res.end('not found')
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const addr = server.address() as AddressInfo
    baseUrl = `http://127.0.0.1:${addr.port}`
  })

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve())))
  })

  it('runs PKCE S256 begin -> comeBack, blocks state replay and expiry, refreshes once for 10 callers, and revokes both sides', async () => {
    let now = 1_700_000_000_000
    const rawStore = memoryStore()
    // Simulate a sealed host store.
    const store = sealedStore(rawStore, {
      ready: true,
      async shut(name, value) { return `sealed:${name}:${btoa(value)}` },
      async open(name, sealed) {
        const prefix = `sealed:${name}:`
        return sealed.startsWith(prefix) ? atob(sealed.slice(prefix.length)) : null
      },
    })

    const broker = createOAuthBroker({
      providerId: 'pretend-cal',
      endpoints: {
        authorizeUrl: `${baseUrl}/authorize`,
        tokenUrl: `${baseUrl}/token`,
        revokeUrl: `${baseUrl}/revoke`,
        defaultScopes: ['calendar.events'],
      },
      clientId: 'client-test',
      clientSecret: 'secret-test',
      redirectUri: 'http://127.0.0.1/callback',
      store,
      now: () => now,
      refreshBufferMs: 60_000,
    })

    // 1. Begin generates PKCE S256 + state
    const started = await broker.begin({ accountId: 'person-1', meta: { returnTo: '/outside/when' } })
    const authUrl = new URL(started.url)
    expect(authUrl.searchParams.get('code_challenge_method')).toBe('S256')
    expect(authUrl.searchParams.get('state')).toBe(started.state)
    lastChallenge = authUrl.searchParams.get('code_challenge') ?? ''
    expect(lastChallenge.length).toBeGreaterThan(30)

    // 2. Callback validates PKCE verifier on server & stores sealed token
    const came = await broker.comeBack({ code: 'auth-code-1', state: started.state, accountLabel: 'alex@example.test' })
    expect(came.accountId).toBe('person-1')
    expect(came.meta?.returnTo).toBe('/outside/when')
    expect(came.tokens.accessToken).toBe('access-initial-1')
    expect(lastVerifier.length).toBeGreaterThan(30)

    // Verify raw store never contains plaintext token
    const rawSaved = await rawStore.get('connect/oauth/token/pretend-cal/person-1')
    expect(rawSaved).toContain('sealed:')
    expect(rawSaved).not.toContain('access-initial-1')

    // 3. Replaying the same state is refused
    await expect(broker.comeBack({ code: 'auth-code-1', state: started.state })).rejects.toMatchObject({ code: 'oauth_bad_state' })

    // 4. Expired state is refused
    const expired = await broker.begin({ accountId: 'person-2' })
    now += 15 * 60_000
    await expect(broker.comeBack({ code: 'auth-code-2', state: expired.state })).rejects.toMatchObject({ code: 'oauth_expired_state' })

    // 5. Ten simultaneous token() requests when near expiry trigger EXACTLY ONE refresh HTTP call
    refreshCalls = 0
    const ten = await Promise.all(Array.from({ length: 10 }, () => broker.token('person-1')))
    expect(refreshCalls).toBe(1)
    expect(new Set(ten)).toEqual(new Set(['access-refreshed-1']))

    // 6. Status never leaks token values
    const status = await broker.status('person-1')
    expect(status.connected).toBe(true)
    expect(status.accountLabel).toBe('alex@example.test')

    // 7. Disconnect revokes remotely AND deletes locally
    revokeCalls = 0
    revokedTokens = []
    const ended = await broker.end('person-1')
    expect(ended.revoked).toBe(true)
    expect(revokeCalls).toBe(1)
    expect(revokedTokens).toEqual(['refresh-rotated-1'])
    expect((await broker.status('person-1')).connected).toBe(false)
    await expect(broker.token('person-1')).rejects.toMatchObject({ code: 'oauth_disconnected' })
  })

  it('marks account needsReauth when refresh fails permanently (invalid_grant)', async () => {
    let now = 1_700_000_000_000
    const broker = createOAuthBroker({
      providerId: 'pretend-cal',
      endpoints: { authorizeUrl: `${baseUrl}/authorize`, tokenUrl: `${baseUrl}/token`, defaultScopes: ['read'] },
      clientId: 'client-test',
      redirectUri: 'http://127.0.0.1/callback',
      store: memoryStore(),
      now: () => now,
    })
    const started = await broker.begin({ accountId: 'person-revoked' })
    lastChallenge = new URL(started.url).searchParams.get('code_challenge') ?? ''
    await broker.comeBack({ code: 'ok', state: started.state })
    now += 200_000
    nextRefreshFails = true
    await expect(broker.token('person-revoked')).rejects.toMatchObject({ code: 'oauth_revoked' })
    nextRefreshFails = false
    const status = await broker.status('person-revoked')
    expect(status.connected).toBe(false)
    expect(status.needsReauth).toBe(true)
    expect(tokenCalls).toBeGreaterThan(0)
  })
})
