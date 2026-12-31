// Somebody who may not know our suppliers holds every job there is, and reads everything the server answers. Synthetic shop: one supplier with a name, a code,
// a number and prices that stand nowhere else, so whatever comes through is found by looking for them.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Change, Held, Kind, Kinds, Row } from '../workspace/src/base/model.ts'
import { findsIn } from '../workspace/src/finds.tsx'
import { draftOf, READY } from '../workspace/src/roles/ready.ts'
import { invalidAccess } from '../workspace/src/roles/exceptions.ts'
import { seesOf } from '../workspace/src/roles/sees.ts'
import { seesCosts } from '../workspace/src/profit/earned.ts'
import { seesBooks } from '../workspace/src/roles/pages.ts'
import { knowsNoSuppliers } from '../workspace/src/roles/rights.ts'
import { gatheredRequests } from '../workspace/src/server-kinds.ts'
import { came, edit, open, shutAll, type Browser, type Os } from './workspace-ways-kit.ts'

const NAME = 'Zorblat', CODE = 'ZB9000X', COST = 731731, IBAN = '55511122233', OWED = 8181818, MAKER = 'maker-qq'
const SAYS: Record<string, RegExp> = { name: /zorblat/i, code: /ZB9000X/, cost: /731[ ,.]?731/, iban: /55511122233/, owed: /81[ ,.]?818[ ,.]?18|8181818/, id: /maker-qq/ }
const said = (text: string) => Object.entries(SAYS).flatMap(([what, is]) => (is.test(text) ? [what] : []))
const MARK = { rights: ['suppliers', 'tables.t_makers.sees'], deny: ['t_goods.cost', 't_goods.from'] }
let os: Os
type All = { held: { [K in Kind]?: Kinds[K][] } }
const held = async (by: Browser) => ((await (await by.ask('GET', '/api/all')).json()) as All).held

beforeAll(async () => {
  os = await open(); const { box } = os, currency = box.one('house', 'house')!.currency, put = (of: string, one: object) => box.put(of as 'row', { by: 'ann', at: 1, ...one } as unknown as Row)
  const money = (id: string) => ({ id, name: id, type: 'money', currency })
  put('table', { id: 't_makers', name: 'Suppliers', one: 'Supplier', icon: 'Box', order: 1, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'phone', name: 'Phone', type: 'phone' }] })
  put('table', { id: 't_people', name: 'Customers', one: 'Customer', icon: 'User', order: 3, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }] })
  put('table', { id: 't_goods', name: 'Goods', one: 'Thing', icon: 'Box', order: 2, views: [], stock: { field: 'here', from: 'from', cost: 'cost', moves: [] }, sell: { price: 'price' },
    fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'here', name: 'Here', type: 'number' }, money('price'), money('cost'), { id: 'from', name: 'From', type: 'link', table: 't_makers' }] })
  const row = (id: string, table: string, values: object, more: object = {}) => put('row', { id, table, order: 1, made: 1, values, ...more })
  row(MAKER, 't_makers', { name: NAME, phone: '0900 000 111' }); row('ada', 't_people', { name: 'Ada' })
  row('lamp', 't_goods', { name: 'Lamp', here: 3, price: 990000, cost: COST, from: MAKER }, { priceWait: { at: 1, by: 'ann', supplierRetail: 990001, currency, cost: COST, seller: MAKER, code: CODE }, priceWaitDismissed: [{ seller: MAKER, code: CODE, cents: 1, by: 'ann', at: 1 }] })
  put('payee', { id: MAKER, of: 'row', accounts: [{ id: 'p1', holder: NAME, number: IBAN, by: 'ann', at: 1 }] })
  const line = { id: 'l1', stock: 'lamp', words: 'Lamp', count: 3, price: COST, supplierCode: CODE }
  put('buy', { id: 'buy-1', number: 'PO-1', from: MAKER, who: NAME, sells: NAME, state: 'in', day: '2026-12-01', due: '2026-12-30', currency, lines: [line], steps: [{ to: 'in', by: 'ann', at: 1 }] })
  put('buy', { id: 'buy-old', number: 'PO-0', from: MAKER, who: NAME, state: 'in', day: '2026-11-01', due: '2026-11-30', currency, lines: [], extra: OWED, steps: [{ to: 'in', by: 'ann', at: 1 }] })
  put('batch', { id: 'b1', row: 'lamp', code: 'B1', came: '2026-12-01', from: MAKER, cents: COST })
  put('trip', { id: 'b1-in', row: 'lamp', batch: 'b1', do: 'in', n: 3, on: '2026-12-01', cents: COST, who: NAME })
  put('trip', { id: 't2', row: 'lamp', batch: 'b1', do: 'out', n: 1, on: '2026-12-02', ahead: { currency, supplier: NAME, order: 'o1', awaiting: true, revenue: 1 } })
  put('slip', { id: 's1', number: 'S-1', do: 'out', state: 'done', why: 'back', who: NAME, store: 'main', lines: [{ id: 'x', row: 'lamp', n: 1 }], steps: [] })
  put('bill', { id: 'out-1', way: 'out', number: 'B-1', who: NAME, row: MAKER, currency, sent: '2026-12-01', due: '2026-12-30', state: 'sent', tax: '0', lines: [{ id: 'x', words: `Lamp ${CODE}`, count: 1, price: COST, buy: 'buy-1' }] })
  put('supply', { id: 'list', name: `${NAME} list`, seller: MAKER, way: 'file', currency, days: 30, lines: [{ code: CODE, name: 'Lamp', price: COST }], runs: [] })
  put('pair', { id: 'pair', seller: MAKER, code: CODE, steps: [{ id: 'q', to: 'held', row: 'lamp', by: 'ann', at: 1 }] })
  put('night', { id: `night ${MAKER}`, seller: MAKER, by: 'server', items: [{ code: CODE, what: 'match', row: 'lamp', at: 1 }] })
  put('invoice', { id: 'inv', name: `${NAME}.xml`, from: MAKER, number: 'I-1', total: OWED })
  put('supplierCredit', { id: 'cr', number: 'C-1', kind: 'rebate', from: MAKER, who: NAME, currency, day: '2026-12-02', cents: OWED, settlements: [] })
  put('supplierBank', { id: MAKER, revision: '1', days: 3, accounts: [{ id: 'a', bank: NAME, last: '2233', active: true, createdBy: 'ann', createdAt: 1 }] })
  put('shipment', { id: 'ship', number: 'SH-1', name: `${NAME} container`, state: 'open', day: '2026-12-02', currency, buys: ['buy-1'], costs: [], adjustments: [], steps: [] })
  put('offset', { id: 'off', number: 'O-1', row: MAKER, seller: MAKER, who: NAME, cents: 5, currency, was: { theirs: 5, ours: OWED }, why: 'agreed', state: 'asks', steps: [{ to: 'asks', by: 'ann', at: 1 }] })
  put('triOffset', { id: 'tri', number: 'T-1', customerRow: 'ada', customerName: 'Ada', supplierRow: MAKER, supplierName: NAME, cents: 5, currency, was: { customerOwes: 5, supplierOwed: OWED }, why: 'agreed', state: 'asks', steps: [{ to: 'asks', by: 'ann', at: 1 }] })
  put('buyer', { id: 'ada', code: 'ADA', seller: MAKER })
  put('productProposal', { id: 'pp', name: 'Lamp two', supplierRow: MAKER, supplierName: NAME, supplierCode: CODE, sellPrice: 990000, currency, state: 'pending' })
  put('account', { id: 'acc', name: 'Main', currency })
  put('statement', { id: 'st', account: 'acc', name: 'dec.csv', format: 'csv', from: '2026-12-01', until: '2026-12-31', many: 1, twice: 0 })
  put('entry', { id: 'e1', account: 'acc', statement: 'st', n: 1, on: '2026-12-05', cents: -COST, words: `PAY ${NAME}`, who: NAME })
  put('habit', { id: 'h1', name: NAME, says: NAME, way: 'out' })
  put('closing', { id: '2026-11', state: 'closed', print: 'x', sums: { goods: COST, suppliers: OWED }, steps: [] })
  put('order', { id: 'o1', number: 'O-1', who: 'Ada', row: 'ada', currency, state: 'confirmed', whose: 'bob', steps: [{ id: 'so1', to: 'confirmed', by: 'bob', at: 2 }], lines: [{ id: 'lo1', stock: 'lamp', words: 'Lamp', count: 1, price: 990000, tax: '0' }] })
  put('deed', { id: 'd1', told: `Paid ${NAME}`, changes: [{ id: 'c1', of: 'buy', item: 'buy-1', was: null, now: box.one('buy', 'buy-1'), by: 'ann', at: 1 }] })
  for (const [id, on] of [['buy', { of: 'buy', id: 'buy-1' }], ['out', { of: 'bill', id: 'out-1' }], ['maker', { of: 'row', id: MAKER }]] as const) for (const to of ['bob', 'cy']) put('notice', { id: `n-${id}-${to}`, to, words: `${NAME} came`, on })
  // Two people with every job there is, and a helper of the one who carries the mark.
  for (const one of READY) put('role', { ...draftOf(box, one, false), id: `r-${one}`, name: one, order: 9 })
  const roles = READY.map((one) => `r-${one}`)
  box.patch('person', 'cy', { roles }); box.patch('person', 'bob', { roles, exception: MARK } as never); box.patch('person', 'scout', { roles, boss: 'bob' } as never)
  await box.settled()
}, 60_000)
afterAll(shutAll)

/** Every answer that says anything about the supplier: where, and what. */
async function leaks(who: string) {
  const by = await came(os, who), out: string[] = []
  for (const [kind, all] of Object.entries(await held(by))) for (const one of all ?? []) { const what = said(JSON.stringify(one)); if (what.length) out.push(`${kind}/${(one as { id: string }).id}: ${what.join(' ')}`) }
  const ways = ['/api/newest?first=1', '/api/newest', '/api/digest', '/api/changes?since=0', ...gatheredRequests().filter((one) => one.method === 'GET').flatMap((one) => ['', '?currency=VND', '?row=lamp', `?row=${MAKER}`, '?id=buy-1', '?order=o1', '?from=2026-01-01&until=2027-01-01'].map((query) => `/api${one.path}${query}`))]
  for (const way of ways) { const answer = await by.ask('GET', way), what = said((await answer.text()).replaceAll(way, '')); if (answer.ok && what.length) out.push(`${way}: ${what.join(' ')}`) }
  return out
}

describe('somebody who may not know our suppliers', () => {
  it('is told so by their own app, which adds up no profit out of prices that are not there, and nobody else is told', async () => {
    const seen = async (who: string) => new Box(memorySource(), await held(await came(os, who)) as Held), box = await seen('bob'), me = box.one('person', 'bob')!
    expect([seesCosts(box, 'bob'), seesBooks(box, me), knowsNoSuppliers(box, me)]).toEqual([false, false, true]); expect(me.exception).toEqual(MARK)
    const other = await seen('cy'); expect(other.one('person', 'bob')!.exception).toBeUndefined(); expect(seesCosts(other, 'cy')).toBe(true)
    // What they write about themselves takes nothing of it away.
const by = await came(os, 'bob'), sent = await by.put({ ...edit('person', me, me), was: { photo: me.photo }, now: { photo: '/face.png' } } as never); expect(sent.status).toBe(200)
    expect(os.box.one('person', 'bob')).toMatchObject({ photo: '/face.png', exception: MARK })
  })
  it('is told nothing of them, whatever else their jobs show', async () => { expect(await leaks('bob')).toEqual([]) })
  it('is somebody the very same jobs would have told all of it', async () => {
    const all = await leaks('cy'), kinds = new Set(all.map((one) => one.split('/')[0]))
    for (const kind of ['row', 'buy', 'batch', 'bill', 'supply', 'pair', 'night', 'payee', 'entry', 'offset', 'triOffset', 'supplierCredit', 'shipment', 'closing', 'notice']) expect([kind, kinds.has(kind)]).toEqual([kind, true])
  })
  it('still sees the goods, what they sell for, the customers and the sales', async () => {
    const seen = await held(await came(os, 'bob'))
    expect(seen.row!.filter((one) => one.table !== 't_makers').map((one) => [one.id, one.values]).sort()).toEqual([['ada', { name: 'Ada' }], ['lamp', { name: 'Lamp', here: expect.anything(), price: 990000 }]])
    expect(seen.order?.map((one) => one.id)).toEqual(['o1']); expect(seen.buyer?.map((one) => one.code)).toEqual(['ADA'])
  })
  it('tells their own helper nothing either', async () => {
    const { asSeen, sees } = await import('../workspace/src/server/sight.ts'), { KINDS } = await import('../workspace/src/base/model.ts'), out: string[] = []
    for (const kind of KINDS) for (const one of os.box.all(kind)) if (sees(os.box as never, 'scout', kind, one as never)) { const what = said(JSON.stringify(asSeen(os.box as never, 'scout', kind, one as never))); if (what.length) out.push(`${kind}/${one.id}: ${what.join(' ')}`) }
    expect(out).toEqual([])
  })
  it('finds a purchase by its number, and no search breaks on what they are not told', async () => {
    const box = new Box(memorySource(), await held(await came(os, 'bob')) as Held), finds = Object.entries(findsIn('en'))
    for (const [of, find] of finds) for (const word of ['1', 'po', 'lamp', 'o']) expect(() => find!(box, [word]), `${of} ${word}`).not.toThrow()
    expect(findsIn('en').buying!(box, ['po-1']).map((one) => one.title)).toEqual(['PO-1']); expect(findsIn('en').buying!(box, ['undefined'])).toEqual([])
  })
  it('is told that the bank and the books are closed to them, not that there is nothing', () => {
    const sees = (who: string) => (['entry', 'statement', 'supply'] as const).map((of) => seesOf(os.box, os.box.one('person', who), [of]))
    expect([sees('bob'), sees('cy')]).toEqual([['none', 'none', 'none'], ['all', 'all', 'all']])
  })
  it('loses nothing they were not shown when they change what they were', async () => {
    const by = await came(os, 'bob'), seen = await held(by), lamp = seen.row!.find((one) => one.id === 'lamp')!, change: Change = edit('row', lamp, { ...lamp, values: { ...lamp.values, name: 'Lamp, tall' } })
    expect((await by.put(change)).status).toBe(200)
    const now = os.box.one('row', 'lamp')!; expect([now.values.name, now.values.cost, now.values.from, now.priceWait?.seller, now.priceWaitDismissed?.length]).toEqual(['Lamp, tall', COST, MAKER, MAKER, 1])
  })
})

it('a mark is a word on a person that names nothing it does not know', () => {
  const fields = new Map([['t_goods', new Set(['cost', 'from'])], ['t_makers', new Set(['name'])]])
  expect(invalidAccess(MARK, fields, new Set())).toBeUndefined()
  for (const right of ['suppliers.sees', 'tables.nowhere.sees', 'bills.sees']) expect(invalidAccess({ rights: [right] }, fields, new Set())).toBeTruthy()
})
