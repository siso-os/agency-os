// @vitest-environment node
import { execFile } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { expect, it } from 'vitest'
import { checkButtons, checkDoors } from '../bin/client-verify/client-doors-and-buttons.mjs'
import { verifyRoutes } from '../bin/client-verify/route-contracts.ts'

const command = fileURLToPath(new URL('../bin/client-verify/client-doors-and-buttons.mjs', import.meta.url))

it('builds and verifies the real workspace with one Chrome and a fresh SQLite server', async () => {
  // What the check found stands on its stdout, and a red exit used to throw that away: say it.
  const { stdout } = await promisify(execFile)(process.execPath, [command], { timeout: 570_000 }).catch((wrong) => {
    throw new Error(`${wrong.message}\n${wrong.stdout || `nothing on stdout${wrong.killed ? ', stopped after 570 s' : ''}`}`, { cause: wrong })
  })
  expect(JSON.parse(stdout)).toMatchObject([
    { check: 'client-doors', status: 'held' },
    { check: 'client-buttons', status: 'held', found: expect.stringMatching(/orders: [1-9].*money: [1-9].*customers: [1-9]/) },
  ])
}, 600_000)

// Planted faults live only in this server. A working first action must not hide a broken second one.
async function fixture(run: (origin: string) => Promise<void>) {
  const server = createServer((req, res) => {
    if (req.url === '/health') {
      res.writeHead(500)
      res.end('Error: fixture\n    at render (fixture.js:1:2)')
    } else {
      const click = req.url?.includes('throwing') ? 'throw Error()'
        : req.url?.includes('failed') ? "fetch('/health')"
        : req.url?.includes('console') ? "console.error('fixture')" : ''
      res.setHeader('content-type', 'text/html')
      res.end(`<!doctype html><link rel="icon" href="data:,"><main>
        <button class="ws-do" onclick="this.textContent='Opened'">Open</button>
        <button class="ws-do" onclick="${click}">Next</button>
        </main>`)
    }
  })
  server.listen(0, '127.0.0.1')
  try {
    await once(server, 'listening')
    await run(`http://127.0.0.1:${(server.address() as AddressInfo).port}`)
  } finally {
    server.closeAllConnections()
    await new Promise<void>(resolve => server.close(() => resolve()))
  }
}

it('refuses a missing header, a server error with a trace and a private page returning 200', () =>
  fixture(async origin => {
    const result = await checkDoors({ origin, policy: "default-src 'self'" })
    expect(result.status).toBe('broken')
    expect(result.found).toContain('GET /: missing or incorrect x-content-type-options')
    expect(result.found).toContain('GET /health: expected 200, received 500')
    expect(result.found).toContain('GET /health: error trace')
    expect(result.found).toContain('GET /api/boot: expected 401, received 200')
    expect(result.found).not.toContain('fixture.js')
  }))

it.each([
  ['dead', 'had no effect'], ['throwing', 'uncaught exception'],
  ['failed', 'request failed (500)'], ['console', 'console error'],
] as const)(
  'refuses a %s second button', (id, reason) => fixture(async origin => {
    const result = await checkButtons({ origin }, [{ id, action: 'Open' }])
    expect(result).toMatchObject({ status: 'broken', found: expect.stringContaining('Next') })
    expect(result.found).toContain(reason)
  }))

it('refuses an empty contract or a remote origin before requesting anything', async () => {
  await expect(verifyRoutes('http://127.0.0.1', [])).rejects.toThrow(/nonempty/)
  await expect(verifyRoutes('https://example.org', [{ path: '/', status: 200 }])).rejects.toThrow(/loopback/)
  expect(await checkButtons({ origin: 'http://127.0.0.1' }, [])).toMatchObject({ status: 'broken' })
})
