// PDPL 2026 zero-egress & backup confinement tests: proves all 3 invariants fail closed on violation
// (ICE external STUN/TURN denial, strict zero-egress CSP without external https: origins, and COPIES path confinement).
import { mkdirSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import type { Held, Ice } from '../workspace/src/base/model.ts'
import { assertZeroEgressIce, externalIceUrls, isLocalIceUrl, resolveServerIce, serverPeerPolicy } from '../workspace/src/server/egress.ts'
import { copiesOf, sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { answering, iceOf, POLICY, policyFor, resolveIce, ZERO_EGRESS_POLICY } from '../workspace/src/server/start.ts'
import { Peer, resolvePeerIce, type PeerHears } from '../workspace/src/voice/peer.ts'

const AT = 'http://team.test'
const tempDirs: string[] = []
const servers: Served[] = []
const savedEnv = {
  ZERO_EGRESS: process.env.ZERO_EGRESS,
  LOCAL_ONLY: process.env.LOCAL_ONLY,
  ICE: process.env.ICE,
  COPIES: process.env.COPIES,
  COPIES_ROOT: process.env.COPIES_ROOT,
}

function makeTemp(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  tempDirs.push(dir)
  return dir
}

function restoreEnv(): void {
  for (const [k, v] of Object.entries(savedEnv)) {
    if (v === undefined) delete process.env[k]
    else process.env[k] = v
  }
}

afterEach(async () => {
  restoreEnv()
  for (const os of servers.splice(0)) await os.close().catch(() => {})
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true })
})

function assertStrictZeroEgressCsp(csp: string): void {
  const directives = new Map(
    csp.split(';').map((part) => part.trim()).filter(Boolean).map((part) => {
      const [name = '', ...rest] = part.split(/\s+/)
      return [name.toLowerCase(), rest] as const
    }),
  )
  expect(directives.get('default-src')).toEqual(["'self'"])
  for (const dir of ['default-src', 'img-src', 'media-src', 'frame-src', 'connect-src', 'script-src']) {
    const sources = directives.get(dir) ?? []
    for (const src of sources) {
      expect(src, `CSP directive ${dir} must not permit external scheme/origin: ${src}`).not.toMatch(/^https?:|^wss?:|^\*$/i)
    }
  }
}

const silentHears: PeerHears = {
  own: () => ({ mic: null, face: null, screen: null }),
  say: () => {},
  changed: () => {},
  told: () => {},
}

describe('PDPL 2026 Invariant 1: zero external STUN/TURN under LOCAL_ONLY=1 and ZERO_EGRESS=1', () => {
  it('defaults /api/ice to [] (zero Cloudflare/Google STUN) under LOCAL_ONLY=1 and ZERO_EGRESS=1', async () => {
    const first = (): Held => bare({ name: 'Local House' }, { id: 'ann', name: 'Ann' })
    for (const mode of [{ LOCAL_ONLY: '1' }, { ZERO_EGRESS: '1' }] as const) {
      const data = makeTemp('os-pdpl-ice-')
      const os = await serve({
        keep: sqliteKeep(data),
        first,
        env: (name) => (mode as Record<string, string | undefined>)[name],
      })
      servers.push(os)
      const token = (await os.link('ann')).split('/').at(-1)!
      const door = await os.fetch(new Request(`${AT}/api/door`, {
        method: 'POST',
        headers: { origin: AT, 'content-type': 'application/json' },
        body: JSON.stringify({ link: token }),
      }), '192.0.2.10')
      const cookie = door.headers.get('set-cookie')!.split(';')[0]!
      const res = await os.fetch(new Request(`${AT}/api/ice`, { headers: { cookie } }), '192.0.2.10')
      expect(res.status).toBe(200)
      expect(await res.json()).toEqual({ ice: [], policy: serverPeerPolicy((name) => (mode as Record<string, string | undefined>)[name]) })
    }

    expect(resolveIce({ LOCAL_ONLY: '1' })).toEqual([])
    expect(resolveIce({ ZERO_EGRESS: '1' })).toEqual([])
  })

  it('planted-bug: fails closed if external STUN/TURN URLs (Cloudflare, Google, public hosts) are supplied under ZERO_EGRESS=1', async () => {
    const externalConfigs: Ice[][] = [
      [{ urls: 'stun:stun.cloudflare.com:3478' }],
      [{ urls: 'stun:stun.l.google.com:19302' }],
      [{ urls: ['stun:127.0.0.1:3478', 'turn:turn.example.com:3478'] }],
      [{ urls: 'turns:198.51.100.10:5349' }],
      [{ urls: 'stun:not-a-valid-host' }],
    ]

    for (const bad of externalConfigs) {
      expect(externalIceUrls(bad).length).toBeGreaterThan(0)
      expect(() => assertZeroEgressIce(bad)).toThrow(/ZERO_EGRESS=1/)
      expect(() => iceOf(JSON.stringify(bad), { ZERO_EGRESS: '1' })).toThrow(/ZERO_EGRESS=1/)
      expect(() => resolveIce({ ZERO_EGRESS: '1', ICE: JSON.stringify(bad) })).toThrow(/ZERO_EGRESS=1/)
      expect(() => resolveServerIce(bad, [], (k) => (k === 'ZERO_EGRESS' ? '1' : undefined))).toThrow(/ZERO_EGRESS=1/)
      expect(() => new Peer(false, bad, silentHears, { zeroEgress: true })).toThrow(/ZERO_EGRESS=1/)
    }

    // Real serve() rejects external ICE on boot when ZERO_EGRESS=1.
    const data = makeTemp('os-pdpl-serve-bad-ice-')
    const keep = sqliteKeep(data)
    try {
      await expect(
        serve({
          keep,
          first: () => bare({ name: 'Local House' }, { id: 'ann', name: 'Ann' }),
          ice: [{ urls: 'stun:stun.cloudflare.com:3478' }],
          env: (k) => (k === 'ZERO_EGRESS' ? '1' : undefined),
        }),
      ).rejects.toThrow(/ZERO_EGRESS=1/)
    } finally {
      await keep.close()
    }

    // Peer also honors process.env.ZERO_EGRESS=1 without explicit policy object.
    process.env.ZERO_EGRESS = '1'
    expect(() => new Peer(false, [{ urls: 'stun:stun.cloudflare.com:3478' }], silentHears)).toThrow(/ZERO_EGRESS=1/)
  })

  it('allows strictly local LAN/loopback ICE under ZERO_EGRESS=1 and strips external URLs under LOCAL_ONLY=1', () => {
    const localIce: Ice[] = [
      { urls: 'stun:127.0.0.1:3478' },
      { urls: 'turn:192.168.10.5:3478' },
      { urls: 'stun:10.20.0.2:3478' },
      { urls: 'stun:172.16.0.9:3478' },
      { urls: 'stun:[::1]:3478' },
      { urls: 'stun:localhost:3478' },
    ]
    for (const entry of localIce) expect(isLocalIceUrl(String(entry.urls))).toBe(true)
    expect(isLocalIceUrl('stun:stun.cloudflare.com:3478')).toBe(false)
    expect(isLocalIceUrl('stun:stun.l.google.com:19302')).toBe(false)
    expect(isLocalIceUrl('stun:192.0.2.5:3478')).toBe(false)

    expect(resolveIce({ ZERO_EGRESS: '1', ICE: JSON.stringify(localIce) })).toEqual(localIce)
    expect(() => new Peer(false, localIce, silentHears, { zeroEgress: true })).not.toThrow()

    const mixed: Ice[] = [
      { urls: 'stun:stun.cloudflare.com:3478' },
      { urls: ['stun:stun.l.google.com:19302', 'turn:192.168.10.5:3478'] },
    ]
    expect(resolveIce({ LOCAL_ONLY: '1', ICE: JSON.stringify(mixed) })).toEqual([
      { urls: ['turn:192.168.10.5:3478'] },
    ])
    expect(resolvePeerIce(mixed, { localOnly: true })).toEqual([
      { urls: ['turn:192.168.10.5:3478'] },
    ])
  })
})

describe('PDPL 2026 Invariant 2: strict zero-egress CSP forbids external https: origins', () => {
  it('emits ZERO_EGRESS_POLICY on answering() responses when ZERO_EGRESS=1', async () => {
    process.env.ZERO_EGRESS = '1'
    const fakeOs = {
      box: { all: () => [] },
      fetch: async () => new Response('ok'),
      shopHere: () => false,
    }
    const handler = answering(fakeOs, {}, async () => new Response('<html></html>', { headers: { 'content-type': 'text/html' } }))
    const response = await handler(new Request(`${AT}/`), '192.0.2.10')
    const csp = response.headers.get('content-security-policy') ?? ''
    expect(csp).toBe(ZERO_EGRESS_POLICY)
    assertStrictZeroEgressCsp(csp)
  })

  it('planted-bug: permissive default POLICY fails strict zero-egress CSP assertion', () => {
    expect(policyFor({ ZERO_EGRESS: '1' })).toBe(ZERO_EGRESS_POLICY)
    expect(policyFor({})).toBe(POLICY)
    // Prove the guard catches a planted regression to external https: origins.
    expect(() => assertStrictZeroEgressCsp(POLICY)).toThrow(/must not permit external/)
  })
})

describe('PDPL 2026 Invariant 3: COPIES backup directory refuses traversal, symlinks, and arbitrary system paths', () => {
  it('allows default DATA/copies, safe subdirectories inside DATA, and explicit non-system COPIES_ROOT', () => {
    const data = makeTemp('os-pdpl-data-')
    const customRoot = makeTemp('os-pdpl-backup-root-')

    expect(copiesOf(data, {})).toBe(join(data, 'copies'))
    expect(copiesOf(data, { COPIES: 'daily' })).toBe(join(data, 'daily'))
    expect(copiesOf(data, { COPIES: join(data, 'nested', 'nightly') })).toBe(join(data, 'nested', 'nightly'))
    expect(copiesOf(data, { COPIES_ROOT: customRoot, COPIES: join(customRoot, 'snap') })).toBe(join(customRoot, 'snap'))
    expect(copiesOf(data, { COPIES_ROOT: customRoot, COPIES: 'snap' })).toBe(join(customRoot, 'snap'))
  })

  it('planted-bug: fails closed on path traversal (..), system paths, outside paths, DATA root collision, and symlink escapes', () => {
    const data = makeTemp('os-pdpl-data-')
    const outside = makeTemp('os-pdpl-outside-')
    const escapeLink = join(data, 'copies-link')
    mkdirSync(outside, { recursive: true })
    symlinkSync(outside, escapeLink)

    const attacks: Array<[string, NodeJS.ProcessEnv]> = [
      ['relative parent traversal', { COPIES: '../outside' }],
      ['nested traversal', { COPIES: 'copies/../../etc' }],
      ['windows-style traversal', { COPIES: 'copies\\..\\..\\outside' }],
      ['arbitrary system /etc path', { COPIES: '/etc/bos-copies' }],
      ['system root /', { COPIES: '/' }],
      ['system /var/www', { COPIES: '/var/www/backups' }],
      ['arbitrary outside temp dir', { COPIES: outside }],
      ['DATA root itself (seal.key collision)', { COPIES: data }],
      ['symlink escape out of DATA', { COPIES: escapeLink }],
      ['symlink nested child escape', { COPIES: join(escapeLink, 'sub') }],
      ['null byte injection', { COPIES: 'copies\0evil' }],
      ['COPIES_ROOT pointing at /etc', { COPIES_ROOT: '/etc', COPIES: '/etc/backups' }],
      ['relative COPIES_ROOT', { COPIES_ROOT: 'relative/root', COPIES: 'copies' }],
      ['COPIES escaping explicit COPIES_ROOT', { COPIES_ROOT: outside, COPIES: data }],
    ]

    for (const [label, env] of attacks) {
      expect(() => copiesOf(data, env), `must reject: ${label}`).toThrow()
    }
  })
})
