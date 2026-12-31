// @vitest-environment node
// The page to become a partner and what a partner may send from their own page, asked of a server that runs; and an agreement about a share, which
// holds only while nobody changes what was signed.
import { afterEach, describe, expect, it } from 'vitest'
import type { Accord, Held, House, Order, Payment, Row, Source, Table } from '../workspace/src/base/model.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { applyPartner, approvePartner } from '../workspace/src/partners/acts.ts'
import { partnerAsks } from '../workspace/src/partners/asks.ts'
import { broughtIn, nearOf, partnersOf, type LevelProgress } from '../workspace/src/partners/engine.ts'
import { needsOwner, sealOf, wrongTerms } from '../workspace/src/trade/accord.ts'
import { sentOf } from '../workspace/src/trade/mine.ts'
import { accordFor } from '../workspace/src/trade/terms.ts'
import { dayKey } from '../workspace/src/fields/values.ts'
import { AT, came, open, shutAll, team, type Os } from './workspace-ways-kit.ts'

afterEach(shutAll)
const base = { by: 'ann', at: 1 }, DAY = 86_400_000, NOW = Date.now()
const FIRMS = { ...base, id: 'firms', name: 'Firms', one: 'firm', icon: 'Table2', order: 1, use: 'customers', views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'mail', name: 'Email', type: 'email' }, { id: 'phone', name: 'Phone', type: 'phone' }] } as unknown as Table
const sold = (id: string, row: string, price: number) => ({ id, number: `ORD-${id}`, who: row, row, state: 'over', currency: 'GBP', lines: [{ id: `${id}l`, words: 'Fitting', count: 1, price, tax: '0' }], steps: [{ id: `${id}s`, to: 'over', by: 'ann', at: NOW - 2 * DAY }], by: 'ann', at: NOW - 2 * DAY }) as Order
const first = (terms: Partial<NonNullable<House['partners']>> = {}): Held => { const held = team(); return { ...held, house: [{ ...(held.house![0] as House), currency: 'GBP', partners: { bps: 500, ...terms } } as House], table: [FIRMS],
  row: ([['birch', 'Birch Okoro'], ['cedar', 'Cedar Lane'], ['alder', 'Alder Finch']] as const).map(([id, name]) => ({ ...base, made: 1, order: 1, id, table: 'firms', values: { name, mail: `${id}@x.test`, phone: '' } })) as unknown as Row[],
  buyer: [{ id: 'birch', code: 'CBIRCH', page: true, partner: { bps: 500, state: 'active' }, ...base }, { id: 'alder', code: 'CALDER', page: true, partner: { bps: 500, state: 'active' }, ...base }, { id: 'cedar', code: 'CCEDAR', sent: [{ id: 's', row: 'birch', ...base }], ...base }] as never,
  order: [sold('c1', 'cedar', 10_000), sold('z9', 'alder', 7_000)], payment: [{ id: 'pc', dir: 'in', for: 'rest', order: 'c1', way: 'transfer', amount: 10_000, currency: 'GBP', by: 'ann', at: NOW - DAY } satisfies Payment] } }

class Street {
  jar = new Map<string, string>(); readonly os: Os; readonly from: string
  constructor(os: Os, from = '203.0.113.1') { this.os = os; this.from = from }
  async go(method: string, path: string, form?: Record<string, string>, origin = AT) {
    const said = await this.os.fetch(new Request(AT + path, { method, headers: { ...(method === 'GET' ? {} : { origin, 'content-type': 'application/x-www-form-urlencoded' }), ...(this.jar.size ? { cookie: [...this.jar].map(([name, one]) => `${name}=${one}`).join('; ') } : {}) }, body: form ? new URLSearchParams(form).toString() : undefined }), this.from)
    for (const one of said.headers.getSetCookie()) { const [, name, value] = /^([^=]+)=([^;]*)/.exec(one)!; if (value) this.jar.set(name!, value); else this.jar.delete(name!) }
    return { status: said.status, text: await said.text(), to: said.headers.get('location') }
  }
}
async function start(terms: Partial<NonNullable<House['partners']>> = {}) {
  const os = await open(undefined, { first: () => first(terms), address: AT }), ann = await came(os, 'ann')
  const enter = async (row: string) => { const { link } = await ann.say<{ link: string }>('POST', '/api/trade/link', { row }), one = new Street(os); expect((await one.go('POST', new URL(link).pathname, {})).status).toBe(303); return one }
  return { os, ann, enter }
}
const asked = (os: Os) => os.box.all('buyer').filter((one) => one.partner?.state === 'asked')
const held = (more: Held = {}) => { const start = first({ apply: { open: true } }); return new Box(memorySource(), { ...start, house: [{ ...start.house![0]!, me: 'ann' }], ...more }) }

describe('the page to become a partner', () => {
  it('is not there until the house opens it', async () => { const { os } = await start(); expect((await new Street(os).go('GET', '/t/join')).text).not.toMatch(/name="contact"/); await new Street(os).go('POST', '/t/join', { name: 'Ida Moss', contact: 'ida@x.test' }); expect(asked(os)).toHaveLength(0) })
  it('takes a name and a way to reach them, and waits for a yes', async () => {
    const { os } = await start({ apply: { open: true } }), one = new Street(os); expect((await one.go('GET', '/t/join')).text).toMatch(/name="contact"/)
    expect((await one.go('POST', '/t/join', { name: 'Ida Moss', contact: 'ida@x.test', why: 'I know bakers' })).to).toBe('/t/join?said=joined'); expect(asked(os)).toHaveLength(1); expect(asked(os)[0]!.partner!.asked).toMatchObject({ email: 'ida@x.test' })
  })
  it('refuses half an address, and a form sent from another site', async () => {
    const { os } = await start({ apply: { open: true } }), one = new Street(os); expect((await one.go('POST', '/t/join', { name: 'Ida Moss', contact: 'ida@' })).to).toBeNull(); expect((await one.go('POST', '/t/join', { name: 'I', contact: 'ida@x.test' })).to).toBeNull()
    expect((await one.go('POST', '/t/join', { name: 'Ida Moss', contact: 'ida@x.test' }, 'http://elsewhere.test')).status).toBe(403); expect(asked(os)).toHaveLength(0)
  })
  it('says the same to somebody who is a partner already, and changes nothing', async () => {
    const { os } = await start({ apply: { open: true } }), was = JSON.stringify(os.box.one('buyer', 'birch')); expect((await new Street(os).go('POST', '/t/join', { name: 'Somebody', contact: 'birch@x.test' })).to).toBe('/t/join?said=joined'); expect(JSON.stringify(os.box.one('buyer', 'birch'))).toBe(was); expect(asked(os)).toHaveLength(0)
  })
  it('one address asks five times an hour, no more', async () => {
    const { os } = await start({ apply: { open: true } }), one = new Street(os); for (let n = 0; n < 7; n++) await one.go('POST', '/t/join', { name: `Asker ${n}`, contact: `asker${n}@x.test` }); expect(asked(os)).toHaveLength(5)
  })
})

describe('what a partner sends from their own page', () => {
  it('a question about a sale of theirs, once; not about a sale of another', async () => {
    const { os, enter } = await start(), one = await enter('birch'), all = () => os.box.all('query')
    expect((await one.go('POST', '/t/sent/query', { order: 'z9', why: 'This is mine' })).to).toBeNull(); expect(all()).toHaveLength(0)
    expect((await one.go('POST', '/t/sent/query', { order: 'c1', why: '' })).to).toBeNull(); expect(all()).toHaveLength(0)
    for (const why of ['It was 12,000', 'Hello?']) expect((await one.go('POST', '/t/sent/query', { order: 'c1', why })).to).toBe('/t/sent?said=asked')
    expect(all()).toHaveLength(1); expect(all()[0]).toMatchObject({ partner: 'birch', order: 'c1', state: 'open' })
  })
  it('a new account waits until somebody checked it', async () => {
    const { os, enter } = await start(), one = await enter('birch'); expect((await one.go('POST', '/t/sent/payout', { holder: 'Birch Okoro', bank: 'Harbour', account: '55667788' })).to).toBe('/t/sent?said=account')
    const { payout } = os.box.one('buyer', 'birch')!.partner!; expect(payout?.pending?.account).toBe('55667788'); expect(payout?.account).toBeUndefined(); expect((await one.go('GET', '/t/sent')).text).not.toMatch(/55667788/)
  })
  it('stands on the list only where there is one, and by their own yes', async () => {
    const none = await start(), quiet = await none.enter('birch'); await quiet.go('POST', '/t/sent/board', { on: '1' }); expect(none.os.box.one('buyer', 'birch')!.partner!.board?.on).toBeFalsy()
    const { os, enter } = await start({ board: true }), one = await enter('birch'); expect((await one.go('POST', '/t/sent/board', { on: '1', alias: 'B.' })).to).toBe('/t/sent?said=listed'); expect(os.box.one('buyer', 'birch')!.partner!.board).toMatchObject({ on: true, alias: 'B.' })
    await one.go('POST', '/t/sent/board', { on: '0' }); expect(os.box.one('buyer', 'birch')!.partner!.board?.on).toBe(false)
  })
  it('somebody who is no partner, or not in at all, sends nothing', async () => {
    const { os } = await start(), one = new Street(os); for (const what of ['query', 'payout', 'board']) await one.go('POST', `/t/sent/${what}`, { order: 'c1', why: 'x', holder: 'x', bank: 'x', account: '1', on: '1' }); expect(os.box.all('query')).toHaveLength(0); expect(os.box.one('buyer', 'birch')!.partner!.payout).toBeUndefined()
  })
  it('their page never names the number of an order', async () => { const { os, enter } = await start(); expect(JSON.stringify(sentOf(os.box, 'birch'))).not.toMatch(/ORD-/); expect((await (await enter('birch')).go('GET', '/t/sent')).text).not.toMatch(/ORD-/) })
})

describe('an agreement about a share', () => {
  const plain = { id: 'a', number: 'A-1', row: 'birch', who: 'Birch', state: 'sent', currency: 'GBP', from: '2026-01-01', until: '2099-01-01', ...base } as Accord
  it('leaves the seal of every other agreement as it was, and is part of its own', () => { expect(sealOf({ ...plain, share: undefined })).toBe(sealOf(plain)); expect(sealOf({ ...plain, share: 500 })).not.toBe(sealOf(plain)); expect(sealOf({ ...plain, share: 500 })).not.toBe(sealOf({ ...plain, share: 600 })) })
  it('is the owner’s to give, and never more than the whole', () => { const box = held(); expect(needsOwner(box, { ...plain, share: 500 })).toContain('share'); expect(wrongTerms({ ...plain, share: 10_001 })).toBeTruthy() })
  it('sets no price for what they buy themselves', () => { expect(accordFor(held({ accord: [{ ...plain, state: 'signed', share: 500 }] }), 'birch')).toBeUndefined(); expect(accordFor(held({ accord: [{ ...plain, state: 'signed' }] }), 'birch')?.id).toBe('a') })
  it('a yes of the owner makes them a partner with a paper to sign, and a running server takes it', async () => {
    const { os, ann } = await start({ apply: { open: true } }); await new Street(os).go('POST', '/t/join', { name: 'Ida Moss', contact: 'ida@x.test' }); const { id } = asked(os)[0]!, { held } = await ann.say<{ held: Held }>('GET', '/api/all')
    const sent: { status: number }[] = [], here = new Box({ ...memorySource(), write: async (changes) => { sent.push(await ann.put(...changes)) } } as Source, { ...held, house: [{ ...held.house![0]!, me: 'ann' }] } as Held)
    expect(approvePartner(here, id)).toBe(true); await here.settled(); expect(sent.map((one) => one.status)).toEqual(sent.map(() => 200))
    expect(os.box.one('buyer', id)!.partner).toMatchObject({ state: 'active' }); expect(os.box.all('accord').filter((one) => one.row === id)).toEqual([expect.objectContaining({ state: 'sent', share: 500 })])
  })
  it('without an owner behind it, it only waits for one', async () => {
    const { os } = await start({ apply: { open: true } }); await new Street(os).go('POST', '/t/join', { name: 'Ida Moss', contact: 'ida@x.test' }); const { id } = asked(os)[0]!; approvePartner(os.box, id); expect(os.box.all('accord').filter((one) => one.row === id).map((one) => one.state)).toEqual(['asks'])
  })
})

describe('what waits, and how far they are', () => {
  it('asks the owner about somebody new; a guest and an agent are asked nothing', () => {
    const box = held(); applyPartner(box, { name: 'Ida Moss', contact: 'ida@x.test' }); expect(partnerAsks(box, 'en').some((one) => one.title.includes('Ida Moss') && one.yes)).toBe(true)
    for (const me of ['gus', 'scout']) { const start = first({ apply: { open: true } }), other = new Box(memorySource(), { ...start, house: [{ ...start.house![0]!, me }], buyer: [...box.all('buyer')], row: [...box.all('row')] }); expect(partnerAsks(other, 'en')).toEqual([]) }
  })
  it('counts what came in one month', () => { const row = partnersOf(held()).find((one) => one.id === 'birch')!; expect(broughtIn(row, dayKey(NOW - 2 * DAY).slice(0, 7))).toMatchObject({ sales: 1, customers: 1 }); expect(broughtIn(row, '2001-01')).toEqual({ sales: 0, customers: 0, sold: 0 }) })
  it('is as near to a level as its two best conditions, and all the way at the top', () => {
    const at = { customers: 1, sold: 50, months: 0, coursePassed: false, next: { id: 'n', name: 'N', bps: 900, need: { customers: 2, sold: 100, months: 6 } } } as unknown as LevelProgress; expect(nearOf(at)).toBe(.5); expect(nearOf({ ...at, next: undefined } as LevelProgress)).toBe(1)
  })
})
