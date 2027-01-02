// Stock, lowest price and second person, each asked where a sale is really written: over HTTP to a running server, as different people.
// Synthetic goods and people.
import { afterEach, describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { newId, type Deed, type Gate, type Held, type Order, type Payment, type Row } from '../workspace/src/base/model.ts'
import { priceWaitCall } from '../workspace/src/goods/price-wait.ts'
import { NOWHERE, trial } from '../workspace/src/hands/trial.ts'
import { bring, comeBack, pay, turnBack } from '../workspace/src/order-rules/acts.ts'
import { decideQuote, step as quoteStep } from '../workspace/src/order-rules/api.ts'
import { stopSays } from '../workspace/src/order-rules/say.ts'
import { saveSale } from '../workspace/src/orders/save-sale.ts'
import { came, edit, open, shutAll, type Browser, type Os } from './workspace-ways-kit.ts'

afterEach(shutAll)
const FEW = stopSays('few', 'en'), SECOND = stopSays('second', 'en'), DAY = '2026-12-01'

/** A lamp kept by batch and a cup that is only counted, ten of each, at a cost of 100.00. Bob may give things away, Cy may not. */
async function shop() {
  const os = await open(), at = 1, table = os.box.all('table')[0]!, house = os.box.one('house', 'house')!, cost = 10_000
  os.box.put('table', { ...table, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'left', name: 'Left', type: 'number' }, { id: 'price', name: 'Price', type: 'money' }, { id: 'cost', name: 'Cost', type: 'money' }], sell: { price: 'price' }, stock: { field: 'left', cost: 'cost', moves: [] } })
  const good = (id: string, more: Partial<Row>): Row => ({ id, table: table.id, order: 1, by: 'ann', at, made: 1, values: { name: id, price: 200, cost: 100 }, ...more })
  os.box.put('row', good('lamp', { lots: { by: 'first', at: 0, on: DAY } }))
  os.box.put('batch', { id: 'lot', row: 'lamp', code: 'L1', came: DAY, cents: cost, by: 'ann', at })
  os.box.put('trip', { id: 'in', row: 'lamp', batch: 'lot', do: 'in', n: 10, on: DAY, by: 'ann', at })
  os.box.put('row', good('cup', { values: { name: 'cup', price: 200, cost: 100, left: { n: 10, on: DAY, at, by: 'ann' } } }))
  os.box.put('row', good('uncounted', {}))
  os.box.put('role', { id: 'senior', name: 'Senior', icon: 'Tag', order: 1, opens: ['orders'], parts: { orders: { sees: 'all', add: true, change: true } }, tables: { [table.id]: { sees: 'all', add: true, change: true } }, cuts: true } as never)
  os.box.patch('person', 'bob', { roles: ['senior'] })
  os.box.put('house', { ...house, till: { ...house.till, selling: { caps: { senior: 5000 }, band: 1000, sellZero: false } } })
  await os.box.settled()
  const currency = house.currency
  const draft = (id: string, by: string, n: number, price = 20_000, more: Partial<Order> = {}): Order => ({ id, number: 'O-' + id, who: 'Walk-in', currency, state: 'draft', steps: [], by, at: Date.now(), lines: [{ id: id + '-1', words: 'Lamp', stock: 'lamp', count: n, price, tax: '20' }], ...more })
  const sold = (one: Order): Order => ({ ...one, state: 'confirmed', steps: [{ id: newId(), to: 'confirmed', by: one.by, at: Date.now() }] })
  return { os, ann: await came(os, 'ann'), bob: await came(os, 'bob'), cy: await came(os, 'cy'), olga: await came(os, 'olga'), draft, sold, currency }
}
/** What a page does with what this browser was given, and what the server says to it. Cy is not given what things cost, and nobody can send back what they never had. */
async function act<T>(os: Os, who: string, browser: Browser, run: (box: Box) => T) { const { held } = await browser.say<{ held: Held }>('GET', '/api/all'), { on, step } = trial(new Box(NOWHERE, held), who), said = run(on), made = step(); return { said, ...(made.length ? await browser.put(...made) : { status: 0, why: undefined }) } }

describe('no more is sold than lies there free', () => {
  for (const stock of ['lamp', 'cup']) it(`refuses one more ${stock} than is on hand less what is kept for others, and never counts an order against itself`, async () => {
    const { os, bob, cy, draft, sold } = await shop(), of = (one: Order): Order => ({ ...one, lines: one.lines.map((line) => ({ ...line, stock })) })
    expect((await cy.put(edit('order', null, of(draft('first', 'cy', 4))))).status).toBe(200)
    expect(await act(os, 'cy', cy, (box) => bring(box, 'first', 'confirmed'))).toMatchObject({ said: undefined, status: 200 })
    // Planted: ten there, four kept for the first order, seven asked for. It is refused although all ten still lie on the shelf.
    expect(await bob.put(edit('order', null, sold(of(draft('seven', 'bob', 7)))))).toMatchObject({ status: 403, why: FEW })
    expect(os.box.one('order', 'seven')).toBeUndefined()
    // Two lines for the same thing count together, and so do two orders in one step.
    const split = sold(of(draft('split', 'bob', 6))); split.lines.push({ ...split.lines[0]!, id: 'more', count: 1 })
    expect(await bob.put(edit('order', null, split))).toMatchObject({ status: 403, why: FEW })
    expect(await bob.put(edit('order', null, sold(of(draft('two-a', 'bob', 3)))), edit('order', null, sold(of(draft('two-b', 'bob', 4)))))).toMatchObject({ status: 403, why: FEW })
    // The six that are free are sold, and the page says no by itself before anything is sent.
    expect((await bob.put(edit('order', null, of(draft('six', 'bob', 6))))).status).toBe(200)
    expect(await act(os, 'bob', bob, (box) => bring(box, 'six', 'confirmed'))).toMatchObject({ said: undefined, status: 200 })
    expect((await cy.put(edit('order', null, of(draft('last', 'cy', 1))))).status).toBe(200)
    expect(await act(os, 'cy', cy, (box) => bring(box, 'last', 'confirmed'))).toMatchObject({ said: 'few', status: 0 })
    // All ten are spoken for now. The first order still goes on: to a draft, back again, packed and handed over.
    for (const to of ['draft', 'confirmed', 'ready', 'over'] as const) expect(await act(os, 'cy', cy, (box) => bring(box, 'first', to))).toMatchObject({ said: undefined, status: 200 })
  })
  it('lets a quote offer more than lies there, and asks when it is accepted', async () => {
    const { os, ann, draft } = await shop(), quoted = (id: string, n: number) => draft(id, 'ann', n, 20_000, { quote: { step: 'new', at: Date.now() } })
    expect((await ann.put(edit('order', null, quoted('eleven', 11)))).status).toBe(200)
    expect(await act(os, 'ann', ann, (box) => quoteStep(box, 'eleven', 'sent'))).toMatchObject({ said: undefined, status: 200 })
    expect(await act(os, 'ann', ann, (box) => quoteStep(box, 'eleven', 'yes'))).toMatchObject({ said: 'few', status: 0 })
    // A page that does not ask first hears it from the server.
    const was = os.box.one('order', 'eleven')!
    expect(await ann.put(edit('order', was, { ...was, state: 'confirmed', quote: { ...was.quote!, step: 'yes', conversion: JSON.stringify([was.id, was.quote!.versions!.length]) }, steps: [{ id: newId(), to: 'confirmed', by: 'ann', at: Date.now() }] }))).toMatchObject({ status: 403, why: FEW })
    expect((await ann.put(edit('order', null, quoted('ten', 10)))).status).toBe(200)
    expect(await act(os, 'ann', ann, (box) => quoteStep(box, 'ten', 'yes'))).toMatchObject({ said: undefined, status: 200 })
  })
  it('counts only the difference when a sale that was handed over is changed', async () => {
    const { os, ann, draft } = await shop()
    os.box.patch('house', 'house', { sellingPolicy: { editSoldInvoice: true } }); await os.box.settled()
    expect((await ann.put(edit('order', null, draft('done', 'ann', 8)))).status).toBe(200)
    for (const to of ['confirmed', 'ready', 'over'] as const) expect((await act(os, 'ann', ann, (box) => bring(box, 'done', to))).status).toBe(200)
    const change = (n: number) => (box: Box) => { const was = box.one('order', 'done')!; return saveSale(box, was, { ...was, lines: was.lines.map((line) => ({ ...line, count: n })) }, 'Adjust count') }
    expect(await act(os, 'ann', ann, change(11))).toMatchObject({ said: 'few', status: 0 })
    expect(await act(os, 'ann', ann, change(10))).toMatchObject({ said: undefined, status: 200 })
  })
  it('leaves alone what nobody counts, what is sold ahead on purpose, and a counter until its owner says it may not', async () => {
    const { os, ann, cy, draft, sold } = await shop(), house = os.box.one('house', 'house')!, till = (sellZero?: boolean) => { const { selling: _, ...rest } = house.till!; os.box.patch('house', 'house', { till: { ...rest, ...(sellZero === undefined ? {} : { selling: { caps: {}, band: 1000, sellZero } }) } }); return os.box.settled() }
    const loose = sold(draft('loose', 'ann', 50)); loose.lines[0]!.stock = 'uncounted'
    expect((await ann.put(edit('order', null, loose))).status).toBe(200)
    // Kept by batch, and none ever came: that is a thing nobody keeps yet, not one that has run out.
    os.box.patch('row', 'uncounted', { lots: { by: 'first', at: 0, on: DAY } }); await os.box.settled()
    expect((await ann.put(edit('order', null, { ...loose, id: 'loose-2', number: 'O-loose-2' }))).status).toBe(200)
    os.box.put('drawer', { id: 'd', till: 'Till 1', currency: house.currency, by: 'ann', at: 1, float: 0, moves: [] })
    const over = (id: string, more: Partial<Order>) => ann.put(edit('order', null, sold(draft(id, 'ann', 11, 20_000, more))))
    await till(false); expect((await over('never', { drawer: 'd' })).status).toBe(403)
    // At a counter they hold it already: that stays as the till has it, on until an owner turns it off.
    await till(); expect((await over('unsaid', { drawer: 'd' })).status).toBe(200)
    await till(true); expect((await over('may', { drawer: 'd' })).status).toBe(200)
    // That is the counter's own rule: an order over the phone is still held to the shelf, unless it is sold ahead.
    expect((await over('phone', {})).status).toBe(403)
    expect((await over('ahead', { sellAhead: true })).status).toBe(200)
    // Only an owner says that: whoever sells does not lift the rule for themselves.
    expect((await cy.put(edit('order', null, sold(draft('own', 'cy', 11, 20_000, { sellAhead: true }))))).status).toBe(403)
  })
})

describe('nothing is sold under its lowest price unseen', () => {
  /** Ten percent over a cost of 100.00: 110.00 at least. */
  const floors = async (os: Os) => { os.box.patch('house', 'house', { marginFloors: { defaultPct: 10, byCategory: {} } }); await os.box.settled() }
  it('stops nobody at the margin where the house only wants to be warned, and keeps that when the floors are saved again', async () => {
    const { os, cy, draft, sold } = await shop(); await floors(os); os.box.patch('house', 'house', { marginFloors: { ...os.box.one('house', 'house')!.marginFloors!, warns: true } }); await os.box.settled()
    expect((await cy.put(edit('order', null, sold(draft('price', 'cy', 1, 10_999))))).status).toBe(200); expect((await cy.put(edit('order', null, sold(draft('loss', 'cy', 1, 1))))).status).not.toBe(200)
    const save = (more: object) => priceWaitCall(os.box as never, 'ann', { action: 'save_settings', defaultPct: 12, ...more }, async (changes) => { for (const one of changes) os.box.patch('house', 'house', one.now as never); return true })
    await save({}); expect(os.box.one('house', 'house')!.marginFloors).toMatchObject({ defaultPct: 12, warns: true }); await save({ warns: false }); expect(os.box.one('house', 'house')!.marginFloors!.warns).toBeUndefined(); expect((await save({ warns: 1 })).status).toBe(422)
  })
  it('refuses one unit under the margin, by price, by a discount on the line and by one on everything', async () => {
    const { os, bob, cy, draft, sold } = await shop(); await floors(os)
    expect((await cy.put(edit('order', null, sold(draft('even', 'cy', 1, 11_000))))).status).toBe(200)
    const no = { status: 403, why: 'Below the lowest price for this product. Ask the owner.' }
    expect(await cy.put(edit('order', null, sold(draft('price', 'cy', 1, 10_999))))).toMatchObject(no)
    const cut = sold(draft('line', 'cy', 1, 12_000, { discountReason: 'Asked nicely' })); cut.lines[0]!.off = { cents: 1_001 }
    expect(await cy.put(edit('order', null, cut))).toMatchObject(no)
    // Two lamps share one discount: together a cent under twice the least.
    expect(await cy.put(edit('order', null, sold(draft('all', 'cy', 2, 12_000, { discountReason: 'Asked nicely', off: { cents: 2_001 } }))))).toMatchObject(no)
    expect(os.box.all('order').map((one) => one.id)).toEqual(['even'])
    // Bob may give things away, so he may go under the margin if he says why, and never under the cost.
    expect(await bob.put(edit('order', null, sold(draft('mute', 'bob', 1, 10_999))))).toMatchObject({ status: 403, why: expect.stringContaining('Write the reason') })
    expect(await bob.put(edit('order', null, sold(draft('loss', 'bob', 1, 9_999, { discountReason: 'Scratched' }))))).toMatchObject({ status: 403, why: 'Below cost. Ask the owner.' })
    expect((await bob.put(edit('order', null, sold(draft('said', 'bob', 1, 10_999, { discountReason: 'Scratched' }))))).status).toBe(200)
    expect(os.box.one('order', 'said')!.marginLog).toMatchObject([{ by: 'bob', reason: 'Scratched', lines: [{ line: 'said-1', price: 10_999, floor: 11_000 }] }])
  })
  it('lets no owner by without a reason, and writes down who, why, the least and the price, also under cost', async () => {
    const { os, ann, draft, sold } = await shop(); await floors(os)
    for (const why of [undefined, '  ', 'ok']) expect(await ann.put(edit('order', null, sold(draft('quiet', 'ann', 1, 10_999, why === undefined ? {} : { discountReason: why }))))).toMatchObject({ status: 403, why: expect.stringContaining('Write the reason') })
    expect((await ann.put(edit('order', null, sold(draft('clear', 'ann', 2, 9_000, { discountReason: 'Last of the season' }))))).status).toBe(200)
    expect(os.box.one('order', 'clear')!.marginLog).toMatchObject([{ by: 'ann', reason: 'Last of the season', lines: [{ line: 'clear-1', price: 18_000, floor: 22_000 }] }])
    // The entry is the server's: nobody writes one, rubs one out or changes one.
    const was = os.box.one('order', 'clear')!
    await ann.put(edit('order', was, { ...was, note: 'Later', marginLog: [] }))
    expect(os.box.one('order', 'clear')).toMatchObject({ note: 'Later', marginLog: was.marginLog })
    await ann.put(edit('order', null, sold(draft('forged', 'ann', 1, 20_000, { marginLog: [{ by: 'olga', at: 1, reason: 'She said so', lines: [] }] }))))
    expect(os.box.one('order', 'forged')!.marginLog).toBeUndefined()
  })
  it('does not tell the least to somebody who may not see what things cost', async () => {
    const { os, ann, draft, sold } = await shop(); await floors(os)
    const role = os.box.one('role', 'senior')!; os.box.put('role', { ...role, tables: Object.fromEntries(Object.entries(role.tables!).map(([id, one]) => [id, { ...one, columns: { cost: 'hidden' } }])) } as never); await os.box.settled()
    await ann.put(edit('order', null, sold(draft('low', 'ann', 1, 10_500, { discountReason: 'Last of the season' }))))
    const read = async (who: string) => { const got = JSON.parse(await (await (await came(os, who)).ask('GET', '/api/all')).text()) as { held?: { order?: Order[] }; order?: Order[] }; return (got.held ?? got).order?.find((one) => one.id === 'low') }
    expect((await read('ann'))?.marginLog?.[0]?.lines).toMatchObject([{ price: 10_500, floor: 11_000 }])
    const seen = await read('bob')
    expect(seen?.marginLog?.[0]).toMatchObject({ by: 'ann', reason: 'Last of the season', lines: [{ price: 10_500 }] })
    expect(JSON.stringify(seen)).not.toContain('floor')
  })
  it('sells nothing with a margin whose cost nobody recorded, and goes on selling it at its price where no margin was asked for', async () => {
    const { os, ann, cy, draft, sold } = await shop()
    os.box.patch('row', 'cup', { values: { ...os.box.one('row', 'cup')!.values, cost: undefined } }); await os.box.settled()
    const cup = (id: string, by: string) => { const one = sold(draft(id, by, 1, 20_000, { discountReason: 'No matter' })); one.lines[0]!.stock = 'cup'; return edit('order', null, one) }
    expect((await cy.put(cup('free', 'cy'))).status).toBe(200)
    await floors(os)
    expect((await cy.put(cup('cy', 'cy')))).toMatchObject({ status: 403, why: expect.stringContaining('no cost') })
    expect((await ann.put(cup('ann', 'ann')))).toMatchObject({ status: 403, why: expect.stringContaining('no cost') })
  })
  it('holds a sale to the lowest price an owner set by hand: a fixed one only an owner may go under, with a reason', async () => {
    const { os, ann, bob, draft, sold } = await shop()
    os.box.patch('row', 'lamp', { priceRule: { floor: 15_000 } }); await os.box.settled()
    expect((await bob.put(edit('order', null, sold(draft('even', 'bob', 1, 15_000))))).status).toBe(200)
    expect(await bob.put(edit('order', null, sold(draft('hard', 'bob', 1, 14_999, { discountReason: 'Scratched' }))))).toMatchObject({ status: 403, why: expect.stringContaining('lowest price') })
    expect((await ann.put(edit('order', null, sold(draft('quiet', 'ann', 1, 14_999))))).status).toBe(403)
    expect((await ann.put(edit('order', null, sold(draft('own', 'ann', 1, 14_999, { discountReason: 'Scratched' }))))).status).toBe(200)
    os.box.patch('row', 'lamp', { priceRule: { floor: 15_000, soft: true } }); await os.box.settled()
    expect((await bob.put(edit('order', null, sold(draft('soft', 'bob', 1, 14_999, { discountReason: 'Scratched' }))))).status).toBe(200)
  })
  it('holds the list price to the margin too: one under it only by an owner who says why', async () => {
    const { os, ann, bob } = await shop(); await floors(os)
    const price = (by: Browser, value: number, reason?: string) => { const was = os.box.one('row', 'cup')!; return by.put(edit('row', was, { ...was, values: { ...was.values, price: value }, priceSign: { id: newId(), field: 'price', large: true, ...(reason ? { reason } : {}) } })) }
    expect((await price(bob, 109.99, 'Scratched')).status).toBe(400)
    expect((await price(ann, 109.99)).status).toBe(400)
    expect((await price(ann, 109.99, 'Scratched')).status).toBe(200)
    // Under what it cost (100.00) holds the same way: nobody but an owner, and not without a reason.
    expect((await price(bob, 99.99, 'Scratched')).status).toBe(400)
    expect((await price(ann, 99.99)).status).toBe(400)
    expect(os.box.one('row', 'cup')!.values.price).toBe(109.99)
    expect((await price(ann, 99.99, 'Scratched')).status).toBe(200)
    expect(os.box.one('row', 'cup')).toMatchObject({ values: { price: 99.99 }, priceSign: { reason: 'Scratched' } })
  })
  it('sends a quote under the lowest price to somebody else, who says why, and the sale says who let it', async () => {
    const { os, ann, cy, draft } = await shop(); await floors(os)
    expect((await cy.put(edit('order', null, draft('q', 'cy', 1, 10_999, { quote: { step: 'new', at: Date.now() } })))).status).toBe(200)
    expect((await act(os, 'cy', cy, (box) => quoteStep(box, 'q', 'sent'))).status).toBe(200)
    expect(await act(os, 'cy', cy, (box) => quoteStep(box, 'q', 'yes'))).toMatchObject({ said: 'review', status: 0 })
    expect(await act(os, 'ann', ann, (box) => decideQuote(box, 'q', true))).toMatchObject({ said: 'why', status: 0 })
    const was = os.box.one('order', 'q')!
    expect(await ann.put(edit('order', was, { ...was, quote: { ...was.quote!, reviews: [{ n: 1, by: 'ann', at: Date.now(), approved: true, customer: 'Walk-in' }] } }))).toMatchObject({ status: 403, why: stopSays('why', 'en') })
    expect(await act(os, 'ann', ann, (box) => decideQuote(box, 'q', true, 'Opens a new street'))).toMatchObject({ said: undefined, status: 200 })
    expect(await act(os, 'cy', cy, (box) => quoteStep(box, 'q', 'yes'))).toMatchObject({ said: undefined, status: 200 })
    expect(os.box.one('order', 'q')).toMatchObject({ state: 'confirmed', marginLog: [{ by: 'ann', reason: 'Opens a new street', lines: [{ price: 10_999, floor: 11_000 }] }] })
  })
})

describe('what goes back needs a second person', () => {
  /** Cy wrote the sale and Olga took its money. An owner's sentence holds every refund for two. */
  async function paid() {
    const all = await shop(), { os, draft, currency } = all
    os.box.put('order', { ...draft('sale', 'cy', 2), state: 'over', steps: [{ id: 's', to: 'over', by: 'cy', at: 2 }] })
    os.box.put('payment', { id: 'in', order: 'sale', dir: 'in', way: 'cash', for: 'rest', amount: 48_000, currency, by: 'olga', at: 2 } satisfies Payment)
    os.box.put('gate', { id: 'two', on: 'refund', who: 'owner', two: true, by: 'ann', at: 1 } as Gate)
    await os.box.settled(); return all
  }
  const held = (os: Os) => os.box.all('deed').filter((one) => one.state === 'asks')
  /** The same yes the queue gives: what was asked, and the deed that says it is done. */
  const yes = (os: Os, by: Browser, who: string, deed: Deed) => { const last = (deed.needs ?? 1) - (deed.yes?.length ?? 0) <= 1
    return by.put(...(last ? [...deed.changes.map((one) => edit(one.of, os.box.one(one.of, one.item) ?? null, one.now)), edit('deed', deed, { ...deed, state: 'done', said: { by: who, at: Date.now() } })] : [edit('deed', deed, { ...deed, yes: [...(deed.yes ?? []), { by: who, at: Date.now() }] })])) }
  it('keeps a held refund waiting when an owner who took the money says yes, and makes it when an owner who had no part in it does', async () => {
    const { os, ann, olga } = await paid()
    // The only other owner took the money, so nobody could ever say yes: she hears that at once.
    expect(await act(os, 'ann', ann, (box) => turnBack(box, 'in', 'Wrong amount'))).toMatchObject({ status: 403, why: expect.stringContaining('nobody else yet') }); expect(held(os)).toEqual([])
    os.box.patch('person', 'bob', { access: 'owner', roles: [] }); await os.box.settled()
    // Ann is an owner and asks. It waits for somebody else instead of being made.
    expect((await act(os, 'ann', ann, (box) => turnBack(box, 'in', 'Wrong amount'))).status).toBe(202)
    const [deed] = held(os); expect(deed).toMatchObject({ by: 'ann', gates: ['two', 'reversal'], needs: 1 })
    expect((await yes(os, ann, 'ann', deed!)).status).toBe(403)
    expect((await yes(os, olga, 'olga', deed!)).status).toBe(403)
    expect(os.box.all('payment').map((one) => one.id)).toEqual(['in'])
    // One that was asked for before this rule held it by itself is still turned back by the order rules.
    os.box.put('deed', { ...deed!, id: 'older', gates: ['two'] }); await os.box.settled()
    expect(await yes(os, olga, 'olga', os.box.one('deed', 'older')!)).toMatchObject({ status: 403, why: SECOND }); os.box.drop('deed', 'older'); await os.box.settled()
    expect((await yes(os, await came(os, 'bob'), 'bob', deed!)).status).toBe(200)
    expect(os.box.all('payment')).toHaveLength(2)
  })
  it('asks the same of goods that come back and of a paid order that is called off', async () => {
    const { os, olga, currency, draft } = await paid()
    os.box.put('order', { ...draft('void', 'olga', 1), state: 'confirmed', steps: [{ id: 'v', to: 'confirmed', by: 'olga', at: 2 }] })
    os.box.put('payment', { id: 'dep', order: 'void', dir: 'in', way: 'cash', for: 'deposit', amount: 100, currency, by: 'cy', at: 2 } as Payment); await os.box.settled()
    const { two: _, ...one } = os.box.one('gate', 'two')!; os.box.put('gate', one as Gate); os.box.put('gate', { id: 'off', on: 'off', who: 'owner', by: 'ann', at: 1 } as Gate); await os.box.settled()
    const bob = await came(os, 'bob'), ann = await came(os, 'ann')
    for (const run of [(box: Box) => { const stop = comeBack(box, 'sale', [{ line: 'sale-1', count: 1 }], { why: 'Broken' }); return stop ?? pay(box, { order: 'sale', way: 'cash', amount: 24_000, back: true, why: 'Broken' }) }, (box: Box) => bring(box, 'void', 'cancelled', 'Changed their mind')]) {
      expect((await act(os, 'bob', bob, run)).status).toBe(202)
      const [deed] = held(os)
      expect(deed!.gates).toContain('reversal'); expect((await yes(os, olga, 'olga', deed!)).status).toBe(403)
      expect((await yes(os, ann, 'ann', deed!)).status).toBe(200)
    }
    expect(os.box.one('order', 'sale')!.back).toHaveLength(1); expect(os.box.one('order', 'void')!.state).toBe('cancelled')
  })
})
