// The assistant parts a wrong match: it lists what looks wrong with the reason, asks, and one press puts it back. It never hears a price. Synthetic.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Pair, Person, Row, Supply, SupplyLine, Table } from '../workspace/src/base/model.ts'
import { agree, takeBack } from '../workspace/src/hands/answer.ts'
import { act } from '../workspace/src/hands/deeds.ts'
import { deedSays } from '../workspace/src/hands/told.ts'
import { draftOf } from '../workspace/src/roles/ready.ts'
import { pairId, standsAt, take } from '../workspace/src/supply/pairs.ts'
import { came, edit, open as openServer, shutAll } from './workspace-ways-kit.ts'

const HOUR = 3_600_000, DAY = 24 * HOUR, NOW = Date.now(), base = { by: 'me', at: 0, views: [], icon: 'Table2' }
const GOODS = { ...base, id: 'goods', name: 'Goods', one: 'Thing', order: 1, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'here', name: 'In stock', type: 'number' }, { id: 'price', name: 'Price', type: 'money', currency: 'EUR' }, { id: 'cost', name: 'Cost', type: 'money', currency: 'EUR' }, { id: 'code', name: 'Code', type: 'text' }, { id: 'brand', name: 'Brand', type: 'text' }, { id: 'model', name: 'Model', type: 'text' }, { id: 'from', name: 'From', type: 'link', to: 'sellers' }], stock: { field: 'here', from: 'from', cost: 'cost', moves: [] }, sell: { price: 'price', code: 'code', brand: 'brand' } } as unknown as Table
const SELLERS = { ...base, id: 'sellers', name: 'Suppliers', one: 'Supplier', order: 2, fields: [{ id: 'name', name: 'Name', type: 'text' }] } as unknown as Table
const row = (id: string, table: string, values: Row['values']): Row => ({ id, table, order: 1, values: { name: id, ...values }, by: 'me', at: 1, made: 1 })
const ROWS = [row('pan', 'goods', { name: 'Kelda pan P-24', code: 'PAN-24', brand: 'Kelda', model: 'P-24', cost: 9.13 }), row('jug', 'goods', { name: 'Orrin jug J-15', code: 'JUG-15', brand: 'Orrin', model: 'J-15', cost: 8 }), row('cup', 'goods', { name: 'Orrin cup C-3', code: 'CUP-3', brand: 'Orrin', model: 'C-3', cost: 2 }), row('Quay', 'sellers', { name: 'Quayside Trading' }), row('Mill', 'sellers', { name: 'Mill Lane Goods' })]
const LINES: SupplyLine[] = [{ code: 'Q1', name: 'Kelda pan P-24', brand: 'Kelda', model: 'P-24', left: 4, price: 917 }, { code: 'Q3', name: 'Kelda pan P-28', brand: 'Kelda', model: 'P-28', left: 4, price: 731 }, { code: 'Q4', name: 'Orrin jug J-19', brand: 'Orrin', model: 'J-19', left: 2, price: 643 }]
const list = (seller = 'Quay', lines = LINES): Supply => ({ id: `list-${seller}`, name: 'List', seller, way: 'file', currency: 'EUR', lines, read: NOW, reads: [], changes: [], by: 'me', at: 1 })
const held = (code: string, to: string, seller = 'Quay', by = 'me'): Pair => ({ id: pairId(seller, code), seller, code, by, at: 1, steps: [{ id: `s-${seller}-${code}`, to: 'held', row: to, how: 'model', by, at: NOW - 100 * HOUR }] })
const SCOUT: Person = { id: 'scout', name: 'Scout', access: 'member', agent: true } as Person
const PAIRS = [held('Q1', 'pan'), held('Q3', 'pan', 'Mill'), held('Q4', 'jug')]
const open = (pair = PAIRS, more: Partial<Person> = {}) => { const start = bare({ name: 'Shop', currency: 'EUR' }); return new Box(memorySource(), { ...start, person: [...start.person!, { ...SCOUT, ...more }], table: [GOODS, SELLERS], row: ROWS, supply: [list(), list('Mill')], pair, deed: [] }) }
const ask = (box: Box, input: object = {}) => act(box, 'scout', 'matches', input), on = (box: Box, code: string, seller = 'Quay') => standsAt(box.one('pair', pairId(seller, code))).held?.row
const JUG = { code: 'q4', product: 'JUG-15', why: 'Theirs is the J-19, ours the J-15', what: ['model'] }

beforeEach(() => setLocale('en'))
afterEach(shutAll)

describe('what looks wrong, for an agent', () => {
  it('is listed with the code, the product and why, and without a price', () => {
    const { text, wrong } = ask(open()); expect(wrong, text).toBeFalsy(); expect(text).toContain('2 matches look wrong'); expect(text).toMatch(/Q4 of Quayside Trading .*“Orrin jug J-19”, is on Orrin jug J-15, JUG-15 \(row\/jug\): .*J19 there, J15/)
    for (const sum of ['9.17', '917', '731', '7.31', '643', '6.43', '9.13', '913']) expect(text).not.toContain(sum)
    expect(ask(open(), { seller: 'Mill Lane Goods' }).text).toContain('One match looks wrong'); expect(ask(open([held('Q1', 'pan')])).text).toBe('No match looks wrong.')
  })
  it('pages wrong matches by supplier without leaking prices', () => {
    const box = open()
    const p1 = ask(box, { page: 1, page_size: 1 }), p2 = ask(box, { page: 2, page_size: 1 })
    expect(p1.wrong, p1.text).toBeFalsy(); expect(p2.wrong, p2.text).toBeFalsy()
    expect(p1.text).toContain('2 matches look wrong (page 1 of 2, 1 shown; pass page 2)')
    expect(p1.text).toContain('Q3 of Mill Lane Goods'); expect(p1.text).not.toContain('Q4 of Quayside Trading')
    expect(p2.text).toContain('2 matches look wrong (page 2 of 2, 1 shown)')
    expect(p2.text).toContain('Q4 of Quayside Trading'); expect(p2.text).not.toContain('Q3 of Mill Lane Goods')
    const past = ask(box, { page: 5, page_size: 1 })
    expect(past.text).toContain('page 5 of 2, 0 shown')
    for (const sum of ['917', '731', '643', '9.17', '7.31', '6.43']) expect(p1.text + p2.text).not.toContain(sum)
  })
  it('is nothing to whoever may not know who supplies what', () => {
const box = open(); box.put('role', { ...draftOf(box, 'warehouse', false), id: 'r', order: 1, by: 'me', at: 1, tables: { goods: { sees: 'all' as const, change: true }, sellers: { sees: 'all' as const } } }); box.patch('person', 'scout', { roles: ['r'], exception: { rights: ['suppliers', 'tables.sellers.sees'], deny: ['goods.cost', 'goods.from'] } } as never)
    for (const input of [{}, { part: [JUG] }]) { const { text, wrong } = ask(box, input); expect(wrong).toBe(true); expect(text).not.toContain('Quayside') } expect(on(box, 'Q4')).toBe('jug')
  })
})

describe('parting', () => {
  it('waits for a yes even where an agent may change rows by itself; a yes does it, and one press puts it back', () => {
    const box = open(PAIRS, { may: { rows: 'alone' } } as never), told = ask(box, { part: [JUG], why: 'Another size' }); expect(told.wrong, told.text).toBeFalsy(); expect(told.text).toContain('waits for somebody to say yes'); expect(told.text).toContain('No supplier has these any more: Orrin jug J-15, JUG-15'); expect(on(box, 'Q4')).toBe('jug')
    const deed = box.one('deed', told.deed)!; expect(deed.state).toBe('asks'); expect(deedSays(box, deed, 'vi')).toBe('Gỡ khớp Q4 · Orrin jug J-15'); expect(agree(box, deed)).toBe('done')
    const pair = box.one('pair', pairId('Quay', 'Q4'))!; expect(on(box, 'Q4')).toBeUndefined(); expect(pair.steps.at(-1)).toMatchObject({ to: 'refused', row: 'jug', by: 'scout', why: ['model'], note: JUG.why }); expect(pair.steps[0]!.to).toBe('held')
    expect(takeBack(box, box.one('deed', deed.id)!)).toBe('back'); expect(on(box, 'Q4')).toBe('jug')
  })
  it('leaves what is proven, on something else or unknown, names it, and does the rest', () => {
    const box = open(), { text, deed } = ask(box, { part: [JUG, { code: 'Q1', product: 'row/pan', why: 'Looks different' }, { code: 'Q3', product: 'row/cup', seller: 'Mill Lane Goods', why: 'Looks different' }, { code: 'NO-1', product: 'row/pan', why: 'Looks different' }, { code: 'Q4', product: 'Zzz', why: 'Looks different' }] })
    expect(box.one('deed', deed)!.changes).toHaveLength(1); expect(text).toMatch(/Q1 is proven/); expect(text).toMatch(/Q3 is on something else now \(Kelda pan P-24, PAN-24, row\/pan\)/); expect(text).toContain('NO-1 is not matched'); expect(text).toContain('Zzz')
    const none = ask(box, { part: [{ code: 'Q1', product: 'row/pan', why: 'Looks different' }] }); expect(none.wrong).toBe(true); expect(ask(box, { part: [{ ...JUG, why: 'no' }] }).wrong).toBe(true); expect(ask(box, { part: [{ ...JUG, what: ['smell'] }] }).wrong).toBe(true)
  })
  it('names the product whose best offer goes with it, by name only', () => { const { text } = ask(open(), { part: [{ code: 'Q3', product: 'PAN-24', why: 'P-28, not P-24' }] }); expect(text).toContain('Look at our price of: Kelda pan P-24, PAN-24.'); expect(text).not.toMatch(/7[.,]?31|9[.,]?17/) })
})

describe('on the server', () => {
  async function setup(at = Date.now()) {
    const os = await openServer(), { box } = os, was = (one: Pair): Pair => ({ ...one, steps: one.steps.map((step) => ({ ...step, at: at - DAY })) })
    for (const one of [GOODS, SELLERS]) box.put('table', { ...one, by: 'ann' }); for (const one of ROWS) box.put('row', one); box.put('supply', { ...list(), by: 'ann' }); for (const one of [held('Q1', 'pan', 'Quay', 'ann'), held('Q4', 'jug', 'Quay', 'ann')]) box.put('pair', was(one)); await box.settled()
    const told = act(box, 'scout', 'matches', { part: [JUG] }); await box.settled(); return { os, box, deed: box.one('deed', told.deed)!, ann: await came(os, 'ann'), bob: await came(os, 'bob') }
  }
  const yes = (deed: NonNullable<ReturnType<Box['one']>>, by: string) => edit('deed', deed as never, { ...(deed as object), state: 'done', said: { by, at: Date.now() } } as never)
  it('only a yes parts it, and it can be put back days later, but not over a code that has the product since', async () => {
    const { box, deed, ann, bob } = await setup(), change = deed.changes[0]!; expect(deed.state).toBe('asks')
    expect((await ann.put(change)).status).not.toBe(200); expect((await bob.put(yes(deed, 'bob'), change)).status).not.toBe(200); expect(on(box, 'Q4')).toBe('jug')
    expect((await ann.put(yes(deed, 'ann'), change)).status).toBe(200); expect(on(box, 'Q4')).toBeUndefined()
    // Three days later.
    const parted = box.one('pair', change.item)!, old = { ...parted, steps: parted.steps.map((step) => ({ ...step, at: step.at - 3 * DAY })) }, done = { ...box.one('deed', deed.id)!, changes: [{ ...change, was: { ...parted, steps: old.steps.slice(0, 1) }, now: old }] }; box.put('pair', old); box.put('deed', done); await box.settled()
    const undo = () => { const now = box.one('deed', deed.id)!; return ann.put(edit('deed', now, { ...now, state: 'back', said: { by: 'ann', at: Date.now() } }), { ...change, id: `back-${Math.random()}`, was: old, now: done.changes[0]!.was } as never) }
    take(box, [{ seller: 'Quay', code: 'Q3', row: 'jug' }]); await box.settled(); expect((await undo()).status).not.toBe(200); expect(on(box, 'Q4')).toBeUndefined()
    box.drop('pair', pairId('Quay', 'Q3')); await box.settled(); expect((await undo()).status).toBe(200); expect(on(box, 'Q4')).toBe('jug')
  })
})
