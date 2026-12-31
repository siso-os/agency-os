// origin: siso build. What an app or an agent writes on products in one go: which of it waits, what a key for products never touches, when it
// stops by itself, and what one press puts back and what it leaves alone.
import { describe, expect, it } from 'vitest'
import { appOf, type AppFor, type Linked } from '../workspace/src/apps/names.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Deed, Row, Table } from '../workspace/src/base/model.ts'
import { agree, refuse, takeBack } from '../workspace/src/hands/answer.ts'
import { act } from '../workspace/src/hands/deeds.ts'
import { isBlown } from '../workspace/src/hands/fuse.ts'
import { weigh } from '../workspace/src/hands/may.ts'
import { asksFor } from '../workspace/src/asks.ts'
import { sample } from '../workspace/src/index.ts'

const GOODS = { id: 'things', name: 'Things', one: 'thing', icon: 'Box', order: 90, by: 'ines', at: 1, stock: { field: 'here', cost: 'cost', moves: [] }, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'about', name: 'About', type: 'long' }, { id: 'made', name: 'Made of', type: 'text' }, { id: 'price', name: 'Price', type: 'money' }, { id: 'cost', name: 'Cost', type: 'money' }, { id: 'here', name: 'Here', type: 'number' }], views: [{ id: 'v', name: 'All', kind: 'table' }] } as unknown as Table
const ROW = (id: string, values: Row['values']): Row => ({ id, table: 'things', order: 1, values: { name: id, price: 10, cost: 4, ...values }, by: 'ines', at: 1, made: 1 })
const open = () => { const held = sample(), box = new Box(memorySource(), { ...held, deed: [], table: [...held.table!, GOODS], row: [...held.row!, ROW('Mug', { about: 'Typed by hand' }), ROW('Bowl', {}), ROW('Jug', {})] }); return box }
const linked = (what: AppFor, id = 'k1'): Linked => ({ id, person: 'ines', kind: 'key', for: what, name: 'My sheet', reads: what === 'read', at: 1, until: 9e15 })
const put = (box: Box, rows: Record<string, Row['values']>, what: AppFor | null = 'goods', more = {}, id?: string) => act(box, what ? 'ines' : 'scout', 'put_rows', { table: 'Things', rows: Object.entries(rows).map(([row, values]) => ({ row: `row/${row}`, values })), ...more }, undefined, what ? appOf(linked(what, id)) : undefined)
const at = (box: Box, id: string) => box.one('row', id)!.values, deed = (box: Box, told: { deed?: string }): Deed => box.one('deed', told.deed)!

describe('a key made for products', () => {
  it('reads only checked product data and never general business details', () => {
    const box = open(), app = appOf(linked('goods'))
    const read = (name: string, args: object) => act(box, 'ines', name, args, undefined, app)
    const mug = read('open', { what: 'row/Mug' })
    expect(JSON.parse(mug.text)).toEqual([{ id: 'row/Mug', Name: 'Mug', About: 'Typed by hand' }])
    expect(read('rows', { table: 'Tasks' }).text).toBe('[]')
    expect(read('open', { what: 'debts' }).text).toBe('[]')
    expect(read('chart', {}).wrong).toBe(true)
  })
  it('fills what is empty, leaves what a person typed and says so, and may change what an app wrote before', () => {
    const box = open(), told = put(box, { Mug: { About: 'New words', 'Made of': 'Clay' }, Bowl: { About: 'Round' } }); expect(told.wrong, told.text).toBeFalsy()
    expect(at(box, 'Mug')).toMatchObject({ about: 'Typed by hand', made: 'Clay' }); expect(at(box, 'Bowl').about).toBe('Round'); expect(told.text).toContain('Left as a person typed it: Mug: About')
    expect(put(box, { Bowl: { About: 'Rounder' } }).wrong).toBeFalsy(); expect(at(box, 'Bowl').about).toBe('Rounder')
    box.patch('row', 'Bowl', { values: { ...at(box, 'Bowl'), about: 'Mine now' } }); expect(put(box, { Bowl: { About: 'Again' } }).text).toContain('Left as a person typed it'); expect(at(box, 'Bowl').about).toBe('Mine now')
  })
  it('never touches a price, a cost, how many there are, a new thing or another table', () => {
    const box = open(); for (const values of [{ Price: 1 }, { Cost: 1 }, { Here: 9 }]) expect(put(box, { Mug: values }).wrong).toBe(true)
    const app = appOf(linked('goods')); expect(act(box, 'ines', 'put_rows', { table: 'Things', rows: [{ values: { Name: 'Plate' } }] }, undefined, app).wrong).toBe(true); expect(act(box, 'ines', 'put_rows', { table: 'Tasks', rows: [{ values: { Task: 'x' } }] }, undefined, app).wrong).toBe(true); expect(act(box, 'ines', 'write_page', { title: 'x', words: 'y' }, undefined, app).wrong).toBe(true)
    expect(at(box, 'Mug')).toMatchObject({ price: 10, cost: 4 }); expect(box.all('deed')).toEqual([])
  })
  it('each kind of key does what its answer said and no more', () => {
    const box = open(), page = (what: AppFor) => act(box, 'ines', 'write_page', { title: what, words: 'y' }, undefined, appOf(linked(what))).wrong
    expect(page('pages')).toBeFalsy(); expect(page('all')).toBeFalsy(); expect(page('lists')).toBe(true); expect(page('read')).toBe(true); expect(put(box, { Bowl: { About: 'a' } }, 'lists').wrong).toBeFalsy(); expect(put(box, { Bowl: { About: 'b' } }, 'pages').wrong).toBe(true); expect(put(box, { Bowl: { About: 'b' } }, 'read').wrong).toBe(true)
  })
})
describe('prices, costs and stock', () => {
  it('wait for a yes, whoever of them writes it, and stand once it is said', () => {
    for (const what of ['all', null] as const) { const box = open(), told = put(box, { Mug: { Price: 12, About: 'x' } }, what); expect(told.text).toContain('Price of a product is never changed without a person'); expect(at(box, 'Mug').price).toBe(10); expect(agree(box, deed(box, told))).toBe('done'); expect(at(box, 'Mug').price).toBe(12) }
  })
})
describe('a batch', () => {
  it('tried first writes nothing', () => { const box = open(), told = put(box, { Bowl: { About: 'a' } }, 'all', { dry_run: true }); expect(told.text).toMatch(/^Nothing was done/); expect(at(box, 'Bowl').about).toBeUndefined(); expect(box.all('deed')).toEqual([]) })
  it('goes back in one press but for what somebody touched since, column by column, and names it', () => {
    const box = open(), told = put(box, { Mug: { About: 'a', 'Made of': 'Clay' }, Bowl: { About: 'b' }, Jug: { About: 'c' } }, 'all')
    box.patch('row', 'Mug', { values: { ...at(box, 'Mug'), about: 'By Leo' }, by: 'leo' }); box.patch('row', 'Jug', { values: { ...at(box, 'Jug'), about: 'By Leo too' } }); box.patch('row', 'Bowl', { values: { ...at(box, 'Bowl'), price: 11 } })
    expect(takeBack(box, deed(box, told))).toBe('some')
    expect(at(box, 'Mug')).toMatchObject({ about: 'By Leo' }); expect(at(box, 'Mug').made).toBeUndefined(); expect(at(box, 'Bowl').about).toBeUndefined(); expect(at(box, 'Bowl').price).toBe(11); expect(at(box, 'Jug').about).toBe('By Leo too')
    expect(deed(box, told)).toMatchObject({ state: 'back', left: ['row/Mug/about', 'row/Jug'] })
  })
  it('of which everything was touched stays as it is', () => { const box = open(), told = put(box, { Bowl: { About: 'b' } }, 'all'); box.patch('row', 'Bowl', { values: { ...at(box, 'Bowl'), about: 'c' } }); expect(takeBack(box, deed(box, told))).toBe('moved'); expect(deed(box, told).state).toBe('done') })
})
describe('an agent that is told no again and again', () => {
  it('stops, says so, and goes on when an owner lets it', () => {
    const box = open(), wish = (n: number, row = 't1') => act(box, 'scout', 'remove', { what: [`row/${row}`], why: `${n}` }); box.patch('person', 'scout', { fuse: 3 })
    const no = () => { const told = wish(1); expect(told.deed, told.text).toBeTruthy(); expect(deed(box, told).state, told.text).toBe('asks'); refuse(box, deed(box, told), 'No'); expect(deed(box, told).state).toBe('no') }
    // A yes counts once, and a no after it changes nothing.
    no(); no(); const some = deed(box, wish(2, 't2')); expect(agree(box, some)).toBe('done'); expect(agree(box, some)).toBe('moved'); refuse(box, some, 'Too late'); expect(box.one('deed', some.id)!.state).toBe('done'); no(); no(); expect(isBlown(box, box.one('person', 'scout')!)).toBe(false); no()
    const stopped = wish(9); expect(stopped.wrong).toBe(true); expect(stopped.text).toContain('3 things you asked for were refused'); expect(act(box, 'scout', 'look', {}).wrong).toBeFalsy()
    const ask = asksFor('en').agents(box).find((one) => one.id === 'fuse-scout')!; expect(ask.title).toContain('stopped by itself'); void ask.yes!.run()
    expect(wish(10).deed).toBeTruthy()
  })
  it('does no more in an hour than an owner says, and sets none of that itself', () => {
    const box = open(); box.patch('person', 'scout', { hourly: 2 }); expect(put(box, { Bowl: { About: 'a' } }, null).wrong).toBeFalsy(); expect(put(box, { Bowl: { About: 'b' } }, null).wrong).toBeFalsy(); expect(put(box, { Bowl: { About: 'c' } }, null).text).toContain('in an hour')
    const scout = box.one('person', 'scout')!; for (const part of [{ hourly: 9 }, { fuse: 9 }, { lit: 9 }]) expect(weigh({ ...scout, may: { people: 'alone' } }, [{ id: 'c', of: 'person', item: 'scout', was: scout, now: { ...scout, ...part }, by: 'scout', at: 0 }]).leash).toBe('never')
    // An app of somebody's has a count of its own.
    expect(put(box, { Bowl: { About: 'd' } }, 'all').wrong).toBeFalsy()
  })
})
