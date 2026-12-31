import { describe, expect, it } from 'vitest'
import { GROUNDS } from '../src/pictures/index.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Leash, Person } from '../workspace/src/base/model.ts'
import { agree } from '../workspace/src/hands/answer.ts'
import { act } from '../workspace/src/hands/deeds.ts'
import { bare } from '../workspace/src/bare.ts'
import { mayWrite } from '../workspace/src/server/sight.ts'
import { isDone, say } from '../workspace/src/fields/values.ts'

const agent = (setup: Leash): Person => ({ id: 'penny', name: 'Penny', role: 'Sets things up', team: '', email: '', agent: true, may: { setup } }) as Person
const open = (setup: Leash = 'alone') => { const held = bare({ name: 'New' }); return new Box(memorySource(), { ...held, person: [...held.person!, agent(setup)] }) }
const go = (box: Box, given: object) => act(box, 'penny', 'set_up', given)
const table = (box: Box, name: string) => box.all('table').find((one) => one.name === name)!
const field = (box: Box, of: string, name: string) => table(box, of).fields.find((one) => one.name === name)!
const BAKERY = {
  business: { name: 'Rye & Co', line: 'Bread for the street', currency: 'eur', look: 'brass', icon: 'Store' },
  tables: [
    { name: 'Orders', one: 'Order', icon: 'ShoppingBag:warn', fields: [{ name: 'Order' }, { name: 'State', choices: ['New', 'Baking', 'Collected'] }, { name: 'Customer', to: 'Customers' }, { name: 'For', type: 'date', deadline: true }, { name: 'Count', type: 'number' }, { name: 'Price', type: 'money' }, { name: 'Total', sum: '{Price} * {Count}' }], rows: [{ Order: 'Party rolls', State: 'Baking', Customer: 'Mai', For: '2026-12-24', Count: 40, Price: 0.8 }] },
    { name: 'Customers', one: 'Customer', fields: [{ name: 'Name' }, { name: 'Phone', type: 'phone' }], rows: [{ Name: 'Mai' }] },
  ],
  rooms: [{ name: 'Oven', about: 'What is in it' }], checklists: [{ name: 'Open up', steps: 'Oven on\nFridge [0..5 °C]', repeats: 'every weekday', by: '06:00' }],
}

describe('a business from one act', () => {
  it('lays all of it: tables that point at each other whichever comes first, their rows, a room, a checklist, the name', () => {
    const box = open(), told = go(box, BAKERY); expect(told.wrong).toBeUndefined()
    expect(box.one('house', 'house')).toMatchObject({ name: 'Rye & Co', currency: 'EUR', look: 'brass', mark: 'Store' })
    expect(field(box, 'Orders', 'Customer').to).toBe(table(box, 'Customers').id); expect(field(box, 'Orders', 'Total').currency).toBe('EUR'); expect(field(box, 'Orders', 'For').due).toBe(true)
    const row = box.all('row').find((one) => one.table === table(box, 'Orders').id)!, orders = table(box, 'Orders')
    expect(say(box, orders, row, field(box, 'Orders', 'Customer'))).toBe('Mai'); expect(say(box, orders, row, field(box, 'Orders', 'Total'))).toContain('32'); expect(say(box, orders, row, field(box, 'Orders', 'State'))).toBe('Baking')
    expect(orders.views.map((one) => one.kind)).toEqual(['grid', 'board', 'calendar']); expect(box.all('room').some((one) => one.name === 'Oven')).toBe(true); expect(box.all('list')[0]).toMatchObject({ name: 'Open up', time: '06:00', steps: [{ ask: 'tick' }, { ask: 'number', most: 5 }] })
  })
  it('is one deed; with a price in it an agent asks to take it back, and one yes takes all of it back', () => {
    const box = open(), before = JSON.stringify([box.all('table'), box.all('room'), box.one('house', 'house')]), told = go(box, BAKERY); expect(box.all('deed')).toHaveLength(1)
    const back = act(box, 'penny', 'undo', { deed: told.deed }); expect(back.text).toContain('waits for somebody to say yes'); expect(table(box, 'Orders')).toBeDefined(); expect(agree(box, box.one('deed', back.deed)!)).toBe('done')
    expect(JSON.stringify([box.all('table'), box.all('room'), box.one('house', 'house')])).toBe(before); expect(box.all('row')).toHaveLength(0); expect(box.all('list')).toHaveLength(0)
  })
  it.each(['alone', 'asks'] as const)('a picture that is not there is answered with all that are, before anybody is asked for a yes: %s', (setup) => {
    const box = open(setup), had = box.one('house', 'house')!.ground, told = go(box, { business: { line: 'Bread for the street', picture: 'the moon' } })
    expect(told.text).toContain('There is no picture “the moon”'); for (const { name } of GROUNDS) expect(told.text).toContain(name)
    expect(box.one('house', 'house')!.ground).toBe(had)
  })
  it('one yes from an owner is enough for the whole, and until then nothing is there', () => {
    const box = open('asks'), told = go(box, BAKERY); expect(told.text).toContain('waits for somebody to say yes'); expect(table(box, 'Orders')).toBeUndefined()
    expect(agree(box, box.one('deed', told.deed)!)).toBe('done'); expect(table(box, 'Orders').fields).toHaveLength(7); expect(box.one('house', 'house')!.name).toBe('Rye & Co'); expect(box.all('row')).toHaveLength(2)
  })
  it('a drawing or a picture there is not costs nobody the rest', () => { const box = open(), told = go(box, { business: { name: 'A', picture: 'a unicorn' }, tables: [{ name: 'A', icon: 'Unicorn:ok', fields: [{ name: 'A' }] }] }); expect(told.wrong).toBeUndefined(); expect(table(box, 'A').icon).toBe('Table2:ok'); expect(told.text).toMatch(/no drawing Unicorn:ok.*Bike/); expect(told.text).toMatch(/no picture “a unicorn”/); expect(box.one('house', 'house')).toMatchObject({ name: 'A', ground: 'mountain road' }) })
  it('a view can ask for what is worked out', () => { const box = open(), told = go(box, { tables: [{ name: 'Parts', fields: [{ name: 'Part' }, { name: 'Have', type: 'number' }, { name: 'Need', type: 'number' }, { name: 'Short by', sum: '{Need} - {Have}' }], views: [{ name: 'To order', as: 'grid', where: [{ field: 'Short by', is: 'over', value: 0 }] }], rows: [{ Part: 'Chain', Have: 1, Need: 4 }, { Part: 'Tube', Have: 9, Need: 4 }] }] }); expect(told.wrong, told.text).toBeUndefined(); expect(act(box, 'penny', 'rows', { table: 'Parts', where: [{ field: 'Short by', is: 'over', value: '0' }] }).text).toMatch(/Chain/); expect(act(box, 'penny', 'rows', { table: 'Parts', where: [{ field: 'Short by', is: 'over', value: 0 }] }).text).not.toMatch(/Tube/) })
  it('green means finished, and is never given by chance', () => {
    const box = open(); go(box, { tables: [{ name: 'Jobs', fields: [{ name: 'Job' }, { name: 'Kind', choices: ['Roof', 'Wall', 'Floor', 'Door', 'Gate'] }, { name: 'State', choices: ['New', 'Doing', 'Waiting', 'Cancelled', 'Done'] }], rows: [{ Job: 'A', Kind: 'Door', State: 'Done' }, { Job: 'B', Kind: 'Door', State: 'New' }] }] })
    expect(field(box, 'Jobs', 'Kind').options!.some((one) => one.tone === 'ok')).toBe(false); expect(field(box, 'Jobs', 'State').options!.map((one) => one.tone)).toEqual(['neutral', 'info', 'warn', 'crit', 'ok'])
    expect(box.all('row').map((row) => isDone(table(box, 'Jobs'), row))).toEqual([true, false])
  })
})
describe('changing what is there', () => {
  it('adds fields and choices, renames, drops, and what the rows hold stays theirs', () => {
    const box = open(); go(box, BAKERY); const state = field(box, 'Orders', 'State'), told = go(box, { tables: [{ table: 'Orders', fields: [{ name: 'State', choices: ['New', 'Baking', 'Ready:warn', 'Collected'] }, { name: 'Pieces', was: 'Count' }, { name: 'Total', sum: '{Price} * {Pieces}' }, { name: 'Note', type: 'long' }], drop: ['Calendar'] }] })
    expect(told.wrong).toBeUndefined(); expect(field(box, 'Orders', 'State').id).toBe(state.id); expect(field(box, 'Orders', 'State').options!.map((one) => one.id)).toEqual(expect.arrayContaining(state.options!.map((one) => one.id)))
    const row = box.all('row').find((one) => one.table === table(box, 'Orders').id)!; expect(say(box, table(box, 'Orders'), row, field(box, 'Orders', 'Total'))).toContain('32'); expect(table(box, 'Orders').views.map((one) => one.kind)).toEqual(['grid', 'board']); expect(table(box, 'Orders').fields.at(-1)!.name).toBe('Note')
  })
  it.each<[string, object, RegExp]>([
    ['a table that is there', { tables: [{ name: 'tasks', fields: [{ name: 'A' }] }] }, /There is a table “Tasks” already/],
    ['a link to nowhere', { tables: [{ name: 'A', fields: [{ name: 'A' }, { name: 'B', to: 'Suppliers' }] }] }, /no table called “Suppliers”/],
    ['a sum of what is not there', { tables: [{ name: 'A', fields: [{ name: 'A' }, { name: 'Price', type: 'money' }, { name: 'B', sum: '{Prices} * 2' }] }] }, /Did you mean “Price”/],
    ['a board by nothing', { tables: [{ name: 'A', fields: [{ name: 'A' }], views: [{ name: 'B', as: 'board' }] }] }, /has neither/],
    ['another kind of field', { tables: [{ table: 'Tasks', fields: [{ name: 'Due', type: 'text' }] }] }, /it is date/],
    ['the name of its rows dropped', { tables: [{ table: 'Tasks', drop: ['Task'] }] }, /Rename it instead/],
    ['a view of what cannot be asked', { tables: [{ name: 'A', fields: [{ name: 'A' }], views: [{ name: 'B', as: 'grid', where: [{ field: 'A', is: 'equals' }] }] }] }, /is one of is, not/],
    ['a look there is not', { business: { look: 'neon' } }, /harbour, sky/],
    ['no currency', { business: { currency: 'gold coins' } }, /not a currency/],
    ['nothing at all', {}, /Say what to set up/],
  ])('says what is wrong with %s, and does none of it', (_, given, says) => { const box = open(), before = box.all('table').length, told = go(box, given); expect(told).toMatchObject({ wrong: true }); expect(told.text).toMatch(says); expect(box.all('table')).toHaveLength(before); expect(box.all('deed')).toHaveLength(0) })
})
describe('what it may not', () => {
  const box = open(), was = box.one('house', 'house')!, may = (setup: Leash, now: object) => { const at = open(setup); return mayWrite(at, 'penny', { of: 'house', was, now: { ...was, ...now } } as never) === true }
  it('names and colours when it may set things up alone; what managers may agree to, never', () => { expect(may('alone', { name: 'B', look: 'moss' })).toBe(true); expect(may('asks', { name: 'B' })).toBe(false); expect(may('alone', { upTo: 9e9 })).toBe(false); expect(may('alone', { me: 'penny' })).toBe(false) })
})
