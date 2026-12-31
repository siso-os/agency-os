// Planted-fault verification suite for Wave 1 wiring and integrity invariants.
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Hono } from 'hono'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ClaySpot } from '../src/scenery/clay.tsx'
import type { BlockHost, BlockUser } from '../../host/src/index.ts'
import { configFromEnv, createSsoBlock } from '../../sso/src/server.ts'
import type { World } from '../workspace/src/base/line.ts'
import type { Change, Held, House, Journal, Kind } from '../workspace/src/base/model.ts'
import { Nothing } from '../workspace/src/base/nothing.tsx'
import { assertBalanced, isBalanced, missing, wrongJournal } from '../workspace/src/books/journal.ts'
import { wayUp } from '../workspace/src/found/plain.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { purposeUploads } from '../workspace/src/server/purpose-upload.ts'
import { serve } from '../workspace/src/server/server.ts'
import { AT, KEY, came, edit, folder, shutAll, team } from './workspace-ways-kit.ts'

afterEach(shutAll)

const world = (held: Held): World => ({
  all: (of: Kind) => (held[of] ?? []) as never,
  one: (of: Kind, id: string | null | undefined) =>
    (held[of] as { id: string }[] | undefined)?.find((one) => one.id === id) as never,
})

const HOUSE = {
  id: 'house',
  currency: 'USD',
  lang: 'en',
  book: { on: '2026-06-30', cash: 100_00, bank: 1000_00 },
  ledger: { on: true },
} as unknown as House

describe('wave 1 integrity invariants', () => {
  it('(a) refuses unbalanced or non-integer journal entries at write time', () => {
    const here = world({ house: [HOUSE] })

    expect(isBalanced({ lines: [['cash', 100], ['sales', -100]] })).toBe(true)
    expect(isBalanced({ lines: [['cash', 100], ['sales', -99]] })).toBe(false)
    expect(isBalanced({ lines: [['cash', 10.5], ['sales', -10.5]] })).toBe(false)

    expect(() => assertBalanced({ paper: 'sale/ok', lines: [['cash', 500], ['sales', -500]] })).not.toThrow()
    expect(() => assertBalanced({ paper: 'sale/off', lines: [['cash', 500], ['sales', -499]] })).toThrow(/Unbalanced journal entry sale\/off/)
    expect(() => assertBalanced({ paper: 'sale/float', lines: [['cash', 10.5], ['sales', -10.5]] })).toThrow(/non-integer/)

    expect(() =>
      missing(here, [{ key: 'sale/bad', day: '2026-07-02', lines: [['customers', 1000], ['sales', -900]] }], '2026-07-10'),
    ).toThrow(/Unbalanced journal entry sale\/bad/)

    const badJournal: Journal = {
      id: '1',
      upto: '2026-07-10',
      by: 'ann',
      at: 1,
      entries: [{ paper: 'sale/bad', day: '2026-07-02', lines: [['customers', 1000], ['sales', -999]] }],
    }
    const change: Change = { id: 'c1', of: 'journal', item: '1', was: null, now: badJournal, by: 'ann', at: 1 }
    expect(wrongJournal(here, [change], '2026-07-10')).toBe(true)
  })

  it('(b) strips GPS EXIF metadata from JPEG uploads passing through purpose-upload while keeping orientation', async () => {
    const exif = [
      ...new TextEncoder().encode('Exif'), 0, 0,
      0x4d, 0x4d, 0, 42, 0, 0, 0, 8,
      0, 1, 1, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0,
      ...new TextEncoder().encode('GPS 51.5074,-0.1278'),
    ]
    const jpegWithGps = new Uint8Array([
      0xff, 0xd8,
      0xff, 0xe0, 0, 4, 1, 1,
      0xff, 0xe1, 0, exif.length + 2, ...exif,
      0xff, 0xda, 0, 2, 9, 9,
      0xff, 0xd9,
      ...new TextEncoder().encode('GPS trailing payload'),
    ])

    const store = sqliteKeep(folder())
    const { keep, wrap } = purposeUploads(store)
    const os = await serve({ keep, first: team, seal: KEY })
    os.fetch = wrap(os.fetch)
    try {
      const bob = await came(os, 'bob')
      const res = await os.fetch(new Request(`${AT}/api/files/avatar-gps?purpose=avatar&name=portrait.jpg`, {
        method: 'PUT',
        headers: {
          origin: AT,
          cookie: `bos=${bob.jar.get('bos')}`,
          'content-type': 'image/jpeg',
        },
        body: new Blob([jpegWithGps]).stream(),
        duplex: 'half',
      } as RequestInit))
      expect(res.status).toBe(200)

      const stored = await keep.file('avatar-gps')
      expect(stored).not.toBeNull()
      expect(stored!.type).toBe('image/jpeg')
      const decoded = new TextDecoder('latin1').decode(stored!.bytes)
      expect(decoded).not.toContain('GPS')
      expect(stored!.bytes[0]).toBe(0xff)
      expect(stored!.bytes[1]).toBe(0xd8)
      const app1 = stored!.bytes.indexOf(0xe1)
      expect(app1).toBeGreaterThan(0)
      expect(wayUp(stored!.bytes.subarray(app1 + 3))).toBe(6)
    } finally {
      await os.close()
    }
  })

  it('(c) rejects cross-scheme origins and Sec-Fetch-Site: cross-site on state-changing requests while allowing valid same-origin requests', async () => {
    const os = await serve({ keep: sqliteKeep(folder()), first: team, seal: KEY, address: 'https://team.test' })
    try {
      const link = (await os.link('ann')).split('/').at(-1)!
      const signIn = await os.fetch(new Request('https://team.test/api/door', {
        method: 'POST',
        headers: { origin: 'https://team.test', 'content-type': 'application/json' },
        body: JSON.stringify({ link }),
      }))
      expect(signIn.status).toBe(200)
      const cookie = signIn.headers.get('set-cookie')!.split(';')[0]!
      const ann = os.box.one('person', 'ann')!
      const body = JSON.stringify({ changes: [edit('person', ann, { ...ann, role: 'Director' })] })

      // Cross-scheme downgrade (http:// against https://) must be rejected.
      const crossScheme = await os.fetch(new Request('https://team.test/api/changes', {
        method: 'POST',
        headers: { origin: 'http://team.test', cookie, 'content-type': 'application/json' },
        body,
      }))
      expect(crossScheme.status).toBe(403)

      // Cross-site fetch metadata must be rejected even if origin matches.
      const crossSite = await os.fetch(new Request('https://team.test/api/changes', {
        method: 'POST',
        headers: {
          origin: 'https://team.test',
          'sec-fetch-site': 'cross-site',
          cookie,
          'content-type': 'application/json',
        },
        body,
      }))
      expect(crossSite.status).toBe(403)

      // Valid same-origin request succeeds.
      const valid = await os.fetch(new Request('https://team.test/api/changes', {
        method: 'POST',
        headers: {
          origin: 'https://team.test',
          'sec-fetch-site': 'same-origin',
          cookie,
          'content-type': 'application/json',
        },
        body,
      }))
      expect(valid.status).toBe(200)
    } finally {
      await os.close()
    }
  })

  it('(d) enforces SSO revocation and sign-out immediately with 0ms lag under the default 10s user cache', async () => {
    const activeUsers: Array<BlockUser & { active: boolean }> = [
      { id: 'u1', username: 'alice', name: 'Alice', roles: ['MARKETING'] , active: true },
    ]
    const tickets = new Map<string, { app: string; user_id: string; next: string; used: boolean }>()
    const sessions = new Map<string, { app: string; user_id: string; revoked: boolean }>()

    const fakePool = {
      async query(sql: string, params: unknown[] = []) {
        if (sql.includes('INSERT INTO sso.gate_tickets')) {
          tickets.set(String(params[0]), { app: String(params[1]), user_id: String(params[2]), next: String(params[3]), used: false })
          return { rows: [], rowCount: 1 }
        }
        if (sql.includes('UPDATE sso.gate_tickets SET used_at=now()')) {
          const t = tickets.get(String(params[0]))
          if (!t || t.app !== String(params[1]) || t.used) return { rows: [], rowCount: 0 }
          t.used = true
          return { rows: [{ user_id: t.user_id, next: t.next }], rowCount: 1 }
        }
        if (sql.includes('INSERT INTO sso.gate_sessions')) {
          sessions.set(String(params[0]), { app: String(params[1]), user_id: String(params[2]), revoked: false })
          return { rows: [], rowCount: 1 }
        }
        if (sql.includes('SELECT user_id FROM sso.gate_sessions')) {
          const s = sessions.get(String(params[0]))
          if (!s || s.app !== String(params[1]) || s.revoked) return { rows: [], rowCount: 0 }
          return { rows: [{ user_id: s.user_id }], rowCount: 1 }
        }
        if (sql.includes('UPDATE sso.gate_sessions SET revoked_at=now() WHERE token_hash=$1')) {
          const s = sessions.get(String(params[0]))
          if (s) s.revoked = true
          return { rows: [], rowCount: s ? 1 : 0 }
        }
        if (sql.includes('UPDATE sso.gate_sessions SET revoked_at=now() WHERE user_id=$1')) {
          let count = 0
          for (const s of sessions.values()) if (s.user_id === String(params[0]) && !s.revoked) { s.revoked = true; count += 1 }
          return { rows: [], rowCount: count }
        }
        return { rows: [], rowCount: 0 }
      },
    }

    const cfg = configFromEnv({
      SSO_ID_PREFIX: 'demo',
      SSO_HOST_URL: 'https://os.test',
      SSO_WATCH_PUBLIC_URL: 'https://watch.test',
    })
    // Default peopleCacheMs (10_000ms) — no peopleCacheMs: 0 override!
    const block = createSsoBlock({ config: cfg })
    const app = new Hono()
    const host: BlockHost = {
      pool: fakePool as never,
      user: () => activeUsers[0]!,
      can: () => true,
      users: async () => activeUsers.map((u) => ({ ...u })),
    }
    block.mount(app, host)

    const issueCookie = async () => {
      const ve = await app.request('/api/b/sso/ve', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ app: 'watch', next: '/' }),
      })
      expect(ve.status).toBe(200)
      const cb = new URL(((await ve.json()) as { redirect: string }).redirect)
      const back = await app.request(`${cb.pathname}${cb.search}`)
      expect(back.status).toBe(302)
      return back.headers.get('set-cookie')!.split(';')[0]!
    }

    const frozenNow = Date.now()
    const clock = vi.spyOn(Date, 'now').mockReturnValue(frozenNow)
    try {
      // 1. Warm the 10s user cache, then lock user + invalidate at the exact same millisecond (0ms lag).
      const cookie1 = await issueCookie()
      expect((await app.request('/sso/watch/gate', { headers: { cookie: cookie1, 'x-forwarded-uri': '/' } })).status).toBe(200)
      activeUsers[0]!.active = false
      block.invalidateUser('u1')
      expect((await app.request('/sso/watch/gate', { headers: { cookie: cookie1, 'x-forwarded-uri': '/' } })).status).toBe(302)

      // 2. Reactivate, warm cache again, then sign out via /api/b/sso/signout at the exact same millisecond.
      activeUsers[0]!.active = true
      block.invalidateUser('u1')
      const cookie2 = await issueCookie()
      expect((await app.request('/sso/watch/gate', { headers: { cookie: cookie2, 'x-forwarded-uri': '/' } })).status).toBe(200)
      const out = await app.request('/api/b/sso/signout', { method: 'POST' })
      expect(out.status).toBe(200)
      expect((await app.request('/sso/watch/gate', { headers: { cookie: cookie2, 'x-forwarded-uri': '/' } })).status).toBe(302)
    } finally {
      clock.mockRestore()
    }
  })

  it('(e) reserves the clay space without requesting artwork during server rendering', () => {
    const clayHtml = renderToStaticMarkup(
      createElement(Nothing, { scene: 'all-done', title: 'All caught up', line: 'Nothing left today.' }),
    )
    expect(clayHtml).toContain('class="ws-nothing"')
    expect(clayHtml).toContain('data-scene="all-done"')
    expect(clayHtml).toContain('ws-clay-scene')
    expect(clayHtml).toContain('aria-hidden="true"')

    const directClay = renderToStaticMarkup(createElement(ClaySpot, { name: 'checklist-board', size: 184 }))
    expect(directClay).toContain('data-clay="checklist-board"')
    expect(directClay).toContain('cl-base')
    expect(directClay).toContain('cl-paint')
    expect(directClay).toContain('checklist-board.webp')
    expect(directClay).toContain('checklist-board-mask.webp')

    const customer = renderToStaticMarkup(
      createElement(Nothing, { scene: 'team-table', picture: 'customers', title: 'No customers yet' }),
    )
    expect(customer).toContain('ws-clay-scene')
    expect(customer).not.toContain('<img')
    expect(customer).not.toContain('.webp')
  })

  it('(f) data-os business-os Cmd+K search block enables semantic search instead of hard-disabling nearest=0', ({ skip }) => {
    const blockPath = fileURLToPath(new URL('../../../data-os/business-os/block.tsx', import.meta.url))
    if (!existsSync(blockPath)) skip('This check needs the sibling data-os search block')
    const source = readFileSync(blockPath, 'utf8')
    expect(source).not.toContain('nearest=0')
    expect(source).not.toContain('quick=1')
    expect(source).toContain('/api/find?v=2&limit=8&nearest=1')
  })
})
