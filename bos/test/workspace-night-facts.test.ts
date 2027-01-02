// @vitest-environment node
// The night that fills in empty product facts, on a real server with a made-up shop and a made-up web shop beside it.
import { afterEach, expect, it, vi } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import type { Held, House, Row, Table } from '../workspace/src/base/model.ts'
import { takeBack } from '../workspace/src/goods/runs.ts'
import { door } from '../workspace/src/server/own.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { patchShopJob } from '../workspace/src/shop-jobs/spec.ts'
import { evaluateAutoJobs } from '../workspace/src/watch/auto-jobs.ts'
import { Browser, came, folder, shutAll } from './workspace-ways-kit.ts'

const opened: Served[] = []
afterEach(async () => { for (const one of opened.splice(0)) await one.close(); await shutAll() })
const base = { by: 'ann', at: 1 }
const GOODS: Table = { ...base, id: 'goods', name: 'Goods', one: 'thing', icon: 'Box', order: 1, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'code', name: 'Code', type: 'text' }, { id: 'left', name: 'Left', type: 'number' }, { id: 'price', name: 'Price', type: 'money' }, { id: 'hue', name: 'Colour', type: 'text' }], stock: { field: 'left', moves: [] }, sell: { price: 'price', code: 'code' } }
const thing = (id: string, values: Row['values'] = {}): Row => ({ ...base, made: 1, id, table: 'goods', order: 1, values: { name: id, code: id, price: 5, ...values } })
const SAYS = [{ code: 'A', says: [['Color', 'Red'], ['Price', '1']] as [string, string][] }, { code: 'B', says: [['Color', 'Blue']] as [string, string][] }]
async function open({ on = true, facts = vi.fn(async () => SAYS as never), env = {} as Record<string, string> } = {}) {
  // Schedule 12h away from the current UTC minute so startup ticks never auto-run the job before `run(os)` does.
  const away = (Math.floor((Date.now() % 86_400_000) / 60_000) + 12 * 60) % (24 * 60)
  const start = bare({ name: 'Shop', currency: 'EUR', zone: 'UTC' }, { id: 'ann', name: 'Ann' }), house = { ...start.house![0]!, ...(on ? { shopJobs: patchShopJob(undefined, 'product_facts', { enabled: true, at: away }) } : {}) } as House
  const first = (): Held => ({ ...start, house: [house], table: [GOODS], row: [thing('A'), thing('B', { hue: 'Green' })], person: [...start.person!, { id: 'bob', name: 'Bob', role: '', team: '', email: 'bob@team.test', access: 'member' }] })
  const os = await serve({ keep: sqliteKeep(folder()), first, env: (name) => env[name], own: { webshop: { open: door(() => Response.json({})), facts, keys: { name: 'Web shop', line: ['', ''], fields: [] } } } }); opened.push(os)
  return { os, facts }
}
const run = async (os: Served, who = 'ann') => (await (await came(os, who)).ask('POST', '/api/auto-jobs/action', { kind: 'run', target: 'shop_job:product_facts' })).status
const hues = (os: Served) => ['A', 'B'].map((id) => os.box.one('row', id)!.values.hue)

it('is off until an owner switches it on, and nobody calls that a job that stopped', async () => {
  const { os, facts } = await open({ on: false }); expect(await run(os)).toBe(200)
  expect(facts).not.toHaveBeenCalled(); expect(hues(os)).toEqual([undefined, 'Green']); expect(os.box.all('factNight')).toEqual([])
  expect(evaluateAutoJobs({ box: os.box, now: Date.now(), runs: [] }).items.filter((one) => one.id.startsWith('shop_job:product_facts'))).toEqual([])
})
it('fills what is empty, tells the owner, and one press of the owner takes it back', async () => {
  const { os } = await open(); expect(await run(os, 'bob')).toBe(403); expect(await run(os)).toBe(200)
  expect(hues(os)).toEqual(['Red', 'Green']); expect(os.box.one('row', 'A')!.values.price).toBe(5); expect(os.box.all('factNight')).toMatchObject([{ by: 'server', fills: [{ field: 'hue', value: 'Red', from: 'store', ref: 'Web shop', rows: ['A'] }] }])
  const told = os.box.all('notice').filter((one) => one.via === 'shop-job:product_facts'); expect(told.map(({ to, href }) => [to, href])).toEqual([['ann', '#/goods/runs']]); expect(os.box.one('house', 'house')!.shopJobs!.runs!.product_facts).toMatchObject({ status: 'ok', found: 1 })
  // The owner's own page takes it back, as the button does.
  const { Box } = await import('../workspace/src/base/box.ts'), ann = await came(os, 'ann'), { all: _all, ...rest } = await ann.say<{ held: Held; all?: unknown }>('GET', '/api/all'); void _all
  const page = new Box({ rules: true, read: async () => rest.held, write: async (changes) => { const said = await ann.ask('POST', '/api/changes', { changes }); if (!said.ok) throw new Error(await said.text()) } }, rest.held); page.me = 'ann'
  expect(takeBack(page, `night/${os.box.all('factNight')[0]!.id}`)).toBe(1); expect((await page.settled()).state).toBe('saved')
  expect(hues(os)).toEqual([undefined, 'Green']); expect(os.box.one('house', 'house')!.shopJobs!.overrides!.product_facts!.enabled).toBe(false)
})
it('goes on without a web shop that cannot be read, and says so', async () => {
  const quiet = vi.spyOn(console, 'error').mockImplementation(() => {}); const { os } = await open({ facts: vi.fn(async () => { throw new Error('500') }) }); expect(await run(os)).toBe(200); quiet.mockRestore()
  expect(hues(os)).toEqual([undefined, 'Green']); expect(os.box.one('house', 'house')!.shopJobs!.runs!.product_facts).toMatchObject({ status: 'quiet' }); expect(os.box.one('house', 'house')!.shopJobs!.runs!.product_facts!.note).toContain('Web shop')
})
it('asks nobody outside on a server that may not', async () => { const { os, facts } = await open({ env: { ZERO_EGRESS: '1' } }); await run(os); expect(facts).not.toHaveBeenCalled(); expect(os.box.all('factNight')).toEqual([]) })
it('a colleague never gets the record of a night, which names suppliers', async () => { const { os } = await open(); await run(os); const all = JSON.stringify(await (await (await came(os, 'bob')).ask('GET', '/api/all')).json()); expect(all).toContain('"hue":"Red"'); expect(all).not.toContain('"fills"') })
void Browser
