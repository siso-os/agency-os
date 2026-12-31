// @vitest-environment node
// An order from a dealer's page, a partner's own page and the customers only some may see, asked of a server that runs: pressed twice, by two people at
// once, with a price of last week, and by somebody who should never have heard of them.
import { afterEach, describe, expect, it } from 'vitest'
import type { Change, Held, House, Order, OrderLine, Payment, Row, Table } from '../workspace/src/base/model.ts'
import { AT, came, edit, open, shutAll, team, type Browser, type Os } from './workspace-ways-kit.ts'

afterEach(shutAll)
const base = { by: 'ann', at: 1 }, made = { ...base, made: 1, order: 1 }, DAY = 86_400_000, NOW = Date.now()
const FIRMS = { ...base, id: 'firms', name: 'Firms', one: 'firm', icon: 'Table2', order: 1, use: 'customers', views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'mail', name: 'Email', type: 'email' }, { id: 'phone', name: 'Phone', type: 'phone' }] } as unknown as Table
const GOODS = { ...base, id: 'goods', name: 'Goods', one: 'thing', icon: 'Table2', order: 2, views: [], sell: { price: 'price', online: 'web' }, stock: { field: 'left', cost: 'cost', moves: [] }, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'price', name: 'Price', type: 'money' }, { id: 'cost', name: 'Cost', type: 'money' }, { id: 'left', name: 'Left', type: 'number' }, { id: 'web', name: 'On the web', type: 'check' }] } as unknown as Table
const line = (id: string, price: number): OrderLine => ({ id, words: 'Oak chair', count: 1, price, tax: '0', stock: 'chair' })
const over = (id: string, row: string, price: number, more: Partial<Order> = {}) => ({ id, number: `N-${id}`, who: row, row, state: 'over', currency: 'GBP', lines: [line(`${id}1`, price)], steps: [{ id: `${id}s`, to: 'over', by: 'ann', at: NOW - 2 * DAY }], by: 'ann', at: NOW - 2 * DAY, ...more }) as Order
const first = (): Held => { const held = team(); return { ...held, house: [{ ...(held.house![0] as House), currency: 'GBP', payto: { holder: 'Hearth', bank: 'B', number: '12345678' }, partners: { bps: 500 }, groups: [{ id: 'g', name: 'Dealers', less: '10', is: 'dealer', hush: [] }] } as House], table: [FIRMS, GOODS],
  row: ([['alder', 'Alderwall'], ['birch', 'Birch'], ['cedar', 'Cedarname']].map(([id, name]) => ({ ...made, id, table: 'firms', values: { name, mail: `${id}@x.test`, phone: '' } })) as unknown as Row[]).concat([{ ...made, id: 'chair', table: 'goods', values: { name: 'Oak chair', price: 100, cost: 40, left: 50, web: true } }] as unknown as Row[]),
  buyer: [{ id: 'alder', code: 'CALDER', group: 'g', page: true, people: [{ id: 'p', name: 'Pat Alderperson', main: true, yes: { at: 1, by: 'ann' }, ...base }], firm: { name: 'Alder Ltd', tax: '0312345678', place: '1 High Street' }, ...base }, { id: 'birch', code: 'CBIRCH', page: true, partner: { bps: 500 }, ...base }, { id: 'cedar', code: 'CCEDAR', sent: [{ id: 's', row: 'birch', ...base }], ...base }] as never,
  order: [over('c1', 'cedar', 10_000, { lines: [{ id: 'c11', words: 'Fitting', count: 1, price: 10_000, tax: '0' }] }), over('a1', 'alder', 9_000)], payment: [{ id: 'pc', dir: 'in', for: 'rest', order: 'c1', way: 'transfer', amount: 10_000, currency: 'GBP', by: 'ann', at: NOW - DAY } satisfies Payment] } }

class Street {
  jar = new Map<string, string>(); readonly os: Os
  constructor(os: Os) { this.os = os }
  async go(method: string, path: string, form?: Record<string, string>) {
    const said = await this.os.fetch(new Request(AT + path, { method, headers: { ...(method === 'GET' ? {} : { origin: AT, 'content-type': 'application/x-www-form-urlencoded' }), ...(this.jar.size ? { cookie: [...this.jar].map(([name, one]) => `${name}=${one}`).join('; ') } : {}) }, body: form ? new URLSearchParams(form).toString() : undefined }), '203.0.113.1')
    for (const one of said.headers.getSetCookie()) { const [, name, value] = /^([^=]+)=([^;]*)/.exec(one)!; if (value) this.jar.set(name!, value); else this.jar.delete(name!) }
    return { status: said.status, text: await said.text(), to: said.headers.get('location') }
  }
}
async function start() {
  const os = await open(undefined, { first, address: AT }), ann = await came(os, 'ann')
  const enter = async (row: string) => { const { link } = await ann.say<{ link: string }>('POST', '/api/trade/link', { row }), one = new Street(os); expect((await one.go('POST', new URL(link).pathname, {})).status).toBe(303); return one }
  return { os, ann, enter }
}
const asked = (os: Os) => os.box.all('order').filter((one) => one.from === 'trade')

describe('an order from their page', () => {
  it('goes in at the price they saw, once however often it is sent, and never at one they typed', async () => {
    const { os, enter } = await start(), one = await enter('alder'), page = (await one.go('GET', '/t/prices')).text; expect(page).toMatch(/name="n-chair"/); const seen = /name="s-chair" value="(\d+)"/.exec(page)![1]!; expect(seen).toBe('9000')
    for (let n = 0; n < 3; n++) expect((await one.go('POST', '/t/prices', { 'n-chair': '2', 's-chair': seen, once: 'k1', note: 'By the side door', price: '1' })).to).toMatch(/said=ordered/)
    expect(asked(os)).toHaveLength(1); expect(asked(os)[0]).toMatchObject({ row: 'alder', state: 'draft', lines: [{ stock: 'chair', count: 2, price: 9_000 }] }); expect(Object.values(asked(os)[0]!.saw!.prices)).toEqual([9_000])
  })
  it('a price that moved while they looked is shown to them, not charged', async () => {
    const { os, enter } = await start(), one = await enter('alder'); os.box.patch('row', 'chair', { values: { ...os.box.one('row', 'chair')!.values, price: 200 } } as never)
    const said = await one.go('POST', '/t/prices', { 'n-chair': '2', 's-chair': '9000', once: 'k' }); expect(said.to).toBeNull(); expect(said.text).toMatch(/name="s-chair" value="18000"/); expect(said.text).toMatch(/name="n-chair"[^>]*value="2"|value="2"[^>]*name="n-chair"/); expect(asked(os)).toHaveLength(0)
  })
  it('nothing, minus something, half of something and goods that are not sold make no order', async () => {
    const { os, enter } = await start(), one = await enter('alder'); for (const n of ['0', '-1', '0.5', '1e9', '99999', 'x']) await one.go('POST', '/t/prices', { 'n-chair': n, 's-chair': '9000', once: n }); await one.go('POST', '/t/prices', { 'n-alder': '1', 's-alder': '1', once: 'q' }); expect(asked(os)).toHaveLength(0)
  })
  it('two people say yes at the same moment: one order, one invoice, at the price they saw', async () => {
    const { sayYes } = await import('../workspace/src/trade/acts.ts'), { Box } = await import('../workspace/src/base/box.ts'), { memorySource } = await import('../workspace/src/base/browser.ts')
    const { os, ann, enter } = await start(), olga = await came(os, 'olga'), one = await enter('alder'); await one.go('POST', '/t/prices', { 'n-chair': '2', 's-chair': '9000', once: 'k' }); os.box.patch('row', 'chair', { values: { ...os.box.one('row', 'chair')!.values, price: 200 } } as never)
    const id = asked(os)[0]!.id
    const press = async (who: Browser, name: string) => { const { held } = await who.say<{ held: Held }>('GET', '/api/all'), source = memorySource(), here = new Box(source, { ...held, house: [{ ...held.house![0]!, me: name }] } as Held), had = { order: here.one('order', id)!, bills: new Set(here.all('bill').map((each) => each.id)) }; expect(sayYes(here, id)).toBe('sent'); expect(sayYes(here, id)).toBe('twice')
      const bills = here.all('bill').filter((each) => !had.bills.has(each.id)); expect(bills).toHaveLength(1); return () => who.put(edit('order', had.order, here.one('order', id)!), edit('bill', null, bills[0]!)) }
    const both = await Promise.all([press(ann, 'ann'), press(olga, 'olga')]), said = await Promise.all(both.map((go) => go())); expect(said.map((each) => each.status).sort()[0]).toBe(200)
    const bills = os.box.all('bill').filter((each) => each.order === id); expect(bills).toHaveLength(1); expect(bills[0]).toMatchObject({ state: 'sent', lines: [{ price: 9_000, count: 2 }] }); expect(os.box.one('order', id)!.state).toBe('confirmed'); expect(os.box.one('order', id)!.steps).toHaveLength(1)
  })
})

describe('the page of a partner', () => {
  it('says how many came and what is theirs, and nobody’s name', async () => {
    const { enter } = await start(), one = await enter('birch'), page = (await one.go('GET', '/t/sent')).text; expect(page.replaceAll(/<style.*?<\/style>|<svg.*?<\/svg>|<[^>]*>/gs, ' ')).toMatch(/We owe you\s+£5\s/); expect(page).not.toMatch(/Cedarname|cedar@|N-c1|£100|Alderwall/)
  })
  it('is not there for somebody who sends us nobody, nor once it is switched off', async () => {
    const { os, enter } = await start(), alder = await enter('alder'); expect((await alder.go('GET', '/t/sent')).status).toBe(404); expect((await alder.go('GET', '/t')).text).not.toMatch(/\/t\/sent/)
    const birch = await enter('birch'); os.box.patch('house', 'house', { partners: undefined }); expect((await birch.go('GET', '/t/sent')).status).toBe(404)
  })
})

describe('customers only some may see', () => {
  const SECRET = /Alder|alder|CALDER|N-a1/
  it('are in nothing that anybody else or their agent is sent: not at the start, not as it happens, not afterwards', async () => {
    const { os, ann } = await start(), bob = await came(os, 'bob'), all = async (who: Browser) => JSON.stringify(await who.say('GET', '/api/all')); expect(await all(ann)).toMatch(SECRET); expect(await all(bob)).not.toMatch(SECRET); expect(await all(bob)).toMatch(/Cedarname/)
    const from = (await bob.say<{ at: number }>('GET', '/api/all')).at, stream = (await bob.ask('GET', `/api/follow?from=${from}`)).body!.getReader(), heard: string[] = [], read = (async () => { for (;;) { const { value, done } = await stream.read(); if (done) return; heard.push(new TextDecoder().decode(value)) } })().catch(() => {})
    os.box.put('order', over('a2', 'alder', 900)); os.box.patch('row', 'alder', { values: { name: 'Alder again', mail: '', phone: '' } } as never); os.box.put('order', over('c2', 'cedar', 900)); await os.box.settled()
    await new Promise((then) => { setTimeout(then, 200) }); await stream.cancel(); await read; expect(heard.join('')).toMatch(/N-c2/); expect(heard.join('')).not.toMatch(/Alder|alder|N-a2/)
    expect(JSON.stringify(await bob.say('GET', `/api/then?from=0&until=${Date.now()}`))).not.toMatch(SECRET)
  })
  it('a door answers as it does for a customer that never was', async () => {
    const { os } = await start(), bob = await came(os, 'bob'), same = async (path: string, body: (id: string) => unknown) => { const [there, none] = await Promise.all(['alder', 'nobodyatall'].map((id) => bob.say('POST', path, body(id)))); expect([path, there]).toEqual([path, none]) }
    await same('/api/trade/link', (row) => ({ row })); await same('/api/trade/in', (row) => ({ row })); await same('/api/changes', (id) => ({ changes: [{ id: 'q', of: 'row', item: id, was: { values: {} }, now: { values: { name: 'x' } }, by: 'bob', at: 1 } as unknown as Change] }))
    const paper = async (id: string) => { const said = await bob.ask('GET', `/api/paper?of=order&id=${id}`); return `${said.status} ${await said.text()}` }; expect(await paper('a1')).toBe(await paper('never'))
  })
  it('moved behind the wall, they are gone from a page that is open; moved out, they are back', async () => {
    const { os } = await start(), bob = await came(os, 'bob'), all = async () => JSON.stringify(await bob.say('GET', '/api/all')), buyer = os.box.one('buyer', 'alder')!; os.box.put('buyer', { ...buyer, group: undefined }); await os.box.settled(); expect(await all()).toMatch(/Alderwall/); os.box.put('buyer', { ...buyer, group: 'g' }); await os.box.settled(); expect(await all()).not.toMatch(SECRET)
  })
})

it('somebody taken off a firm is gone from its history as well, for the owner too', async () => {
  const { os, ann } = await start(), was = os.box.one('buyer', 'alder')!, said = await ann.put(edit('buyer', was, { ...was, people: [] })); expect(said.status).toBe(200)
  expect(JSON.stringify(await ann.say('GET', '/api/all'))).not.toMatch(/Alderperson/); expect(JSON.stringify(await ann.say('GET', `/api/then?from=0&until=${Date.now()}`))).not.toMatch(/Alderperson/)
})
