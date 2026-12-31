// @vitest-environment node
// The page of a customer who buys all year is open to the street. Everything here is somebody trying to get in, to see what is somebody else's, or to
// say yes to what they were never asked. A word of its own stands in each place they may never see, so a leak says where it came from.
import { afterEach, describe, expect, it } from 'vitest'
import type { Accord, Bill, Held, House, Order, OrderLine, Row, Table } from '../workspace/src/base/model.ts'
import { sealOf } from '../workspace/src/trade/accord.ts'
import { AT, came, open, shutAll, team, type Os } from './workspace-ways-kit.ts'

afterEach(shutAll)
const base = { by: 'ann', at: 1 }, made = { ...base, made: 1, order: 1 }, DAY = 86_400_000, NOW = Date.now(), day = (n: number) => new Date(NOW + n * DAY).toISOString().slice(0, 10)
const FIRMS = { ...base, id: 'firms', name: 'Firms', one: 'firm', icon: 'Table2', order: 1, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'mail', name: 'Email', type: 'email' }, { id: 'phone', name: 'Phone', type: 'phone' }, { id: 'limit', name: 'Credit limit', type: 'money' }, { id: 'notes', name: 'Notes', type: 'text' }] } as Table
const GOODS = { ...base, id: 'goods', name: 'Goods', one: 'thing', icon: 'Table2', order: 2, views: [], sell: { price: 'price', online: 'web' }, stock: { field: 'left', cost: 'cost', moves: [] }, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'price', name: 'Price', type: 'money' }, { id: 'cost', name: 'Cost', type: 'money' }, { id: 'floor', name: 'Lowest price', type: 'money' }, { id: 'left', name: 'Left', type: 'number' }, { id: 'web', name: 'On the web', type: 'check' }] } as Table
const line = (id: string, words: string, price: number, stock?: string): OrderLine => ({ id, words, count: 2, price, tax: '0', ...(stock ? { stock } : {}) })
const order = (id: string, row: string, more: Partial<Order> = {}): Order => ({ id, number: `N-${id}`, who: row, row, state: 'over', currency: 'GBP', lines: [line(`${id}1`, 'Oak chair', 9_000, 'chair')], steps: [{ id: `${id}s`, to: 'over', by: 'ann', at: NOW - 5 * DAY, why: 'HIDDENwhy' }], note: 'HIDDENnote', by: 'ann', at: NOW - 5 * DAY, ...more }) as Order
const accord = (id: string, row: string, more: Partial<Accord> = {}): Accord => ({ id, number: `A-${id}`, row, who: row, days: 45, currency: 'GBP', from: day(-10), until: day(300), state: 'sent', by: 'ann', at: 1, ...more })
const quoted = (id: string, row: string, until = day(9)): Order => { const lines = [line(`${id}1`, `Quote of ${row}`, 5_000)]; return order(id, row, { state: 'draft', steps: [], lines, quote: { step: 'sent', at: 1, until, versions: [{ n: 1, at: 1, by: 'ann', lines: [line(`${id}1`, `Quote of ${row}`, 6_000)], currency: 'GBP', until, all: 12_000 }, { n: 2, at: 2, by: 'ann', lines, currency: 'GBP', until, deposit: '30', all: 10_000 }] } }) }
const bill = (id: string, row: string): Bill => ({ id, way: 'in', number: `B-${id}`, who: row, row, lines: [{ id: 'l', words: 'Desk', count: 1, price: 7_000 }], tax: '0', currency: 'GBP', sent: day(-40), due: day(-10), state: 'sent', by: 'ann', at: 1, note: '' })
const first = (): Held => { const held = team(); return { ...held, house: [{ ...(held.house![0] as House), currency: 'GBP', groups: [{ id: 'g', name: 'HIDDENgroup', less: '10' }], upTo: 1_000_000 }], table: [FIRMS, GOODS],
  row: ([['alder', 'Alder Lodge', 'al@alder.test', '+1-555-0111'], ['birch', 'Birchsecret', 'bi@birch.test', '+1-555-0122'], ['cedar', 'Cedar', 'ce@cedar.test', '+1-555-0133'], ['twin', 'Twin', 'ce@cedar.test', '']].map(([id, name, mail, phone]) => ({ ...made, id, table: 'firms', values: { name, mail, phone, limit: 5_000, notes: 'HIDDENrow' } })) as unknown as Row[]).concat([
    { ...made, id: 'chair', table: 'goods', values: { name: 'Oak chair', price: 100, cost: 6123.45, floor: 7123.45, left: 71717, web: true } }, { ...made, id: 'plan', table: 'goods', values: { name: 'HIDDENgood', price: 50, cost: 20 } }] as unknown as Row[]),
  buyer: [{ id: 'alder', code: 'CALDER', group: 'g', page: true, seller: 'birch', places: [{ id: 'p1', kind: 'shop', name: 'High Street', place: '1 High Street' }], ...base }, { id: 'birch', code: 'CBIRCH', page: true, ...base }, { id: 'cedar', code: 'CCEDAR', ...base }],
  order: [order('a1', 'alder'), order('b1', 'birch', { lines: [line('b11', 'Birchthing', 100)] }), quoted('aq', 'alder'), quoted('bq', 'birch'), quoted('old', 'alder', day(-1)), order('ad', 'alder', { state: 'draft', steps: [], lines: [line('ad1', 'HIDDENdraft', 5)] })], bill: [bill('ab', 'alder'), bill('bb', 'birch')],
  accord: [accord('aa', 'alder'), accord('ba', 'birch'), accord('dr', 'alder', { state: 'draft', note: 'HIDDENaccord' })] } }
/** What nobody outside ever reads: what goods cost and the least they go for, how many there are, what we say among us, and everybody else. */
const NEVER = /HIDDEN\w*|6[,.]?123|7[,.]?123|71[,.]?717|[Bb]irch\w*|CBIRCH|N-b1|B-bb|A-ba|\b([Aa]nn|[Bb]ob|[Oo]lga)\b/

class Street {
  jar = new Map<string, string>(); readonly os: Os; readonly from: string
  constructor(os: Os, from = '203.0.113.1') { this.os = os; this.from = from }
  async go(method: string, path: string, form?: Record<string, string>, lines: Record<string, string> = {}) {
    const said = await this.os.fetch(new Request(AT + path, { method, headers: { ...(method === 'GET' || method === 'HEAD' ? {} : { origin: AT, 'content-type': 'application/x-www-form-urlencoded' }), ...(this.jar.size ? { cookie: [...this.jar].map(([name, one]) => `${name}=${one}`).join('; ') } : {}), ...lines }, body: form ? new URLSearchParams(form).toString() : undefined }), this.from)
    for (const one of said.headers.getSetCookie()) { const [, name, value] = /^([^=]+)=([^;]*)/.exec(one)!; if (value) this.jar.set(name!, value); else this.jar.delete(name!) }
    return { status: said.status, text: await said.text(), headers: said.headers, to: said.headers.get('location') }
  }
  get(path: string) { return this.go('GET', path) }
  post(path: string, form: Record<string, string> = {}) { return this.go('POST', path, form) }
}
/** A made-up service for email: it keeps what it was given. */
const mailing = () => { const sent: { to: string; text: string }[] = []; return { sent, way: (async (to: RequestInfo | URL, init?: RequestInit) => { const at = String(to instanceof Request ? to.url : to); if (at.endsWith('/emails')) { const body = JSON.parse(String(init?.body ?? (to instanceof Request ? await to.text() : '{}'))) as { to: string | string[]; text: string }; sent.push({ to: String(body.to), text: body.text }); return Response.json({ id: 'r1' }) } return Response.json({ data: [] }) }) as typeof fetch } }
async function start() {
  const mail = mailing(), os = await open(undefined, { first, fetch: mail.way, address: AT }), ann = await came(os, 'ann')
  await ann.say('POST', '/api/services/email', { fields: { key: 're_madeupkey_long_enough', from: 'hello@hearth.test' } }); await ann.say('POST', '/api/send', { rules: { on: { email: true }, quiet: { from: '00:00', until: '00:00' }, day: {} } })
  const code = async (to: string) => { for (let n = 0; n < 60; n++) { const one = mail.sent.findLast((each) => each.to.includes(to)); const found = one && /\b(\d{6})\b/.exec(one.text)?.[1]; if (found) return found; await new Promise((then) => { setTimeout(then, 25) }) } return '' }
  const link = async (row: string, by = ann) => { const said = await by.say<{ link: string }>('POST', '/api/trade/link', { row }); return new URL(said.link ?? AT, AT).pathname }
  const enter = async (row: string, from?: string) => { const one = new Street(os, from); expect((await one.post(await link(row))).status).toBe(303); return one }
  return { os, ann, mail, code, link, enter }
}
const other = (code: string) => (code === '111111' ? '222222' : '111111')

describe('getting in', () => {
  it('from the street there is a door and nothing else, wherever they knock', async () => {
    const { os } = await start(), one = new Street(os), front = await one.get('/t')
    expect(front.status).toBe(200); expect(front.text).toMatch(/<form/)
    for (const path of ['/t/orders/a1', '/t/quotes/aq', '/t/prices', '/t/statement', '/t/agreements/aa', '/t/places', '/t/none']) { const said = await one.get(path); expect(said.text).not.toMatch(/Alder|Oak chair|N-a1|B-ab/); expect(said.text).not.toMatch(NEVER); expect([303, 404]).toContain(said.status) }
    for (const path of ['/t/quotes/aq', '/t/agreements/aa', '/t/orders/a1', '/t/places', '/t/out']) expect((await one.post(path, { n: '2', name: 'Al Der', yes: '1' })).status).toBe(303)
    expect(os.box.one('order', 'aq')!.state).toBe('draft')
  })
  it('it says the same to an address we know, one we do not, one without a page and one two customers share', async () => {
    const { os, mail } = await start(), said: string[] = [], plain = (text: string) => text.replaceAll(/value="[^"]*"/g, '')
    for (const who of ['al@alder.test', 'nobody@x.test', 'ce@cedar.test', 'not an address']) { const one = new Street(os, `80.1.${said.length}.1`), got = await one.post('/t/ask', { who }); said.push(plain(`${got.status} ${got.to} ${got.text} ${[...one.jar.keys()].join()}`)) }
    expect(new Set(said).size).toBe(1); await new Promise((then) => { setTimeout(then, 200) }); expect(mail.sent.every((one) => one.to.includes('al@alder.test'))).toBe(true)
  })
  it('the code lets in once, in the browser that asked for it', async () => {
    const { os, code } = await start(), one = new Street(os), thief = new Street(os, '203.0.113.2'); await one.post('/t/ask', { who: ' AL@alder.test ' }); const key = await code('al@alder'); expect(key).toMatch(/^\d{6}$/)
    await thief.post('/t/ask', { who: 'nobody@x.test' }); expect((await thief.post('/t/code', { code: key })).to).toBeNull(); expect((await thief.get('/t')).text).not.toMatch(/Alder/)
    const ticket = one.jar.get('trade-ask'); expect((await one.post('/t/code', { code: key })).to).toBe('/t'); expect((await one.get('/t')).text).toMatch(/Alder Lodge/)
    thief.jar.set('trade-ask', ticket!); await thief.post('/t/code', { code: key }); expect((await thief.get('/t')).text).not.toMatch(/Alder/)
  })
  it('five wrong ones and the right one is no good any more', async () => {
    const { os, code } = await start(), one = new Street(os); await one.post('/t/ask', { who: 'al@alder.test' }); const key = await code('al@alder')
    const away = (n: number) => { const next = new Street(os, `83.${n}.1.1`); next.jar = one.jar; return next }
    for (let n = 0; n < 5; n++) await away(n).post('/t/code', { code: other(key) }); await away(9).post('/t/code', { code: key }); expect((await one.get('/t')).text).not.toMatch(/Alder/)
  })
  it('nobody fills somebody’s post box with codes', async () => {
    const { os, mail } = await start(); for (let n = 0; n < 20; n++) await new Street(os, `81.${n}.1.1`).post('/t/ask', { who: 'al@alder.test' })
    await new Promise((then) => { setTimeout(then, 400) }); expect(mail.sent.length).toBeGreaterThan(0); expect(mail.sent.length).toBeLessThanOrEqual(8)
  })
  it('a link only looks when it is opened, lets in once when it is pressed, and is kept nowhere', async () => {
    const { os, link } = await start(), at = await link('alder'), robot = new Street(os, '203.0.113.3'), one = new Street(os); expect(at).toMatch(/^\/t\/in\/[\w-]{40,}$/)
    for (let n = 0; n < 3; n++) expect((await robot.get(at)).headers.getSetCookie()).toEqual([]); expect((await robot.get('/t')).text).not.toMatch(/Alder/)
    expect((await one.post(at)).to).toBe('/t'); expect((await one.get('/t')).text).toMatch(/Alder Lodge/); await robot.post(at); expect((await robot.get('/t')).text).not.toMatch(/Alder/)
    const kept = JSON.stringify([...await os.keep.beside((run) => [...run('SELECT key, value FROM secrets')].map((one) => [one.key, one.value]))]) + String(await os.keep.secrets.get('trade/door')); expect(kept).not.toContain(at.split('/').at(-1)); expect(kept).not.toContain(one.jar.get('trade'))
  })
  it('only for whoever may open that page, and the page is shut at once when they shut it', async () => {
    const { os, ann, enter } = await start(), gus = await came(os, 'gus'), say = (who: typeof ann, row: string) => who.say('POST', '/api/trade/link', { row }).then((one) => one.status)
    expect(await say(gus, 'alder')).toBeGreaterThanOrEqual(400); expect(await say(ann, 'cedar')).toBeGreaterThanOrEqual(400); expect(await say(ann, 'none')).toBeGreaterThanOrEqual(400)
    const one = await enter('alder'), two = await enter('alder', '203.0.113.9'); expect((await one.get('/t/orders/a1')).status).toBe(200)
    await ann.say('POST', '/api/trade/shut', { row: 'alder' }); expect((await two.get('/t/orders/a1')).status).toBe(303)
    const again = await enter('alder'); os.box.patch('buyer', 'alder', { page: undefined }); await os.box.settled(); expect((await again.get('/t/orders/a1')).status).toBe(303)
    os.box.patch('buyer', 'alder', { page: true }); os.box.patch('row', 'alder', { bin: 1 }); await os.box.settled(); expect((await again.get('/t')).text).not.toMatch(/Alder/)
  })
  it('one key opens one door: the workspace is not behind this one, nor this one behind the workspace', async () => {
    const { os, ann, enter } = await start(), one = await enter('alder'); expect((await one.get('/api/all')).status).toBe(401); one.jar.set('os', one.jar.get('trade')!); expect((await one.get('/api/all')).status).toBe(401)
    const boss = new Street(os); for (const [name, value] of ann.jar) boss.jar.set(name, value); expect((await boss.get('/t')).text).not.toMatch(/Alder|Birch/)
    for (const bad of ['x', one.jar.get('trade')!.slice(0, -1), `${one.jar.get('trade')}A`, '__proto__', 'constructor']) { boss.jar.set('trade', bad); expect((await boss.get('/t')).text).not.toMatch(/Alder|Birch/) }
  })
  it('out is out, for that key everywhere', async () => { const { os, enter } = await start(), one = await enter('alder'), copy = new Street(os); copy.jar.set('trade', one.jar.get('trade')!); await one.post('/t/out'); expect((await copy.get('/t')).text).not.toMatch(/Alder/) })
})

describe('what they see', () => {
  const PAGES = ['/t', '/t/orders', '/t/orders/a1', '/t/quotes/aq', '/t/quotes/old', '/t/agreements/aa', '/t/prices', '/t/prices?q=chair', '/t/statement', '/t/places']
  it('their own things, and no cost, no lowest price, no name of ours or of anybody else on any page', async () => {
    const { enter } = await start(), one = await enter('alder'), all = new Map<string, string>(); for (const path of PAGES) { const said = await one.get(path); expect([path, said.status]).toEqual([path, 200]); all.set(path, said.text) }
    for (const [path, text] of all) expect([path, NEVER.exec(text)?.[0]]).toEqual([path, undefined])
    expect(all.get('/t')).toMatch(/B-ab/); expect(all.get('/t/orders/a1')).toMatch(/N-a1/); expect(all.get('/t/prices')).toMatch(/90/); expect(all.get('/t/places')).toMatch(/High Street/); expect(all.get('/t/statement')).toMatch(/B-ab/)
  })
  it('what is somebody else’s is not there, exactly as what never was', async () => {
    const { enter } = await start(), one = await enter('alder'), plain = async (path: string) => { const said = await one.get(path); return `${said.status} ${said.text}` }, none = await plain('/t/orders/nothing')
    expect(none).toMatch(/^404/); for (const path of ['/t/orders/b1', '/t/orders/ad', '/t/orders/aq', '/t/quotes/bq', '/t/quotes/a1', '/t/quotes/ad', '/t/agreements/ba', '/t/agreements/dr', '/t/orders/__proto__', '/t/orders/a1%2F..%2Fb1', '/t/..%2fapi/all', '/t/orders/a1/x', '/t/statement/birch']) expect([path, await plain(path)]).toEqual([path, none])
    expect((await one.get('/t/%E0%A4%A')).status).toBe(404)
  })
  it('no script, no frame, kept by no browser, told to nobody', async () => {
    const { os, enter } = await start(); os.box.patch('row', 'alder', { values: { ...os.box.one('row', 'alder')!.values, name: '<script>alert(1)</script>"><img src=x onerror=1>' } }); os.box.patch('order', 'a1', { lines: [line('x', '"><svg onload=alert(1)>', 5)] })
    const one = await enter('alder'); for (const path of PAGES) { const said = await one.get(path), rules = said.headers.get('content-security-policy')!; expect(said.text).not.toMatch(/<script|<svg onload|<img src=x|onerror=1>/i); expect(rules).toContain("default-src 'none'"); expect(rules).not.toMatch(/script-src|unsafe-eval/); expect(rules).toContain("frame-ancestors 'none'"); expect([said.headers.get('cache-control'), said.headers.get('referrer-policy'), said.headers.get('x-robots-tag'), said.headers.get('x-content-type-options')]).toEqual(['no-store', 'same-origin', 'noindex', 'nosniff']) }
    expect((await one.get('/t/prices?q=%22%3E%3Cscript%3Ealert(1)%3C/script%3E')).text).not.toMatch(/<script/)
  })
  it('the key is one no script reads and no other site sends', async () => { const { os, link } = await start(), at = await link('alder'), said = await os.fetch(new Request(`https://team.test${at}`, { method: 'POST', headers: { origin: AT.replace('http:', 'https:') } }), '203.0.113.1'), set = said.headers.getSetCookie().find((one) => one.startsWith('trade='))!; expect(set).toMatch(/HttpOnly/i); expect(set).toMatch(/SameSite=Lax/i); expect(set).toMatch(/Secure/i) })
})

describe('what they say yes to', () => {
  it('another site cannot press for them, nor one of our own pages that a stranger wrote', async () => {
    const { os, enter } = await start(), one = await enter('alder'); for (const lines of [{ origin: 'https://evil.test' }, { origin: 'null' }] as Record<string, string>[]) expect((await one.go('POST', '/t/quotes/aq', { n: '2', name: 'Al Der', yes: '1' }, lines)).status).toBe(403)
    expect(os.box.one('order', 'aq')!.state).toBe('draft')
  })
  it('only the newest version, while it holds, once, with a name, and at its own price', async () => {
    const { os, enter } = await start(), one = await enter('alder'), yes = (id: string, form: Record<string, string>) => one.post(`/t/quotes/${id}`, { name: 'Al Der', yes: '1', ...form }), state = (id: string) => os.box.one('order', id)!.state
    await yes('aq', { n: '1' }); await yes('aq', { n: '3' }); await yes('aq', { n: '2', name: ' ' }); await yes('aq', { n: '2', yes: '' }); await yes('old', { n: '2' }); expect([state('aq'), state('old')]).toEqual(['draft', 'draft'])
    expect((await yes('bq', { n: '2' })).status).toBe(404); expect(state('bq')).toBe('draft')
    // The draft was changed behind what they read: they get what they read.
    os.box.patch('order', 'aq', { lines: [line('aq1', 'Quote of alder', 99_000)] }); await yes('aq', { n: '2', all: '1', price: '1' }); expect(os.box.one('order', 'aq')).toMatchObject({ state: 'confirmed', deposit: 3_000, lines: [{ price: 5_000 }], quote: { took: { n: 2, name: 'Al Der' } } })
    const steps = os.box.one('order', 'aq')!.steps.length; await yes('aq', { n: '2' }); expect(os.box.one('order', 'aq')!.steps.length).toBe(steps)
  })
  it('two at once are one yes', async () => { const { os, enter } = await start(), one = await enter('alder'); await Promise.all(Array.from({ length: 6 }, () => one.post('/t/quotes/aq', { n: '2', name: 'Al Der', yes: '1' }))); expect(os.box.one('order', 'aq')!.steps.filter((step) => step.to === 'confirmed')).toHaveLength(1) })
  it('over what they may owe it is not an order: we are told they said yes', async () => {
    const { os, enter } = await start(); os.box.patch('row', 'alder', { values: { ...os.box.one('row', 'alder')!.values, limit: 1 } }); const one = await enter('alder'), said = await one.post('/t/quotes/aq', { n: '2', name: 'Al Der', yes: '1' })
    expect(said.status).toBe(303); expect(os.box.one('order', 'aq')).toMatchObject({ state: 'draft', quote: { took: { n: 2 } } })
  })
  it('an agreement as they read it, and never one that was changed under them', async () => {
    const { os, enter } = await start(), one = await enter('alder'), at = () => os.box.one('accord', 'aa')!, seal = sealOf(at()), sign = (form: Record<string, string>, id = 'aa') => one.post(`/t/agreements/${id}`, { name: 'Al Der', yes: '1', seal, ...form })
    await sign({ seal: 'x' }); await sign({ name: '' }); await sign({ yes: '' }); expect(at().state).toBe('sent'); expect((await sign({ seal: sealOf(os.box.one('accord', 'ba')!) }, 'ba')).status).toBe(404); expect(os.box.one('accord', 'ba')!.state).toBe('sent')
    os.box.patch('accord', 'aa', { days: 5 }); await sign({}); expect(at().state).toBe('sent'); await sign({ seal: sealOf(at()) }); expect(at()).toMatchObject({ state: 'signed', signed: { name: 'Al Der' } })
  })
  it('checks credit without placing an order and shows a hold on both buyer lists after submission', async () => {
    const { os, enter } = await start()
    os.box.patch('row', 'alder', { values: { ...os.box.one('row', 'alder')!.values, limit: 1 } })
    const one = await enter('alder'), before = new Set(os.box.all('order').map((order) => order.id))
    const cart = { 'n-chair': '2', 's-chair': '9000', note: 'Wrap both' }
    const preview = await one.post('/t/prices', { ...cart, preview: '1' })
    expect(preview.text).toContain('Balance after this order')
    expect(preview.text).toContain('Wrap both')
    expect(os.box.all('order')).toHaveLength(before.size)
    expect((await one.post('/t/prices', cart)).status).toBe(303)
    // A list comes by id, and an id starts with a clock that goes round every 25 days: the new one is found by being new, never by place.
    expect(os.box.all('order').filter((order) => !before.has(order.id))).toMatchObject([{ state: 'draft', overLimitAtSubmit: true }])
    for (const path of ['/t', '/t/orders']) expect((await one.get(path)).text).toContain('Over limit — held')
  })
  it('orders again at the price of today, as something we still say yes to, and only what is theirs', async () => {
    const { os, enter } = await start(), one = await enter('alder'), old = new Set(os.box.all('order').map((order) => order.id)), had = old.size; expect((await one.post('/t/orders/b1', { a: '1' })).status).toBe(404); await one.post('/t/orders/a1', { 'n-a11': '3', price: '1', 'p-a11': '1', place: 'p1' })
    const made_ = os.box.all('order'); expect(made_.length).toBe(had + 1); expect(made_.find((order) => !old.has(order.id))).toMatchObject({ row: 'alder', state: 'draft', from: 'trade', lines: [{ stock: 'chair', count: 3, price: 9_000 }], to: { name: 'High Street' } })
    for (const bad of ['-1', '0', '1e9', 'x', '0.5']) await one.post('/t/orders/a1', { 'n-a11': bad }); expect(os.box.all('order').length).toBe(had + 1)
    for (let n = 0; n < 40; n++) await one.post('/t/orders/a1', { 'n-a11': '1' }); expect(os.box.all('order').length).toBeLessThanOrEqual(had + 21)
  })
  it('gives one answer for existing and new addresses on /t/sent/known and rate-limits repeated asks', async () => {
    const { os, enter } = await start()
    os.box.patch('house', 'house', { partners: { on: true, bps: 500 } } as never)
    os.box.patch('buyer', 'alder', { partner: { code: 'PALDER', bps: 500, state: 'active', since: 1, by: 'ann', at: 1 } } as never)
    await os.box.settled()
    const one = await enter('alder'), plain = (text: string) => text.replaceAll(/value="[^"]*"/g, '')
    const got1 = await one.post('/t/sent/known', { name: 'Birch Lead', contact: 'bi@birch.test', need: 'Help', knows: '1' })
    const got2 = await one.post('/t/sent/known', { name: 'Fresh One', contact: 'fresh1@new.test', need: 'Help', knows: '1' })
    const got3 = await one.post('/t/sent/known', { name: 'Birch Lead', contact: 'bi@birch.test', need: 'Help', knows: '0' })
    const got4 = await one.post('/t/sent/known', { name: 'Fresh Two', contact: 'fresh2@new.test', need: 'Help', knows: '0' })
    for (const got of [got1, got2, got3, got4]) {
      expect(got.status).toBe(200)
      expect(got.text).not.toMatch(/We know them already|Forward this message/i)
    }
    expect(plain(got1.text)).toBe(plain(got2.text))
    expect(plain(got3.text)).toBe(plain(got4.text))
    const before = os.box.all('known').length
    for (let n = 0; n < 25; n++) await one.post('/t/sent/known', { name: `Lead ${n}`, contact: `lead${n}@new.test`, need: 'Help', knows: '1' })
    expect(os.box.all('known').length - before).toBeLessThanOrEqual(10)
  })
})

describe('the shop on the web', () => {
  it('has their prices while they are in, everybody else’s when they are not, and takes the price of the server', async () => {
    // What costs more than its price is held back from the shop, so this one costs less here.
    const { os, ann, enter } = await start(); os.box.patch('row', 'chair', { values: { ...os.box.one('row', 'chair')!.values, cost: 50 } }); os.box.put('site', { id: 'shop', kind: 'shop', key: 'k'.repeat(24), on: true, by: 'ann', at: 1, shop: { pays: ['delivery'], ways: [{ id: 'w', name: 'Van', fee: 0 }] } } as never); await os.box.settled()
    const at = '/s/collections/all', one = await enter('alder'), stranger = new Street(os, '203.0.113.15'), seen = async (who: Street) => { const said = await who.get(at); expect(said.status).toBe(200); return { theirs: /£90(?!\d)/.test(said.text), all: /£100(?!\d)/.test(said.text) } }
    expect(await seen(stranger)).toEqual({ theirs: false, all: true }); expect((await seen(one)).theirs).toBe(true); stranger.jar.set('trade', 'x'.repeat(43)); expect(await seen(stranger)).toEqual({ theirs: false, all: true })
    await ann.say('POST', '/api/trade/shut', { row: 'alder' }); expect((await seen(one)).theirs).toBe(false)
  })
})
