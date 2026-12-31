// Firms, dealers and whoever sends them: what a bill has to say, what is paid before it is packed, whose share is how much, and who may know of a debt at
// all. Each case is one where money would go out twice, a sum would not match its papers, or a name would reach somebody it is not for.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Ahead, Bill, Buyer, Change, Held, House, Kind, Order, OrderLine, Payment, Person, Role, Sender, Table } from '../workspace/src/base/model.ts'
import { move, pack } from '../workspace/src/deliver/acts.ts'
import { nextFor } from '../workspace/src/order-rules/next.ts'
import { tillOf } from '../workspace/src/order-rules/pay.ts'
import { sell } from '../workspace/src/till/acts.ts'
import { onTo, sayYes } from '../workspace/src/trade/acts.ts'
import { join } from '../workspace/src/customers/join.ts'
import { billFor, bring, pay } from '../workspace/src/order-rules/acts.ts'
import { refused } from '../workspace/src/people/refused.ts'
import { sees } from '../workspace/src/server/sight.ts'
import { aheadOf, isIn, partOfSum, passed, regionsOf, ruleFor } from '../workspace/src/trade/terms.ts'
import { kindOf, lacks, onPaper, taxOk } from '../workspace/src/trade/terms.ts'
import { peopleOf, tidied } from '../workspace/src/trade/people.ts'
import { accountOf, agreed, partnerFor, rateAt, shareOf, withSender } from '../workspace/src/trade/sent.ts'
import { setBuyer } from '../workspace/src/trade/terms.ts'

const NOW = new Date('2027-03-03T10:00:00').getTime(), DAY = 86_400_000
beforeEach(() => { vi.useFakeTimers({ now: NOW }) })
const PERSON = (id: string, more: Partial<Person> = {}): Person => ({ id, name: id, role: '', team: '', email: '', access: 'member', ...more })
const base = { by: 'me', at: 1 }, made = { ...base, made: 1, order: 1 }
const FIRMS = { ...base, id: 'firms', name: 'Customers', one: 'customer', icon: 'Table2', order: 1, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'phone', name: 'Phone', type: 'phone' }, { id: 'mail', name: 'Email', type: 'email' }, { id: 'address', name: 'Address', type: 'text' }] } as Table
const GOODS = { ...base, id: 'goods', name: 'Goods', one: 'thing', icon: 'Table2', order: 2, views: [], sell: { price: 'price' }, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'price', name: 'Price', type: 'money' }] } as Table
const HOUSE: Partial<House> = { currency: 'EUR', payto: { number: 'NL00' }, groups: [{ id: 'trade', name: 'Trade', less: '10', is: 'dealer' }, { id: 'plain', name: 'Friends', less: '5' }] }
const row = (id: string, name: string, more: Record<string, unknown> = {}) => ({ ...made, id, table: 'firms', values: { name, ...more } })
const line = (id: string, price: number, count = 1, more: Partial<OrderLine> = {}): OrderLine => ({ id, words: id, count, price, tax: '0', ...more })
const order = (id: string, price: number, more: Partial<Order> = {}): Order => ({ id, number: id.toUpperCase(), who: 'Alder', row: 'alder', state: 'confirmed', currency: 'EUR', lines: [line(`${id}1`, price)], steps: [{ id: `${id}s`, to: 'confirmed', by: 'me', at: NOW }], from: 'hand', by: 'me', at: NOW, ...more }) as Order
const done = (id: string, price: number, more: Partial<Order> = {}): Order => order(id, price, { state: 'over', steps: [{ id: `${id}s`, to: 'over', by: 'me', at: NOW }], ...more })
const paid = (id: string, on: string, amount: number, more: Partial<Payment> = {}): Payment => ({ id, dir: 'in', way: 'cash', for: 'rest', amount, currency: 'EUR', order: on, by: 'me', at: NOW, ...more })
const FIRM = { name: 'Alder Trading BV', tax: 'NL001234567B01', place: '1 Canal Street' }
const buyer = (id: string, more: Partial<Buyer> = {}): Buyer => ({ id, code: `C${id}`, ...base, ...more })
function open(more: Held = {}, house: Partial<House> = {}) {
  const held = bare({ name: 'House' })
  return new Box(memorySource(), { ...held, house: [{ ...held.house![0]!, ...HOUSE, ...house, me: 'me' }], person: [...held.person!, PERSON('sam'), PERSON('kim')], table: [FIRMS, GOODS],
    row: [row('alder', 'Alder', { address: '1 Canal Street, Harrowby' }), row('birch', 'Birch', { address: '4 Mill Lane, Northgate', phone: '+31655500178' }), row('cedar', 'Cedar'), { ...made, id: 'chair', table: 'goods', values: { name: 'Chair', price: 10 } }], ...more } as Held)
}
const says = (box: Box, by: string, ...edits: [Kind, object | null, object | null][]) => refused(box, edits.map(([of, was, now], n): Change => ({ id: `c${n}`, of, item: ((now ?? was) as { id: string }).id, was: was as never, now: now as never, by, at: NOW })))

describe('what kind of customer', () => {
  it('somebody says it, else the price group suggests it, else they are a person', () => {
    const box = open({ buyer: [buyer('alder', { group: 'trade' }), buyer('birch', { group: 'plain' })] })
    expect([kindOf(box, 'alder'), kindOf(box, 'birch'), kindOf(box, 'cedar'), kindOf(box, undefined)]).toEqual([{ is: 'dealer', says: 'group' }, { is: 'person', says: 'nobody' }, { is: 'person', says: 'nobody' }, { is: 'person', says: 'nobody' }])
    setBuyer(box, 'alder', { is: 'project' }); expect(kindOf(box, 'alder')).toEqual({ is: 'project', says: 'own' })
  })
  it('a firm and a dealer need three things, and nobody else needs any', () => {
    const box = open({ buyer: [buyer('alder', { is: 'firm' }), buyer('birch', { is: 'seller' })] })
    expect(lacks(box, 'alder')).toEqual(['name', 'tax', 'place']); expect(lacks(box, 'birch')).toEqual([]); expect(lacks(box, 'cedar')).toEqual([])
    setBuyer(box, 'alder', { firm: { ...FIRM, tax: 'none', place: ' ' } }); expect(lacks(box, 'alder')).toEqual(['taxWrong', 'place'])
    setBuyer(box, 'alder', { firm: FIRM }); expect(lacks(box, 'alder')).toEqual([]); expect(onPaper(box, 'alder')).toEqual({ who: 'Alder Trading BV', address: '1 Canal Street\nTax no. NL001234567B01' })
  })
  it('a tax number has figures in it', () => { expect(['0312345678', '0312345678-001', 'NL001234567B01', 'GB 123 4567 89'].map(taxOk)).toEqual([true, true, true, true]); expect(['', 'none', '12', 'ask them', '<b>12345</b>'].map(taxOk)).toEqual([false, false, false, false, false]) })
  it('no bill goes out to a firm without them, by whichever door, and a sale to a person goes out as ever', () => {
    const box = open({ buyer: [buyer('alder', { is: 'dealer' })], order: [order('a', 5_000), order('b', 5_000, { row: 'birch', who: 'Birch' })] }), draft = billFor(box, box.one('order', 'a')!), sent = { ...draft, state: 'sent' as const }
    expect(says(box, 'me', ['bill', null, draft])).toBeUndefined(); expect(says(box, 'me', ['bill', draft, sent])).toMatch(/legal name/); expect(says(box, 'me', ['bill', null, { ...draft, state: 'paid' }])).toMatch(/legal name/)
    expect(says(box, 'me', ['bill', null, { ...sent, row: undefined }])).toMatch(/legal name/); expect(says(box, 'me', ['bill', null, { ...sent, row: undefined, order: undefined, who: ' alder ' }])).toMatch(/legal name/)
    expect(says(box, 'me', ['bill', null, { ...billFor(box, box.one('order', 'b')!), state: 'sent' }])).toBeUndefined()
    // Written down in the same step, it is there.
    expect(says(box, 'me', ['buyer', box.one('buyer', 'alder')!, { ...box.one('buyer', 'alder')!, firm: FIRM }], ['bill', null, { ...sent, ...{ who: FIRM.name, address: `${FIRM.place}\nTax no. ${FIRM.tax}` } }])).toBeUndefined()
    setBuyer(box, 'alder', { firm: FIRM }); const next: Bill = { ...billFor(box, box.one('order', 'a')!), state: 'sent' }
    expect(next).toMatchObject({ who: FIRM.name }); expect(says(box, 'me', ['bill', null, next])).toBeUndefined(); expect(says(box, 'me', ['bill', null, { ...next, address: FIRM.place }])).toMatch(/does not say who/); expect(says(box, 'me', ['bill', null, { ...next, who: 'Alder' }])).toMatch(/does not say who/)
  })
  it('a bill that went out before stays as it is: it is paid and cancelled as ever', () => {
    const box = open({ buyer: [buyer('alder', { is: 'firm' })], bill: [{ id: 'old', way: 'in', number: '1', who: 'Alder', row: 'alder', lines: [{ id: 'l', words: 'x', count: 1, price: 100 }], tax: '0', currency: 'EUR', sent: '2027-01-01', due: '2027-01-15', state: 'sent', ...base }] }), was = box.one('bill', 'old')!
    expect(says(box, 'me', ['bill', was, { ...was, state: 'paid', paid: '2027-03-03' }])).toBeUndefined(); expect(says(box, 'me', ['bill', was, { ...was, state: 'void' }])).toBeUndefined()
  })
})

describe('people at a customer', () => {
  const one = (id: string, more = {}) => ({ id, name: id, yes: 5, ...more })
  it('a name and their yes, one main one, and no more than twenty', () => {
    const box = open({ buyer: [buyer('alder')] }), was = box.one('buyer', 'alder')!, put = (people: object[]) => says(box, 'me', ['buyer', was, { ...was, people }])
    expect(put([one('Ina', { main: true }), one('Olaf')])).toBeUndefined(); expect(put([one('Ina', { yes: 0 })])).toMatch(/said yes/); expect(put([one('Ina', { name: ' ' })])).toMatch(/name/)
    expect(put([one('Ina', { main: true }), one('Olaf', { main: true })])).toMatch(/main one/); expect(put(Array.from({ length: 21 }, (_, n) => one(`p${n}`)))).toMatch(/Twenty/)
    expect(tidied([one('a', { main: true }), one('b', { main: true }), one('c', { does: ' ' })])).toEqual([one('a', { main: true }), one('b'), one('c')]); expect(peopleOf({ people: [one('a'), one('b', { main: true })] }).map((each) => each.id)).toEqual(['b', 'a'])
  })
  it('two customers put together keep everybody once, with one main one', () => {
    const box = open({ buyer: [buyer('alder', { people: [one('Ina', { main: true })] }), buyer('birch', { is: 'firm', firm: FIRM, people: [one('Olaf', { main: true })] })] })
    join(box, FIRMS, box.one('row', 'alder')!, box.one('row', 'birch')!); expect(box.one('buyer', 'alder')).toMatchObject({ is: 'firm', firm: FIRM, people: [one('Ina', { main: true }), one('Olaf')] }); expect(box.one('buyer', 'birch')!.people).toBeUndefined()
  })
})

describe('a part paid ahead', () => {
  const rules: Ahead[] = [{ id: 'all', percent: '10' }, { id: 'deal', is: 'dealer', percent: '30' }, { id: 'north', region: 'Northgate', percent: '100' }, { id: 'both', region: 'northgate', is: 'dealer', percent: '50' }]
  it('nothing is asked where no rule stands, and a cent is never lost', () => {
    const box = open({ order: [order('a', 999)] }); expect(aheadOf(box, box.one('order', 'a')!)).toBeUndefined(); expect(bring(box, 'a', 'ready')).toBeUndefined()
    expect([partOfSum(999, '30'), partOfSum(1_000, '30'), partOfSum(1, '1'), partOfSum(100, '12.5'), partOfSum(0, '50'), partOfSum(999_999_999_999_999, '100')]).toEqual([300, 300, 1, 13, 0, 999_999_999_999_999])
  })
  it('the closest rule holds, by where the customer is', () => {
    const box = open({ buyer: [buyer('alder', { is: 'dealer' })] }, { ahead: rules }); expect([ruleFor(box, 'alder')?.id, ruleFor(box, 'birch')?.id, ruleFor(box, 'cedar')?.id, ruleFor(box, undefined)?.id]).toEqual(['deal', 'north', 'all', 'all'])
    setBuyer(box, 'birch', { is: 'dealer' }); expect(ruleFor(box, 'birch')?.id).toBe('both'); expect(regionsOf(box, 'birch')).toContain('4 Mill Lane, Northgate')
    expect([isIn('North', ['Northgate']), isIn('Hà Nội', ['12 phố Huế, Ha Noi']), isIn('mill lane', ['4 Mill, Lane']), isIn(' ', ['x'])]).toEqual([false, true, true, false])
  })
  it('it is not packed before the money is here, and a promise is no money', () => {
    const box = open({ order: [order('a', 10_000)] }, { ahead: rules }), was = box.one('order', 'a')!, next = (state: string) => ({ ...was, state, steps: [...was.steps, { id: 'n', to: state, by: 'me', at: NOW }] })
    expect(aheadOf(box, was)).toMatchObject({ need: 1_000, paid: 0, left: 1_000 }); expect(says(box, 'me', ['order', was, next('ready')])).toMatch(/10[.,]00.*still missing/)
    expect(says(box, 'me', ['order', was, next('ready')], ['payment', null, paid('p', 'a', 999)])).toMatch(/0[.,]01/); expect(says(box, 'me', ['order', was, next('ready')], ['payment', null, paid('p', 'a', 1_000)])).toBeUndefined()
    pay(box, { order: 'a', way: 'cash', amount: 1_000 }); expect(aheadOf(box, was)!.left).toBe(0); expect(says(box, 'me', ['order', was, next('ready')])).toBeUndefined()
  })
  it('somebody who may lets it through with a reason, for so much and no more', () => {
    const box = open({ order: [order('a', 10_000)], role: [{ id: 'desk', name: 'Desk', icon: 'x', order: 1, opens: [], parts: { orders: { sees: 'all', add: true, change: true }, bills: { sees: 'all' } }, tables: {}, rest: { sees: 'all' }, passes: true, ...base } as unknown as Role], person: [...bare({ name: 'H' }).person!, PERSON('sam'), PERSON('kim', { roles: ['desk'] }), PERSON('bot', { agent: true, roles: ['desk'] })] }, { ahead: rules })
    const was = box.one('order', 'a')!, go = (by: string, why = 'They always pay', need = 1_000) => says(box, by, ['order', was, { ...was, state: 'ready', steps: [...was.steps, { id: 'n', to: 'ready', by, at: NOW }], passed: passed(by, why, need) }])
    expect(go('sam')).toMatch(/not yours/); expect(go('bot')).toMatch(/not yours/); expect(go('me', ' ')).toMatch(/why/); expect(go('me')).toBeUndefined(); expect(go('kim')).toBeUndefined(); expect(go('kim', 'x', 999)).toMatch(/still missing/)
    const let_ = { ...was, passed: passed('me', 'ok', 1_000) }; expect(says(box, 'sam', ['order', let_, was])).toMatch(/stays/); expect(says(box, 'me', ['order', was, { ...was, passed: passed('kim', 'x', 1_000) }])).toMatch(/not yours/)
  })
})

describe('who sent them', () => {
  const by = { by: 'me' }, sender = (id: string, more: Partial<Sender> = {}): Sender => ({ id, ...by, at: 10, ...more }), ON = { partners: { bps: 1_000 } }, partner = (bps = 1_000) => buyer('birch', { is: 'seller', partner: { bps } })
  it('never themselves, not even by way of a page that was put together with theirs', () => {
    const box = open({ buyer: [buyer('alder')], row: [row('alder', 'Alder'), row('birch', 'Birch'), { ...row('twin', 'Alder too'), bin: 5, joined: { to: 'alder', by: 'me', at: 5, moved: [] } } as never] }), was = box.one('buyer', 'alder')!, put = (sent: Sender[], from = was) => says(box, 'me', ['buyer', from, { ...from, sent }])
    expect(put([sender('s', { row: 'alder' })])).toMatch(/themselves/); expect(put([sender('s', { row: 'twin' })])).toMatch(/themselves/); expect(put([sender('s', { row: 'none' })])).toMatch(/Pick/); expect(put([sender('s', { words: ' ' })])).toMatch(/Pick/)
    expect(put([sender('s', { row: 'birch' })])).toBeUndefined(); expect(put([sender('s', { words: 'The lady at the bakery' })])).toBeUndefined(); expect(put([sender('s', { row: 'birch' }), sender('z', { words: 'x' })])).toMatch(/One sender/)
  })
  it('another one closes the one before, and what was written down stays', () => {
    const first = sender('s', { row: 'birch' }), box = open({ buyer: [buyer('alder', { sent: [first] })] }), was = box.one('buyer', 'alder')!, next = withSender(was.sent, sender('z', { words: 'A friend', at: 20 }), 20), put = (sent: Sender[]) => says(box, 'me', ['buyer', was, { ...was, sent }])
    expect(next).toEqual([{ ...first, until: 20 }, sender('z', { words: 'A friend', at: 20 })]); expect(put(next)).toBeUndefined(); expect(put([])).toMatch(/stays/); expect(put([{ ...first, row: 'cedar' }])).toMatch(/stays/); expect(put([first, sender('z', { words: 'x' })])).toMatch(/One sender/)
  })
  it('a share only of what is handed over and paid, and none while it is switched off', () => {
    const held = { buyer: [buyer('alder', { sent: [sender('s', { row: 'birch' })] }), partner()], order: [done('a', 10_000), done('b', 5_000), order('c', 5_000), done('own', 9_000, { row: 'birch' })], payment: [paid('pa', 'a', 10_000), paid('pc', 'c', 5_000), paid('po', 'own', 9_000)] }
    expect(accountOf(open(held, ON), 'birch')).toMatchObject({ came: 1, earned: 1_000, had: 0, owes: 1_000, waits: 2 }); expect(accountOf(open(held), 'birch')).toMatchObject({ earned: 0 })
    expect(partnerFor(open(held, ON), held.order[3]!)).toBeUndefined()
  })
  it('never more than it earned, and nothing where nobody knows what it cost', () => { expect([shareOf(10_000, 400, 1_000), shareOf(10_000, 9_000, 1_000), shareOf(10_000, -50, 1_000), shareOf(999, 999, 333), shareOf(-10, 5, 1_000)]).toEqual([400, 1_000, 0, 33, 0]) })
  it('what comes back or is called off takes its share back, also when it was paid already', () => {
    const box = open({ buyer: [buyer('alder', { sent: [sender('s', { row: 'birch' })] }), partner()], order: [done('a', 10_000, { lines: [line('a1', 5_000, 2)] })], payment: [paid('pa', 'a', 10_000)], bill: [{ id: 'q', way: 'out', number: 'Q', who: 'Birch', row: 'birch', shares: true, lines: [{ id: 'l', words: 'Share', count: 1, price: 1_000 }], tax: '0', currency: 'EUR', sent: '2027-03-03', due: '2027-03-03', state: 'paid', paid: '2027-03-03', ...base }] }, ON)
    expect(accountOf(box, 'birch')).toMatchObject({ earned: 1_000, had: 1_000, owes: 0 }); box.patch('order', 'a', { back: [{ id: 'k', by: 'me', at: NOW, lines: [{ line: 'a1', count: 1 }] }] }); pay(box, { order: 'a', way: 'cash', amount: 5_000, back: true, why: 'back' })
    expect(accountOf(box, 'birch')).toMatchObject({ earned: 500, had: 1_000, owes: -500 })
  })
  it('no more is asked for than is theirs, by nobody, and never twice', () => {
    const box = open({ buyer: [buyer('alder', { sent: [sender('s', { row: 'birch' })] }), partner()], order: [done('a', 10_000)], payment: [paid('pa', 'a', 10_000)] }, ON), ask = (id: string, price: number): Bill => ({ id, way: 'out', number: id, who: 'Birch', row: 'birch', shares: true, lines: [{ id: 'l', words: 'Share', count: 1, price }], tax: '0', currency: 'EUR', sent: '2027-03-03', due: '2027-03-03', state: 'sent', ...base })
    expect(says(box, 'me', ['bill', null, ask('q', 1_001)])).toMatch(/more than/); expect(says(box, 'me', ['bill', null, ask('q', 1_000)])).toBeUndefined(); expect(says(box, 'me', ['bill', null, ask('q', 1_000)], ['bill', null, ask('r', 1)])).toMatch(/more than/)
    box.put('bill', ask('q', 1_000)); expect(says(box, 'me', ['bill', null, ask('r', 1)])).toMatch(/more than/); expect(says(box, 'me', ['bill', box.one('bill', 'q')!, { ...box.one('bill', 'q')!, shares: undefined }])).toMatch(/./); expect(says(box, 'me', ['bill', null, ask('r', 1), ], ['house', box.one('house', 'house')!, { ...box.one('house', 'house')!, partners: undefined }])).toMatch(/switched off/)
  })
  it('a link of theirs counts for a month, not for an order of their own, and what somebody wrote down goes before it', () => {
    const route = { id: 'r', code: 'abc', name: 'Birch', to: 'chat', for: 'person' as const, partner: 'birch', ...base }, came = (at: number) => ({ first: { at, route: 'r' } }), web = (id: string, at: number, phone = '+31655500101', more: Partial<Order> = {}) => done(id, 1_000, { row: undefined, came: came(at), placed: { way: 'w', phone, pay: 'delivery', lang: 'en', thread: 't' }, ...more })
    const box = open({ route: [route], buyer: [partner(500), buyer('cedar', { partner: { bps: 300 } }), buyer('alder', { sent: [sender('s', { row: 'cedar' })] })] }, ON)
    expect(partnerFor(box, web('a', NOW - DAY))).toEqual({ row: 'birch', bps: 500 }); expect(partnerFor(box, web('b', NOW - 31 * DAY))).toBeUndefined(); expect(partnerFor(box, web('c', NOW - DAY, '0031 655 500 178'))).toBeUndefined()
    expect(partnerFor(box, web('d', NOW - DAY, undefined, { row: 'alder' }))).toEqual({ row: 'cedar', bps: 300 }); box.patch('buyer', 'birch', { partner: { bps: 500, until: NOW - 5 } }); expect(partnerFor(box, web('a', NOW - DAY))).toBeUndefined()
  })
})

describe('debts only some may see', () => {
  const role = (id: string) => ({ id, name: id, icon: 'x', order: 1, opens: ['customers', 'orders', 'money'], parts: Object.fromEntries(['customers', 'orders', 'bills', 'days', 'files', 'jobs'].map((one) => [one, { sees: 'all', add: true, change: true }])), tables: {}, rest: { sees: 'all', add: true, change: true }, ...base }) as unknown as Role
  const walled = () => open({ role: [role('trade'), role('desk')], person: [...bare({ name: 'H' }).person!, PERSON('sam'), PERSON('kim', { roles: ['trade'] }), PERSON('lee', { roles: ['desk'] }), PERSON('bot', { agent: true, boss: 'sam' }), PERSON('aide', { agent: true, boss: 'me' })], buyer: [buyer('alder', { group: 'g' }), buyer('birch', { group: 'plain' })], order: [done('a', 5_000, { by: 'sam' }), done('b', 5_000, { row: 'birch' })], payment: [paid('p', 'a', 100)], bill: [{ ...billFor(open(), done('a', 5_000)), id: 'ab', state: 'sent', by: 'sam' }],
    thread: [{ id: 't', wire: 'web', who: { name: 'Alder' }, row: 'alder', state: 'open', at: 1 } as never], turn: [{ id: 'u', thread: 't', way: 'in', words: 'hi', at: 1 } as never], call: [{ id: 'c', to: 'alder', name: 'Alder', why: '', how: 'spoke', ...base }], notice: [{ id: 'n', to: 'sam', by: 'me', at: 1, words: 'Alder owes', on: { of: 'row', id: 'alder' } } as never] }, { groups: [{ id: 'g', name: 'Dealers', less: '10', hush: ['trade'] }, { id: 'plain', name: 'P', less: '1' }] })
  const all: [Kind, string][] = [['row', 'alder'], ['buyer', 'alder'], ['order', 'a'], ['bill', 'ab'], ['payment', 'p'], ['thread', 't'], ['turn', 'u'], ['call', 'c'], ['notice', 'n']]
  it('the owner and the named role see them; to everybody else and their agents they are not there', () => {
    const box = walled(), can = (who: string) => all.map(([of, id]) => sees(box, who, of, box.one(of, id)! as never))
    expect(can('me').slice(0, -1).every(Boolean)).toBe(true); expect(can('kim').slice(0, -1).every(Boolean)).toBe(true); for (const who of ['sam', 'lee', 'bot']) expect([who, can(who).some(Boolean)]).toEqual([who, false])
    expect(sees(box, 'aide', 'row', box.one('row', 'alder')!)).toBe(true); expect(sees(box, 'sam', 'order', box.one('order', 'b')!)).toBe(true); expect(sees(box, 'sam', 'row', box.one('row', 'birch')!)).toBe(true)
  })
  it('an agreement that holds puts them behind it as well', () => { const box = walled(); box.put('accord', { id: 'x', number: 'A1', row: 'birch', who: 'Birch', group: 'g', currency: 'EUR', from: '2027-01-01', until: '2027-12-31', state: 'signed', signed: { name: 'B', at: 5, from: '', seal: '' }, ...base }); expect(sees(box, 'sam', 'row', box.one('row', 'birch')!)).toBe(false) })
})

describe('every way round leads through the same rule', () => {
  const RULE: Partial<House> = { ahead: [{ id: 'r', percent: '30' }] as Ahead[] }, parcel = (id: string, on: string) => ({ id, order: on, number: id, carrier: 'own', state: 'made', steps: [{ id: 's', to: 'made', on: '2027-03-03', from: 'hand', by: 'me', at: NOW }], to: { name: 'Alder', place: 'x' }, cod: 0, currency: 'EUR', ...base }) as never
  it('a parcel is neither packed nor sent off before the part ahead is here, and the order says to take the money', () => {
    const box = open({ order: [order('a', 10_000)], parcel: [parcel('p', 'a')] }, RULE), next = () => nextFor(box, box.one('order', 'a')!, tillOf(box).order(box.one('order', 'a')!), '2027-03-03')
    expect(pack(box, 'p')).toBe('unpaid'); expect(move(box, 'p', 'out')).toBe('unpaid'); expect(bring(box, 'a', 'ready')).toBe('ahead'); expect(box.one('parcel', 'p')).toMatchObject({ state: 'made' }); expect(box.one('parcel', 'p')!.packed).toBeUndefined(); expect(next()).toMatchObject({ does: 'pay', missing: { is: 'money', cents: 3_000 } })
    pay(box, { order: 'a', way: 'cash', amount: 3_000 }); expect(next()!.does).toBe('ready'); expect(pack(box, 'p')).toBeUndefined(); expect(box.one('order', 'a')!.state).toBe('ready')
  })
  it('over the counter so much is paid at once, or it is no sale', () => {
    const drawer = { id: 'd', at: NOW, by: 'me', currency: 'EUR', float: 0, moves: [] } as never, basket = { id: 'b', lines: [line('x', 10_000)], who: 'Alder', row: 'alder' } as never, box = open({ drawer: [drawer] }, RULE)
    expect(sell(box, basket, [{ way: 'card', amount: 2_999 }] as never, drawer)).toBe('ahead'); expect(box.all('order')).toHaveLength(0); expect(box.all('payment')).toHaveLength(0); expect(sell(box, basket, [{ way: 'card', amount: 3_000 }] as never, drawer)).toMatchObject({ state: 'over' }); expect(sell(box, basket, [{ way: 'card', amount: 3_000 }] as never, drawer)).toBe('twice'); expect(box.all('payment')).toHaveLength(1)
  })
  it('an order they sent in gets its one invoice whichever button says yes', () => {
    const sent = order('a', 9_000, { state: 'draft', steps: [], from: 'trade', saw: { at: NOW, prices: { a1: 9_000 } } } as Partial<Order>), box = open({ order: [sent], buyer: [buyer('alder', { group: 'trade' })] })
    expect(onTo(box, 'a', 'confirmed')).toBeUndefined(); expect(box.all('bill')).toMatchObject([{ id: 'yes-a', state: 'draft', lines: [{ price: 9_000 }] }]); expect(sayYes(box, 'a')).toBe('twice'); expect(onTo(box, 'a', 'confirmed')).toBe('twice'); expect(box.all('bill')).toHaveLength(1)
    const full = open({ order: [sent], buyer: [buyer('alder', { group: 'trade', firm: FIRM })] }); expect(sayYes(full, 'a')).toBe('sent'); expect(full.all('bill')).toMatchObject([{ state: 'sent' }])
  })
  it('another share counts from its day on: what was earned before stays as it was, also over a pause', () => {
    const one = agreed(undefined, 500, 100), two = agreed(one, 800, 200), off = { ...two, until: 300 }, on = agreed(off, 1_000, 400)
    expect([50, 100, 199].map((at) => rateAt(one, at))).toEqual([0, 500, 500]); expect([50, 150, 200].map((at) => rateAt(two, at))).toEqual([0, 500, 800]); expect([250, 300].map((at) => rateAt(off, at))).toEqual([800, 0]); expect([50, 150, 250, 350, 400].map((at) => rateAt(on, at))).toEqual([0, 500, 800, 0, 1_000])
  })
})
