import { expect, it, vi } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { openStalls } from '../workspace/src/server/stalls.ts'
import { mayWrite } from '../workspace/src/server/sight.ts'
import type { Outway } from '../workspace/src/goods-stalls/stalls.ts'
import { shopHeld } from './shop-goods.ts'

function setup() {
  const data = shopHeld()
  for (const row of data.row!) row.values.photo = 'https://pictures.example/one.webp'
  const box = new Box(memorySource(), data)
  const was = box.put('stall', { id: 'other', way: 'wire', key: 'k'.repeat(24), name: 'Market', keep: 1, by: 'me', at: 1, on: false })
  const store = new Map<string, string>(), secrets = {
    get: async (key: string) => store.get(key) ?? null, put: async (k: string, value: string) => { store.set(k, value) },
    take: async () => null, list: async () => [],
  }
  const remote = new Map<string, number>(), send = vi.fn<NonNullable<Outway['sendFields']>>(async row => {
    if (row.cents !== undefined) remote.set(row.code, row.cents)
  })
  const way: Outway = { id: 'wire', name: ['Market', 'Chợ'], send: async () => { throw new Error('Unexpected full update') },
    readBack: async code => ({ cents: remote.get(code) ?? 100, n: 42 }), sendFields: send }
  let stopped = false
  const service = openStalls({ keep: { secrets }, box, ways: () => [way], inTurn: run => run(), blocked: () => stopped })
  const review = (action: string, extra: Record<string, unknown> = {}, by = 'me') =>
    service.review(by, { id: was.id, action, prices: true, stock: true, ...extra })
  const preview = async (extra = {}) => (await review('preview', extra)).json() as Promise<{ stamp: string; baseline: number; changes: unknown[] }>
  const enable = async (extra = {}) => review('enable', { ...extra, stamp: (await preview(extra)).stamp })
  const change = (id: string, price: number) => box.patch('row', id, { values: { ...box.one('row', id)!.values, price } })
  return { box, was, way, send, secrets, change, preview, enable, review, stop: () => { stopped = true }, run: () => service.run(new AbortController().signal) }
}

it('requires a human owner and the exact reviewed catalogue, even when someone edits the record directly', async () => {
  const { was, box, preview, review, change } = setup()
  expect((await review('preview', {}, 'nobody')).status).toBe(403)
  expect(mayWrite(box, 'me', { of: 'stall', was, now: { ...was, on: true } })).not.toBe(true)
  expect((await review('enable')).status).toBe(400)
  const { stamp, baseline } = await preview()
  expect(baseline).toBeGreaterThan(0)
  change('pan', 40)
  expect((await review('enable', { stamp })).status).toBe(409)
  expect(box.one('stall', was.id)?.on).toBe(false)
})
it('sends only a reviewed test price, checks it, stays paused and consumes the review', async () => {
  const { box, was, send, review, preview, run } = setup()
  const test = { stamp: (await preview()).stamp, code: 'BK-101' }
  expect((await review('test', test)).status).toBe(200)
  expect((await review('test', test)).status).toBe(409)
  expect(await run()).toBe(0)
  expect(send).toHaveBeenCalledTimes(1)
  expect(send.mock.calls[0]![0]).toEqual({ code: 'BK-101', cents: 4900, currency: 'GBP', command: expect.any(String) })
  expect(box.one('stall', was.id)).toMatchObject({ on: false, sync: { test: { state: 'verified' } } })
})
it('blocks another test while one is pending and abandons a moved price', async () => {
  const { way, send, review, preview, change } = setup()
  const test = { stamp: (await preview()).stamp, code: 'BK-101' }
  let begin!: () => void, finish!: () => void
  const started = new Promise<void>(resolve => { begin = resolve }), release = new Promise<void>(resolve => { finish = resolve })
  way.readBack = async () => { begin(); await release; return { n: 2, cents: 10 } }
  const first = review('test', test)
  await started
  expect((await review('test', test)).status).toBe(409)
  change('kettle-red', 55)
  finish()
  expect((await first).status).toBe(502)
  expect(send).not.toHaveBeenCalled()
})
it('baselines without publishing, excludes switched-off fields and sends a price reversal', async () => {
  const { enable, send, run, change, review, preview } = setup()
  expect((await enable({ stock: false })).status).toBe(200)
  expect(await run()).toBe(0)
  for (const price of [39, 38, 39]) {
    change('pan', price)
    expect(await run()).toBe(1)
    expect(await run()).toBe(0)
  }
  expect(send.mock.calls.map(([v]) => v.cents)).toEqual([3900, 3800, 3900])
  expect(send.mock.calls.some(([v]) => 'n' in v)).toBe(false)
  expect(new Set(send.mock.calls.map(([v]) => v.command)).size).toBe(3)
  await review('pause')
  change('pan', 41)
  expect(await run()).toBe(0)
  expect((await preview()).changes).toMatchObject([{ code: 'AL-20', cents: 4100, was: { cents: 3900 } }])
})
it('rechecks the switch after saving intent and never converts a pause to zero stock', async () => {
  const { enable, send, run, change, review, secrets } = setup()
  await enable()
  change('pan', 41); change('pot', 75)
  const save = secrets.put
  secrets.put = async (k, value) => { await save(k, value); await review('pause') }
  expect(await run()).toBe(0)
  expect(send).not.toHaveBeenCalled()
})
it('honours the outbound hold and refuses a partial write on a whole-record connector', async () => {
  const { review, stop, way } = setup()
  delete way.sendFields
  expect((await review('preview', { stock: false })).status).toBe(400)
  stop()
  expect((await review('preview')).status).toBe(503)
})

it('does not send a value that moved while the intent was saved', async () => {
  const { enable, send, run, change, secrets } = setup()
  await enable()
  change('pan', 41)
  const save = secrets.put
  secrets.put = async (k, value) => { await save(k, value); change('pan', 43) }
  expect(await run()).toBe(0)
  expect(send).not.toHaveBeenCalled()
  expect(await run()).toBe(1)
  expect(send.mock.calls[0]![0].cents).toBe(4300)
})

it('uses an explicitly selected shop’s limits at dispatch, even after a stock decision changes', async () => {
  const { box, send, run, enable, review } = setup()
  box.patch('house', 'house', { sellsTheirs: true })
  const site = box.one('site', 'shop')!
  const limit = (mode: 'in' | 'ask') => box.patch('site', site.id, { shop: { ...site.shop, availability: {
    buffer: 1, cap: 10, days: 2, available: 5, reviewed: 'review', locks: { pan: { mode, by: 'me', at: 1 } },
  } } })
  expect((await review('preview', { shop: 'missing' })).status).toBe(409)
  limit('in')
  expect((await enable({ shop: site.id })).status).toBe(200)
  expect(await run()).toBe(0)
  limit('ask')
  expect(await run()).toBe(1)
  expect(send.mock.calls[0]![0]).toMatchObject({ code: 'AL-20', n: 0 })
  expect(await run()).toBe(0)
  box.patch('site', site.id, { shop: site.shop })
  expect(await run()).toBe(0)
  expect(send).toHaveBeenCalledTimes(1)
})
