// A customer who buys all year: what they pay, how long they have, what was agreed and what they are sent. Each case is one that went wrong somewhere,
// or one somebody would try: a price an owner never gave, a quote that changes after it was read, one side of a set-off booked alone.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Accord, Bill, Buy, Change, Held, House, Kind, Order, OrderLine, PartPlan, Payment, Person, Table } from '../workspace/src/base/model.ts'
import { refused } from '../workspace/src/people/refused.ts'
import { cutsAt } from '../workspace/src/till/cuts.ts'
import { draft, end, needsOwner, reopen, sealOf, send, sign } from '../workspace/src/trade/accord.ts'
import { noteFor, newCode, MOST } from '../workspace/src/trade/note.ts'
import { papersOf } from '../workspace/src/books/papers.ts'
import { answer, offsetSays, propose, sidesOf, undo, writes } from '../workspace/src/trade/offset.ts'
import { begunOn, monthsOn, nextPart, partsOf, spreadOf, standOf } from '../workspace/src/trade/parts.ts'
import { soldTo } from '../workspace/src/chatorder/acts.ts'
import { emptyDraft } from '../workspace/src/chatorder/draft.ts'
import { groupFor, mostFor, priceFor, repriced, termFor } from '../workspace/src/trade/terms.ts'
import { debtors } from '../workspace/src/debts/owed.ts'
import { sayYes, send as submit, previewBalance } from '../workspace/src/trade/acts.ts'
import { pendingBalance, signCredit, wrongCredit } from '../workspace/src/trade/credit.ts'
import { needsYes } from '../workspace/src/yes/gate.ts'
import { overLimit } from '../workspace/src/debts/limit.ts'
import { waiting } from '../workspace/src/bank/books.ts'
import { bookOf } from '../workspace/src/cash/book.ts'
import { billFor } from '../workspace/src/order-rules/acts.ts'
import { convert, conversionKey, decideQuote, quoteText, quoteStop, step, wrongQuote } from '../workspace/src/order-rules/quotes.ts'
import { join } from '../workspace/src/customers/join.ts'
import { frontOf, ordersOf } from '../workspace/src/trade/mine.ts'
import { newPlace, planned, setBuyer, setDays, sharesWay } from '../workspace/src/trade/terms.ts'
import { differs, sentOnce, wrongVersions } from '../workspace/src/trade/versions.ts'

const NOW = new Date('2027-03-03T10:00:00').getTime(), DAY = '2027-03-03'
beforeEach(() => { vi.useFakeTimers({ now: NOW }) })
const PERSON = (id: string, more: Partial<Person> = {}): Person => ({ id, name: id, role: '', team: '', email: '', access: 'member', ...more })
const base = { by: 'me', at: 1 }, made = { ...base, made: 1, order: 1 }
const FIRMS = { ...base, id: 'firms', name: 'Firms', one: 'firm', icon: 'Table2', order: 1, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'days', name: 'Days to pay', type: 'number' }, { id: 'limit', name: 'Credit limit', type: 'money' }] } as Table
const GOODS = { ...base, id: 'goods', name: 'Goods', one: 'thing', icon: 'Table2', order: 2, views: [], sell: { price: 'price' }, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'price', name: 'Price', type: 'money' }] } as Table
const HOUSE: Partial<House> = { currency: 'EUR', days: 14, upTo: 100_000, groups: [{ id: 'trade', name: 'Trade', less: '10', days: 30 }, { id: 'big', name: 'Big', less: '20', prices: { chair: 700 } }] }
const line = (id: string, stock: string | undefined, price: number, count = 1): OrderLine => ({ id, words: id, count, price, tax: '0', ...(stock ? { stock } : {}) })
const order = (id: string, price: number, more: Partial<Order> = {}): Order => ({ id, number: id.toUpperCase(), who: 'Alder', row: 'alder', state: 'over', currency: 'EUR', lines: [line(`${id}1`, undefined, price)], steps: [{ id: `${id}s`, to: 'over', by: 'me', at: NOW - 86_400_000 }], from: 'hand', by: 'me', at: NOW - 86_400_000, ...more }) as Order
const buy = (id: string, price: number, more: Partial<Buy> = {}): Buy => ({ id, number: id.toUpperCase(), from: 'mill', who: 'Alder mill', day: '2027-02-01', due: '2027-02-20', state: 'in', currency: 'EUR', lines: [{ id: `${id}1`, stock: 'chair', words: 'Wood', count: 1, price }], steps: [], by: 'me', at: 1, ...more }) as Buy
function open(more: Held = {}, me = 'me') {
  const held = bare({ name: 'House' })
  return new Box(memorySource(), { ...held, house: [{ ...held.house![0]!, ...HOUSE, me }], person: [...held.person!, PERSON('sam', { boss: 'me' }), PERSON('kim', { boss: 'sam' })], table: [FIRMS, GOODS],
    row: [{ ...made, id: 'alder', table: 'firms', values: { name: 'Alder' } }, { ...made, id: 'birch', table: 'firms', values: { name: 'Birch', days: 0, limit: 500 } }, { ...made, id: 'mill', table: 'firms', values: { name: 'Alder mill' } }, { ...made, id: 'chair', table: 'goods', values: { name: 'Chair', price: 10 } }, { ...made, id: 'lamp', table: 'goods', values: { name: 'Lamp', price: 20 } }], ...more } as Held)
}
const signedOne = (more: Partial<Accord> = {}): Accord => ({ id: 'ac', number: 'A0001', row: 'alder', who: 'Alder', currency: 'EUR', from: '2027-01-01', until: '2027-12-31', state: 'signed', signed: { name: 'Al', at: 5 } as never, by: 'me', at: 1, ...more })
/** What a server says to these edits by this person. */
const says = (box: Box, by: string, ...edits: [Kind, object | null, object | null][]) => refused(box, edits.map(([of, was, now], n): Change => ({ id: `c${n}`, of, item: ((now ?? was) as { id: string }).id, was: was as never, now: now as never, by, at: NOW })))

describe('credit at confirmation', () => {
  const ask = (box: Box) => submit(box, 'alder', { as: 'pending', counts: new Map([['chair', 15]]), seen: new Map([['chair', 1000]]) })
  const setup = (debt: number) => open({ order: [order('previous', debt)], accord: [signedOne({ limit: 50_000 })] })
  it('keeps a submitted order, shows its exact debt and refuses even an owner without explicit consent', () => {
    const box = setup(40_000)
    expect(previewBalance(box, 'alder', new Map([['chair', 15]]))).toEqual({ owes: 55_000, limit: 50_000, held: true })
    expect(ask(box)).toMatchObject({ state: 'draft', overLimitAtSubmit: true })
    expect(ordersOf(box, 'alder').find(one => one.id === 'pending')?.balance).toMatchObject({ owes: 55_000, held: true })
    expect(sayYes(box, 'pending', { override: false, reason: 'Later' })).toBe('creditLimit')
    expect(sayYes(box, 'pending', { override: true, reason: ' ' })).toBe('creditLimit')
    expect(box.all('bill')).toHaveLength(0)
  })
  it('re-reads a later invoice, signs the owner’s reason and refuses edits to it', () => {
    const box = setup(30_000)
    expect(ask(box)).toMatchObject({ overLimitAtSubmit: false })
    const was = box.one('order', 'pending')!
    const late = { ...billFor(box, order('late', 10_000)), id: 'late', order: undefined, state: 'sent' as const }
    box.put('bill', late)
    expect(pendingBalance(box, was)).toMatchObject({ owes: 55_000, held: true })
    const now = { ...was, state: 'confirmed' as const }, check = (next: Order, by = 'me', before = was) => wrongCredit(box, [{ id: 'c', item: was.id, of: 'order', by, was: before, now: next, at: NOW }])
    expect(check(now)).toContain('credit limit')
    const forged = { ...now, creditOverride: { by: 'sam', at: 1, reason: 'Later', override: true as const } }
    expect(check(forged, 'sam')).toBeTruthy()
    expect(signCredit(box, 'me', was, forged).creditOverride).toMatchObject({ by: 'me', at: NOW })
    expect(sayYes(box, was.id)).toBe('creditLimit')
    expect(sayYes(box, was.id, { override: true, reason: '  Seven more days  ' })).toBe('draft')
    const confirmed = box.one('order', was.id)!
    expect(confirmed.creditOverride).toEqual({ by: 'me', at: NOW, override: true, reason: 'Seven more days' })
    expect(check(confirmed)).toBeUndefined()
    expect(check({ ...confirmed, creditOverride: undefined }, 'me', confirmed)).toBeTruthy()
    expect(sayYes(box, was.id)).toBe('twice')
    expect(box.all('bill').filter(one => one.order === was.id)).toHaveLength(1)
  })
  it('warn mode preserves the submit flag without holding the order for a second approval', () => {
    const box = setup(40_000)
    box.patch('house', 'house', { creditLimitMode: 'warn' })
    ask(box)
    const was = box.one('order', 'pending')!
    expect(was.overLimitAtSubmit).toBe(true)
    expect(pendingBalance(box, was)?.held).toBe(false)
    expect(needsYes(box, 'sam', [{ of: 'order', item: was.id, was, now: { ...was, state: 'confirmed' } }])).toBeNull()
    expect(sayYes(box, was.id)).toBe('draft')
    expect(box.one('order', was.id)?.creditOverride).toBeUndefined()
  })
})

describe('one conversion per version', () => {
  const draft = (stock?: string, until = DAY) => order('q', 1000, { state: 'draft', steps: [], lines: [line(stock ?? 'Design', stock, 1000)], quote: { step: 'new', at: NOW, until } })
  for (const stock of [undefined, 'chair']) it('keeps one order on the final day for ' + (stock ?? 'a service'), () => {
    const box = open({ order: [draft(stock)] })
    expect(step(box, 'q', 'sent')).toBeUndefined()
    const key = conversionKey(box.one('order', 'q')!)
    expect(convert(box, 'q', key)).toMatchObject({ alreadyExisted: false, order: { id: 'q', state: 'confirmed' } })
    expect(convert(box, 'q', key)).toMatchObject({ alreadyExisted: true, order: { id: 'q' } })
    expect(box.all('order')).toHaveLength(1)
    expect(box.one('order', 'q')!.steps).toHaveLength(1)
    expect(convert(box, 'q', 'another')).toBe('twice')
  })
  it('refuses expired quotes on both the button and a direct write, even with a held acceptance', () => {
    const box = open({ order: [draft('chair', '2027-03-02')] })
    step(box, 'q', 'sent')
    const was = box.one('order', 'q')!
    box.patch('order', 'q', { quote: { ...was.quote!, took: { name: 'Buyer', at: NOW, n: 1 } } })
    expect(step(box, 'q', 'yes')).toBe('expired')
    expect(wrongQuote(box, was, { ...was, state: 'confirmed' }, 'me')).toBe('expired')
    expect(box.one('order', 'q')!.state).toBe('draft')
  })
  it('holds a discounted version for another owner, and never includes internal notes in chat', () => {
    const box = open({ order: [{ ...draft('chair'), by: 'sam', discountReason: 'Private', off: { cents: 120 }, note: 'Internal' }] }, 'sam')
    step(box, 'q', 'sent')
    const sent = box.one('order', 'q')!
    expect(quoteText(sent, String, 'Total')).toContain('880')
    expect(quoteText(sent, String, 'Total')).not.toMatch(/Private|Internal/)
    expect(step(box, 'q', 'yes')).toBe('review')
    expect(decideQuote(box, 'q', true)).toBe('review')
    box.me = 'me'
    expect(decideQuote(box, 'q', true)).toBeUndefined()
    expect(step(box, 'q', 'yes')).toBeUndefined()
  })
  it('blocks conversion outside the saved trade group', () => {
    const box = open({ order: [draft('chair')], buyer: [{ id: 'alder', code: 'C1', group: 'trade', ...base }] })
    box.patch('house', 'house', { groups: [{ id: 'trade', name: 'Trade', less: '0', hush: ['trade'] }] })
    step(box, 'q', 'sent')
    expect(quoteStop(box, box.one('order', 'q')!, DAY, 'sam')).toBe('review')
  })
})

describe('what they pay and when', () => {
  it('the agreement first, then their own, their group, the house; zero is an answer', () => {
    const box = open({ buyer: [{ id: 'alder', code: 'C1', group: 'trade', ...base }] })
    expect([termFor(box, 'alder'), termFor(box, 'birch'), termFor(box, 'mill'), termFor(box, undefined)]).toEqual([{ days: 30, says: 'group' }, { days: 0, says: 'own' }, { days: 14, says: 'house' }, { days: 14, says: 'house' }])
    box.put('accord', signedOne({ days: 45, limit: 9_000 })); expect([termFor(box, 'alder').days, mostFor(box, 'alder', 'EUR'), mostFor(box, 'birch', 'EUR')]).toEqual([45, 9_000, 50_000])
  })
  it('an agreement holds on its first and last day, and on no other, and not once it is ended', () => {
    const box = open({ accord: [signedOne({ days: 45 })] }), on = (day: string) => termFor(box, 'alder', day).days
    expect([on('2026-12-31'), on('2027-01-01'), on('2027-12-31'), on('2028-01-01')]).toEqual([14, 45, 45, 14])
    end(box, 'ac', 'They moved'); expect(on(DAY)).toBe(14)
  })
  it('one that is not signed changes nothing', () => { for (const state of ['draft', 'asks', 'sent'] as const) expect(priceFor(open({ accord: [signedOne({ state, prices: { chair: 1 } })] }), 'alder', 'chair')).toBe(1000) })
  it('the group, its own price for a thing, and a price that was agreed', () => {
    const box = open({ buyer: [{ id: 'alder', code: 'C1', group: 'big', ...base }] })
    expect([priceFor(box, 'alder', 'chair'), priceFor(box, 'alder', 'lamp'), priceFor(box, 'birch', 'chair'), priceFor(box, undefined, 'chair')]).toEqual([700, 1600, 1000, 1000])
    box.put('accord', signedOne({ prices: { chair: 650 } })); expect([priceFor(box, 'alder', 'chair'), priceFor(box, 'alder', 'lamp')]).toEqual([650, 1600])
  })
  it('a group that was taken away is none', () => { const box = open({ buyer: [{ id: 'alder', code: 'C1', group: 'gone', ...base }] }); expect([groupFor(box, 'alder'), priceFor(box, 'alder', 'chair')]).toEqual([undefined, 1000]) })
  it('an order from a chat: whoever is picked after the goods gets their price, the next one theirs, and a typed one stays', () => {
    const box = open({ buyer: [{ id: 'alder', code: 'C1', group: 'trade', ...base }], accord: [signedOne({ prices: { chair: 650 } })] }), nobody = { ...emptyDraft(), lines: [line('a', 'chair', 1000), line('b', 'lamp', 1234)] }, theirs = soldTo(box, { ...nobody, who: 'Alder', row: 'alder' }, undefined)
    expect(theirs.lines.map((one) => one.price)).toEqual([650, 1234]); expect(soldTo(box, { ...theirs, who: 'Birch', row: 'birch' }, 'alder').lines.map((one) => one.price)).toEqual([1000, 1234])
  })
  it('another customer on the same sale gets theirs; a typed price stays', () => { const box = open({ buyer: [{ id: 'alder', code: 'C1', group: 'trade', ...base }] }); expect(repriced(box, [line('a', 'chair', 1000), line('b', 'lamp', 1234)], undefined, 'alder').map((one) => one.price)).toEqual([900, 1234]) })
  it('their price at the counter is no cut, for them and for nobody else', () => {
    const box = open({ buyer: [{ id: 'alder', code: 'C1', group: 'trade', ...base }] }), sale = (row: string) => ({ ...order('s', 0), row, drawer: 'd', lines: [line('a', 'chair', 900)] }), at = (row: string) => cutsAt(box, null, sale(row), (good, when) => priceFor(box, row, good, when))
    expect([at('alder'), at('birch')]).toEqual([false, true])
  })
})

describe('an agreement', () => {
  it('waits for an owner where it gives more than the house lets anybody give', () => {
    const box = open({}, 'sam'), one = draft(box, 'alder', 'Alder'); expect(send(box, one.id)).toBe('empty')
    box.patch('accord', one.id, { days: 60, limit: 100_000 }); expect(needsOwner(box, box.one('accord', one.id)!)).toEqual([])
    box.patch('accord', one.id, { limit: 100_001, group: 'big', prices: { chair: 1 } }); expect(needsOwner(box, box.one('accord', one.id)!)).toEqual(['limit', 'group', 'prices'])
    expect([send(box, one.id), send(box, one.id)]).toEqual(['asks', 'owner'])
  })
  it('no most in the house: any limit waits', () => { const box = open(); box.patch('house', 'house', { upTo: undefined }); expect(needsOwner(box, signedOne({ limit: 1 }))).toEqual(['limit']) })
  it('is signed word for word, once, by somebody with a name, in its days', () => {
    const box = open(), one = draft(box, 'alder', 'Alder'); box.patch('accord', one.id, { prices: { chair: 600 } }); expect(send(box, one.id)).toBe('sent')
    const now = box.one('accord', one.id)!, seal = sealOf(now), as = { name: 'Al Der', how: 'typed' } as never as Parameters<typeof sign>[2]
    expect([sign(box, one.id, { ...as, seal: 'x' }), sign(box, one.id, { ...as, name: ' ', seal }), sign(box, one.id, { ...as, seal }), sign(box, one.id, { ...as, seal })]).toEqual(['closed', 'empty', undefined, 'closed'])
    expect(priceFor(box, 'alder', 'chair')).toBe(600)
  })
  it('a yes is to these terms: changed after it, it asks again', () => {
    const box = open(), one = draft(box, 'alder', 'Alder'); box.patch('accord', one.id, { limit: 200_000 }); send(box, one.id); reopen(box, one.id); box.patch('accord', one.id, { yes: { by: 'me', at: 1, seal: sealOf(signedOne()) } })
    const was = box.one('accord', one.id)!; expect(says(box, 'sam', ['accord', was, { ...was, state: 'sent' }])).toMatch(/owner/)
  })
  it('the server holds every way round it', () => {
    const box = open({ accord: [signedOne({ days: 5 })] }), was = box.one('accord', 'ac')!
    expect(says(box, 'sam', ['accord', was, { ...was, days: 90 }])).toMatch(/stays as it was sent/)
    expect(says(box, 'sam', ['accord', was, null])).toBeTruthy(); expect(says(box, 'sam', ['accord', was, { ...was, state: 'draft', signed: undefined }])).toBeTruthy()
    expect(says(box, 'sam', ['accord', null, { ...signedOne({ id: 'new', days: 5 }) }])).toBeTruthy()
    expect(says(box, 'sam', ['accord', was, { ...was, state: 'off', off: { by: 'sam', at: 1, why: ' ' } }])).toMatch(/why/)
    expect(says(box, 'sam', ['accord', was, { ...was, state: 'off', off: { by: 'sam', at: 1, why: 'Over' } }])).toBeUndefined()
  })
})

describe('a quote with versions', () => {
  const asked = () => order('q', 1000, { state: 'draft', quote: { state: 'draft', until: '2027-04-01' } as never })
  it('is frozen as it went out, and sent twice is one', () => {
    const one = asked(), first = sentOnce(one, 'me', NOW, DAY), sent = { ...one, quote: { ...one.quote!, ...first } }
    expect(sentOnce(sent, 'me', NOW + 1, DAY).versions).toBe(first.versions)
    const next = { ...sent, lines: [{ ...one.lines[0]!, price: 900 }, line('extra', undefined, 50)] }, both = sentOnce(next, 'me', NOW + 1, DAY).versions!
    expect(both.map((each) => [each.n, each.all])).toEqual([[1, 1000], [2, 950]])
    expect(differs(both[0]!, both[1]!)).toMatchObject({ all: { was: 1000, now: 950 }, lines: [{ is: 'changed' }, { is: 'new', words: 'extra' }] })
  })
  it('nobody rewrites one that went out, drops one, or slips one in that says something else', () => {
    const one = asked(), sent = { ...one, quote: { ...one.quote!, ...sentOnce(one, 'me', NOW, DAY) } }, [first] = sent.quote.versions!, quote = (versions: unknown[]) => ({ ...sent, quote: { ...sent.quote, versions } }) as Order
    expect([wrongVersions(one, sent), wrongVersions(sent, quote([{ ...first!, all: 1 }])), wrongVersions(sent, quote([])), wrongVersions(sent, quote([first, { ...first!, n: 2, all: 5 }])), wrongVersions(sent, quote([first, { ...first!, n: 3 }]))]).toEqual([false, true, true, true, true])
    expect(says(open({ order: [sent] }), 'sam', ['order', sent, quote([])])).toMatch(/stays as it was sent/)
  })
})

describe('paid in parts', () => {
  const plan = (more: Partial<PartPlan> = {}): PartPlan => ({ id: 'p', months: 3, first: '30', fee: '0', ...more })
  it('the parts add up to the cent, for every total and every plan', () => {
    for (const currency of ['EUR', 'VND']) for (const months of [1, 2, 3, 6, 12]) for (const first of ['0', '20', '33']) for (const fee of ['0', '3']) for (const total of [99_999, 100_000, 1_234_567, 33_333_301]) {
      const one = spreadOf(total, plan({ months, first, fee }), currency); if (!one) continue
      const parts = partsOf(total + one.fee, plan({ months, first, fee }), currency, '2027-01-31', one.fee)!
      expect(parts.reduce((n, each) => n + each.cents, 0)).toBe(total + one.fee); expect(parts.every((each) => each.cents > 0)).toBe(true); expect(parts.length).toBe(months + (one.first ? 1 : 0))
    }
  })
  it('the 31st is the last of a short month, and the 31st again', () => expect([1, 2, 3, 13].map((n) => monthsOn('2027-01-31', n))).toEqual(['2027-02-28', '2027-03-31', '2027-04-30', '2028-02-29']))
  it('begun later, with nothing down, the first is still a month away', () => { const parts = partsOf(90_000, plan({ first: '0' }), 'EUR', '2027-01-10')!; expect(begunOn(parts, '2027-01-10', '2027-03-20').map((one) => one.on)).toEqual(['2027-04-20', '2027-05-20', '2027-06-20']) })
  it('money fills the first part first', () => { const parts = partsOf(100_000, plan(), 'EUR', DAY)!; expect([standOf(parts, 100_000 - 30_000).map((one) => one.left)[0], nextPart(parts, 65_000)?.left, nextPart(parts, 0)]).toEqual([0, parts[1]!.cents - 5_000, undefined]) })
  it('a plan that is off, too small a sum, or nothing left is not offered', () => expect([spreadOf(1000, plan({ off: true }), 'EUR'), spreadOf(1000, plan({ least: 2000 }), 'EUR'), spreadOf(300, plan({ months: 12 }), 'EUR'), spreadOf(0, plan(), 'EUR')]).toEqual([undefined, undefined, undefined, undefined]))
})

describe('the words on a transfer', () => {
  it('one transfer with nothing but their code on it is found to be for all their bills', () => {
    const bill = (id: string, cents: number, who: string, row: string): Bill => ({ id, way: 'in', number: id.toUpperCase(), who, row, lines: [{ id: 'l', words: 'x', count: 1, price: cents }], tax: '0', currency: 'EUR', sent: '2027-02-01', due: '2027-02-20', state: 'sent', by: 'me', at: 1 })
    const bills = [bill('inv-1', 1_100, 'Alder', 'alder'), bill('inv-2', 2_300, 'Alder', 'alder'), bill('inv-3', 700, 'Alder', 'alder'), bill('inv-4', 3_400, 'Birch', 'birch')], best = (words: string, more: Held = {}) => {
      const box = open({ bill: bills, buyer: [{ id: 'alder', code: 'CABC234', by: 'me', at: 1 }], account: [{ id: 'b', name: 'Bank', currency: 'EUR', by: 'me', at: 1 } as never], entry: [{ id: 'e', account: 'b', on: DAY, cents: 4_100, words, currency: 'EUR', by: 'me', at: 1 } as never], ...more })
      const [guess] = waiting(box as never)[0]?.guesses ?? []; return guess && [guess.sure, guess.acts.map((one) => ('id' in one ? one.id : '')).sort()]
    }
    expect(best('REF cabc234 thanks')).toEqual([true, ['inv-1', 'inv-2', 'inv-3']]); expect(best('REF XCABC2345')?.[0]).not.toBe(true)
  })
  it('all the numbers while they fit, else their code; never two bills as one', () => { expect([noteFor('CABC', ['INV-1', 'INV-2']), noteFor('CABC', Array.from({ length: 6 }, (_, n) => `INV-000${n}`)), noteFor('CABC', ['ĐH1', 'DH1'])]).toEqual(['INV-1-INV-2', 'CABC', 'CABC']); expect(noteFor('CABC', ['X'.repeat(40)]).length).toBeLessThanOrEqual(MOST) })
  it('a code is easy to type', () => { for (let n = 0; n < 200; n++) expect(newCode(new Set())).toMatch(/^C[A-HJ-NP-Z2-9]{6}$/) })
})

describe('what they owe set against what we owe', () => {
  const both = (me = 'kim') => open({ order: [order('o1', 3000), order('o2', 5000)], buy: [buy('b1', 2000), buy('b2', 4000)], buyer: [{ id: 'alder', code: 'C1', seller: 'mill', ...base }] }, me)
  const ask = (box: Box, cents: number) => propose(box, { row: 'alder', seller: 'mill', who: 'Alder', cents, why: 'Both ways' }), as = (box: Box, me: string) => { box.me = me }
  it('never more than the smaller side, never without a reason, one at a time', () => {
    const box = both(); expect(sidesOf(box, 'alder', 'mill', 'EUR')).toEqual({ theirs: 8000, ours: 6000 })
    expect([ask(box, 6001), ask(box, 0), propose(box, { row: 'alder', seller: 'mill', who: 'Alder', cents: 5, why: ' ' })]).toEqual([{ why: 'over' }, { why: 'empty' }, { why: 'why' }])
    ask(box, 4500); expect(ask(box, 1)).toEqual({ why: 'waits' })
  })
  it('whoever asked cannot agree with their other login', () => {
    const box = both(), one = ask(box, 4500) as { id: string }, sams = box.one('person', 'sam')!.email
    box.patch('person', 'kim', { email: 'kim@team.test' }); box.patch('person', 'sam', { email: 'Kim+till@team.test' }); as(box, 'sam')
    expect(answer(box, one.id, true)).toEqual({ why: 'self' }); box.patch('person', 'sam', { email: sams ?? '' }); expect(answer(box, one.id, true)).toBeUndefined()
  })
  it('somebody else agrees; the oldest go first; both sides fall by the same; undone the same way', () => {
    const box = both(), one = ask(box, 4500) as { id: string }; expect(answer(box, one.id, true)).toEqual({ why: 'self' })
    as(box, 'sam'); expect(answer(box, one.id, true)).toBeUndefined(); expect(sidesOf(box, 'alder', 'mill', 'EUR')).toEqual({ theirs: 3500, ours: 1500 })
    expect(box.all('payment').map((pay) => [pay.order, pay.amount])).toEqual([['o1', 3000], ['o2', 1500]]); expect(answer(box, one.id, true)).toEqual({ why: 'state' })
    expect(undo(box, one.id, 'Wrong firm')).toBeUndefined(); expect(answer(box, one.id, true)).toEqual({ why: 'self' }); as(box, 'me'); expect(answer(box, one.id, true)).toBeUndefined()
    expect([sidesOf(box, 'alder', 'mill', 'EUR'), box.one('offset', one.id)!.state, box.all('payment').length]).toEqual([{ theirs: 8000, ours: 6000 }, 'back', 4])
  })
  it('in the books both debts are smaller by it, no bank or cash hears of it, and undone it is as it was', () => {
    const box = both(), books = () => { const by = new Map(papersOf(box as never).flatMap((one) => one.lines).map(([to]) => [to, 0])); for (const one of papersOf(box as never)) for (const [to, cents] of one.lines) by.set(to, by.get(to)! + cents); return by }, was = books(), one = ask(box, 4500) as { id: string }
    as(box, 'sam'); answer(box, one.id, true); const now = books(), moved = [...now].flatMap(([to, cents]) => (cents - (was.get(to) ?? 0) ? [[to, cents - (was.get(to) ?? 0)]] : [])).sort()
    expect(moved).toEqual([['customers', -4500], ['suppliers', 4500]]); undo(box, one.id, 'Wrong firm'); as(box, 'me'); expect(answer(box, one.id, true)).toBeUndefined(); expect(Object.fromEntries(books())).toEqual(Object.fromEntries(was))
  })
  it('refused when either side moved, and says both figures', () => {
    const box = both(), one = ask(box, 4500) as { id: string }; box.patch('order', 'o2', { state: 'cancelled' }); as(box, 'sam'); const no = answer(box, one.id, true)!
    expect(no).toMatchObject({ why: 'moved', was: { theirs: 8000 }, now: { theirs: 3000 } }); expect(offsetSays(no, 'en')).toMatch(/80.*30/); expect(box.all('payment')).toEqual([])
  })
  it('no server takes one side of it, a yes of their own, or a sum nobody agreed to', () => {
    const box = both(), one = ask(box, 4500) as never as import('../workspace/src/base/model.ts').Offset, { pays, bill } = writes(box, one, 'sam', NOW), step = (by: string) => ({ ...one, state: 'done', steps: [...one.steps, { to: 'done', by, at: NOW }], did: { pays: pays.map((pay) => pay.id), bill: bill.id } })
    const all = (by: string, some = pays, paper: Bill | null = bill): [Kind, object | null, object | null][] => [...some.map((pay): [Kind, null, Payment] => ['payment', null, pay]), ...(paper ? [['bill', null, paper] as [Kind, null, Bill]] : []), ['offset', one, step(by)]]
    expect(says(box, 'sam', ...all('sam'))).toBeUndefined()
    expect(says(box, 'kim', ...all('kim'))).toMatch(/Somebody else/); expect(says(box, 'sam', ...all('sam', pays, null))).toMatch(/Both sides/); expect(says(box, 'sam', ...all('sam', []))).toMatch(/Both sides/)
    expect(says(box, 'sam', ['payment', null, pays[0]!])).toMatch(/Both sides/); expect(says(box, 'sam', ['bill', null, bill])).toMatch(/Both sides/)
    expect(says(box, 'sam', ...all('sam', pays, { ...bill, lines: [{ ...bill.lines[0]!, price: 1 }] }))).toMatch(/Both sides/)
  })
  it('every step of it, to the last one that takes it back, is one the server lets through', () => {
    const box = both(), one = ask(box, 4500) as { id: string }, through = (by: string, run: () => unknown) => {
      const was = new Map<string, unknown>((['payment', 'bill', 'offset'] as const).flatMap((of) => (box.all(of) as { id: string }[]).map((each) => [`${of}/${each.id}`, structuredClone(each)] as [string, unknown]))), before = { all: (of: Kind) => (['payment', 'bill', 'offset'].includes(of) ? [...was].flatMap(([key, each]) => (key.startsWith(`${of}/`) ? [each] : [])) : box.all(of)), one: (of: Kind, id: string) => (['payment', 'bill', 'offset'].includes(of) ? was.get(`${of}/${id}`) : box.one(of, id)) }
      as(box, by); expect(run()).toBeUndefined()
      const steps = (['payment', 'bill', 'offset'] as const).flatMap((of) => (box.all(of) as { id: string }[]).filter((each) => JSON.stringify(each) !== JSON.stringify(was.get(`${of}/${each.id}`))).map((each, n): Change => ({ id: `${of}${n}`, of, item: each.id, was: (was.get(`${of}/${each.id}`) ?? null) as never, now: each as never, by, at: NOW })))
      expect(steps.length).toBeGreaterThan(0); expect(refused(before as never, steps)).toBeUndefined()
    }
    through('sam', () => answer(box, one.id, true)); through('sam', () => undo(box, one.id, 'Twice')); through('me', () => answer(box, one.id, true))
    expect(box.one('offset', one.id)!.state).toBe('back'); expect(bookOf(box as never).rows.filter((row) => row.of !== 'buy')).toEqual([])
  })
  it('what it wrote is not turned back on its own', () => {
    const box = both(), one = ask(box, 4500) as { id: string }; as(box, 'sam'); answer(box, one.id, true); const pay = box.all('payment')[0]!
    expect(says(box, 'sam', ['payment', null, { ...pay, id: 'x', dir: 'back', turns: pay.id, reason: 'other', why: 'no', offset: undefined }])).toMatch(/Both sides/)
  })
})

describe('what the rest of the books make of it', () => {
  it('money that has set out is not asked for a second time on their page, and stands there as on its way', () => {
    const box = open({ order: [order('o', 1_000), order('p', 400)], transit: [{ id: 't', how: 'transfer', cents: 1_000, currency: 'EUR', order: 'o', on: DAY, by: 'me', at: NOW }] })
    const front = frontOf(box, 'alder', DAY); expect([front.owing.map((one) => [one.owes, one.pay.cents]), front.away]).toEqual([[[400, 400]], [{ currency: 'EUR', cents: 1_000 }]])
    expect(ordersOf(box, 'alder').map((one) => [one.id, one.owes, one.away]).sort()).toEqual([['o', 0, 1_000], ['p', 400, 0]])
  })
  it('a yes on their page is a yes to what they read, whatever the draft says by the time we confirm it', () => {
    const box = open({ order: [order('q', 100, { state: 'draft', steps: [], quote: { step: 'new', at: 1 } })] })
    step(box, 'q', 'sent'); const one = box.one('order', 'q')!; box.patch('order', 'q', { quote: { ...one.quote!, took: { n: 1, name: 'Al', at: NOW } } }); box.patch('order', 'q', { lines: [line('q1', undefined, 999)] })
    expect(step(box, 'q', 'yes')).toBeUndefined(); expect([box.one('order', 'q')!.state, box.one('order', 'q')!.lines[0]!.price]).toEqual(['confirmed', 100])
  })
  it('the fee of a plan is worked out again when the goods change before it goes out, and goes with the plan', () => {
    const plan = { id: 'six', months: 2, first: '0', fee: '10' }, box = open({ order: [order('q', 10_000, { state: 'draft', steps: [], quote: { step: 'new', at: 1 } })] })
    box.patch('house', 'house', { plans: [plan] }); box.patch('order', 'q', planned(box.one('order', 'q')!, plan, 'Fee')); expect(box.one('order', 'q')!.lines.map((one) => one.price)).toEqual([10_000, 1_000])
    box.patch('order', 'q', { lines: box.one('order', 'q')!.lines.map((one) => (one.id === 'fee' ? one : { ...one, price: 20_000 })) }); step(box, 'q', 'sent')
    const sent = box.one('order', 'q')!; expect([sent.lines.at(-1)!.price, sent.lines.at(-1)!.words, sent.quote!.versions![0]!.all]).toEqual([2_000, 'Fee', 22_000])
    expect(planned(sent, undefined, 'Fee').lines).toHaveLength(1)
  })
  const PLAN: PartPlan = { id: 'p', months: 2, first: '50', fee: '0' }
  it('only a part that is past its day is late', () => {
    const parts = partsOf(100_000, PLAN, 'EUR', '2027-01-20')!, box = open({ order: [order('o', 100_000, { parts })] }), one = debtors(box, DAY)[0]!
    expect(one.pieces.map((each) => [each.due, each.owes, each.part, each.late > 0])).toEqual([['2027-01-20', 50_000, 1, true], ['2027-02-20', 25_000, 2, true], ['2027-03-20', 25_000, 3, false]]); expect([one.owes, one.over]).toEqual([100_000, 75_000])
  })
  it('the days of the group are the days on the invoice, and when a debt without one is late', () => {
    const box = open({ buyer: [{ id: 'alder', code: 'C1', group: 'trade', ...base }], order: [order('o', 100)] }); expect(billFor(box, box.one('order', 'o')!).due).toBe('2027-04-02'); expect(debtors(box, DAY)[0]!.pieces[0]!.due).toBe('2027-04-01')
  })
  it('a limit that was agreed holds an order that goes over it', () => { const box = open({ accord: [signedOne({ limit: 500 })] }), now = order('n', 501, { state: 'confirmed' }); expect(overLimit(box, [{ of: 'order', item: 'n', was: null, now }])).toMatchObject({ limit: 500, owes: 501 }) })
  it('set against each other, no money came in or went out', () => {
    const box = open({ order: [order('o1', 3000)], buy: [buy('b1', 2000)], buyer: [{ id: 'alder', code: 'C1', seller: 'mill', ...base }] }, 'kim'), before = bookOf(box).rows.length, one = propose(box, { row: 'alder', seller: 'mill', who: 'Alder', cents: 2000, why: 'x' }) as { id: string }
    box.me = 'sam'; answer(box, one.id, true); expect(box.all('payment').length).toBe(1); expect(bookOf(box).rows.length).toBe(before)
  })
  it('sent keeps a version, a change and sent again keeps the next, and yes takes what it said', () => {
    const box = open({ order: [order('q', 100_000, { state: 'draft', steps: [], quote: { step: 'new', at: 1, deposit: '30' } })] }); step(box, 'q', 'sent'); step(box, 'q', 'sent'); expect(box.one('order', 'q')!.quote!.versions!.length).toBe(1)
    box.patch('order', 'q', { lines: [line('z', undefined, 80_000)] }); step(box, 'q', 'sent'); step(box, 'q', 'yes'); expect(box.one('order', 'q')).toMatchObject({ state: 'confirmed', deposit: 24_000, quote: { versions: [{ all: 100_000 }, { all: 80_000 }] } })
  })
})
describe('what is written about them', () => {
  const REACH = { ...FIRMS, fields: [...FIRMS.fields, { id: 'mail', name: 'Email', type: 'email' }] } as Table, firm = (id: string, mail?: string) => ({ ...made, id, table: 'firms', values: { name: id, ...(mail ? { mail } : {}) } })
  it('has a code of its own from the first word on, and keeps it', () => { const box = open(), one = setBuyer(box, 'alder', { page: true }); expect(setBuyer(box, 'alder', { page: undefined }).code).toBe(one.code); expect(setBuyer(box, 'birch', {}).code).not.toBe(one.code) })
  it('says when a code would open the page of somebody else', () => {
    const box = open({ table: [REACH, GOODS], row: [firm('a', 'Al@x.example'), firm('b', ' al@x.example'), firm('c')] }); setBuyer(box, 'a', { page: true }); expect(sharesWay(box, 'b')).toBe('shared'); expect([sharesWay(box, 'a'), sharesWay(box, 'c')]).toEqual([undefined, 'none'])
  })
  it('their own days go into the column that is there, and out of it', () => { const box = open(); setDays(box, 'alder', 5, 'Days'); expect(termFor(box, 'alder')).toEqual({ days: 5, says: 'own' }); setDays(box, 'alder', undefined, 'Days'); expect(termFor(box, 'alder').says).toBe('house'); expect(box.one('table', 'firms')!.fields).toHaveLength(3) })
  it('two customers made one keep the addresses of both, and an agreement stays with the one who signed it', () => {
    const box = open({ accord: [signedOne({ row: 'birch', days: 3 })] }), at = (place: string) => ({ ...newPlace(), name: place, place }); setBuyer(box, 'alder', { places: [at('one')] }); setBuyer(box, 'birch', { places: [at('one'), at('two')] })
    expect(join(box, box.one('table', 'firms')!, box.one('row', 'alder')!, box.one('row', 'birch')!)).toBe(true); expect(box.one('buyer', 'alder')!.places!.map((one) => one.place)).toEqual(['one', 'two']); expect(termFor(box, 'alder').says).not.toBe('accord')
  })
})
