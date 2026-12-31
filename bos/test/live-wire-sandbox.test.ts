// @vitest-environment node
// An address pasted into the page becomes a branded, clickable workspace with its costs, over real HTTP and with the network out of reach.
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { afterAll as after, beforeAll as before, test } from 'vitest'
import { answer, sandboxFor, serve } from '../bin/try-sandbox.mjs'

const CLI = join(import.meta.dirname, '../bin/try-sandbox.mjs')
process.env.SANDBOX_WORKSPACE = 'https://demo.example/workspace'
let at: Awaited<ReturnType<typeof serve>>
before(async () => { at = await serve(0) })
after(() => at.close())
const api = async (query: Record<string, string>): Promise<[number, any]> => { const r = await fetch(`${at.base}/api/sandbox?${new URLSearchParams(query)}`); return [r.status, await r.json()] }

test('an address answers with their brand, a balanced made-up business, a link to open and both sides of the cost', async () => {
  const [status, made] = await api({ url: 'https://lotus-coffee.example' })
  assert.equal(status, 200)
  assert.match(made.brand.brandName, /lotus/i)
  assert.equal(made.sandbox.ledgerSummary.isBalanced, true)
  assert.equal(made.sandbox.ledgerSummary.totalDebitsMinor, made.sandbox.ledgerSummary.totalCreditsMinor)
  assert.equal(made.sandbox.policy.outboundDisabled, true)
  assert.ok(Object.values(made.roi.conservationCheck).every(Boolean))
  assert.equal(BigInt(made.roi.saasMonthlyTotalMinor), made.roi.saasBreakdown.reduce((sum: bigint, one: { totalMonthlyMinor: string }) => sum + BigInt(one.totalMonthlyMinor), 0n))
  assert.ok(BigInt(made.roi.aiEstimatedUsageMonthlyMinor) > 0n && BigInt(made.roi.aiEffectiveMonthlyMinor) <= BigInt(made.roi.aiMonthlyCapMinor))
  const open = new URL(made.open)
  assert.equal(open.searchParams.get('name'), made.brand.brandName)
  assert.match(open.searchParams.get('look') ?? '', /^#[0-9a-f]{6}$/i)
})

test('the page shows the same thing to click, and says the figures are examples', async () => {
  const html = await (await fetch(`${at.base}/?url=lotus-coffee.example`)).text()
  assert.match(html, /<a class="go" href="https:[^"]+as=[a-z]+&amp;name=/)
  assert.match(html, /Example figures, not a quote/)
  assert.match(await (await fetch(at.base)).text(), /name="url"/)
})

test('the figures somebody types are the ones used, and nonsense is refused', async () => {
  const [, one] = await api({ url: 'lotus-coffee.example', seats: '3', seatPrice: '100', flat: '0' })
  assert.equal(one.roi.saasMonthlyTotalMinor, one.brand.currency === 'VND' ? '300' : '30000')
  for (const seats of ['-1', '1.5', '0', '1e3', '999999']) assert.equal((await api({ url: 'lotus-coffee.example', seats }))[0], 400, seats)
})

test('with no workspace to open there is no link', () => {
  const was = process.env.SANDBOX_WORKSPACE
  delete process.env.SANDBOX_WORKSPACE
  try { assert.equal((sandboxFor('lotus-coffee.example') as { open?: string | null }).open, null) } finally { process.env.SANDBOX_WORKSPACE = was }
})

test('đồng has examples of its own size', () => {
  const made = sandboxFor('https://ca-phe-sen.vn') as any
  assert.equal(made.brand.currency, 'VND')
  assert.equal(made.money.seatPrice, 1_500_000)
})

test('an address inside a network is refused, and what is typed never becomes markup', async () => {
  for (const url of ['http://127.0.0.1/', 'http://10.0.0.8', 'http://localhost', 'file:///etc/passwd', 'http://169.254.169.254/']) {
    const [status, made] = await api({ url })
    assert.deepEqual([status, made.ok], [422, false], url)
  }
  const html = await (await fetch(`${at.base}/?${new URLSearchParams({ url: '"><script>alert(1)</script>' })}`)).text()
  assert.ok(!html.includes('<script'))
  assert.equal((await fetch(at.base, { method: 'POST' })).status, 405)
  assert.equal((await fetch(`${at.base}/other`)).status, 404)
})

test('it answers in under 100 ms and never reaches for the network', async () => {
  const real = globalThis.fetch
  let calls = 0
  globalThis.fetch = () => { calls++; throw new Error('offline') }
  try {
    const ask = () => answer(new Request('http://x/api/sandbox?url=https://harbour-clinic.example')).text()
    await ask()
    const took: number[] = []
    for (let n = 0; n < 9; n++) { const from = performance.now(); await ask(); took.push(performance.now() - from) }
    const middle = took.sort((a, b) => a - b)[4]!
    assert.ok(middle < 100, `${middle} ms`)
  } finally { globalThis.fetch = real }
  assert.equal(calls, 0)
})

test('the command says the same, and fails on a refused address', () => {
  assert.equal(JSON.parse(execFileSync(process.execPath, [CLI, 'lotus-coffee.example'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })).ok, true)
  assert.equal(spawnSync(process.execPath, [CLI, 'http://localhost']).status, 1)
})
