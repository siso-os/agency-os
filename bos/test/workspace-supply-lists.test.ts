// @vitest-environment jsdom
// A supplier's list as it comes in: from an address each morning and when somebody asks, what happens when it cannot be read, whose it is, how each supplier
// stands, and what the answers to its codes leave behind on the page.
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider, setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Row, Supply, SupplyLine, Table } from '../workspace/src/base/model.ts'
import { dueNow, fileOf, openLists } from '../workspace/src/server/lists.ts'
import { NotThere } from '../workspace/src/server/reach.ts'
import { makeNew } from '../workspace/src/supply/make.ts'
import { leaveHeld, strange, takeHeld } from '../workspace/src/supply/hold.ts'
import { addList, renewList } from '../workspace/src/supply/lists.ts'
import { pairId, standsAt, take } from '../workspace/src/supply/pairs.ts'
import { readList, type List } from '../workspace/src/supply/read.ts'
import { addLink, addSeller, calledBy, sellerTable, whoSells } from '../workspace/src/supply/sellers.ts'
import { sourcesOf, stateOf } from '../workspace/src/supply/state.ts'
import { useAnswers, type Answers } from '../workspace/src/supply/use-take.tsx'
import { workOf } from '../workspace/src/supply/work.ts'
import { letAllIn, letIn, waiting } from './supply-fixture.ts'

const NOW = Date.UTC(2027, 2, 3, 10), HOUR = 3_600_000, DAY = 24 * HOUR
beforeEach(() => { setLocale('en'); vi.useFakeTimers({ now: NOW }) })
const base = { by: 'me', at: 0, views: [], icon: 'Table2' }
const GOODS = { ...base, id: 'goods', name: 'Goods', one: 'Thing', order: 1, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'here', name: 'In stock', type: 'number' }, { id: 'price', name: 'Price', type: 'money', currency: 'EUR' }, { id: 'cost', name: 'Cost', type: 'money', currency: 'EUR' }, { id: 'code', name: 'Code', type: 'text' }, { id: 'brand', name: 'Brand', type: 'text' }, { id: 'from', name: 'Bought from', type: 'link', to: 'sellers' }], sell: { price: 'price', code: 'code', brand: 'brand' }, stock: { field: 'here', from: 'from', cost: 'cost', moves: [] } } as unknown as Table
const SELLERS = { ...base, id: 'sellers', name: 'Suppliers', one: 'Supplier', order: 2, fields: [{ id: 'name', name: 'Name', type: 'text' }] } as unknown as Table
const row = (id: string, table: string, values: Row['values']): Row => ({ id, table, order: 1, values: { name: id, ...values }, by: 'me', at: 1, made: 1 })
const OURS = [row('mug', 'goods', { name: 'Kelda mug red', brand: 'Kelda', code: '4006381333931', cost: 4, here: 3 }), row('jug', 'goods', { name: 'Orrin jug 1.5 L', brand: 'Orrin', cost: 8, here: 0 })]
const open = (table = [GOODS, SELLERS], rows = [...OURS, row('Quay', 'sellers', {}), row('Mill', 'sellers', {})]) => new Box(memorySource(), { ...bare({ name: 'Shop', currency: 'EUR' }), table, row: rows })
const list = (lines: SupplyLine[], more: Partial<List> = {}): List => ({ head: 1, headings: ['Code'], map: { code: 'Code' }, sure: ['code'], currency: 'EUR', lines, odd: [], twice: [], made: false, prices: false, ...more })
const CSV = 'Code,Name,Stock,Price\nQ1,Mug red,8,4.20\nQ2,Garden hose 20 m,0,15.00\n', bytes = (text: string) => new TextEncoder().encode(text)
const link = (box: Box, more: Partial<Supply> = {}) => box.put('supply', { ...addLink(box, { name: 'Daily', seller: 'Quay', url: 'https://lists.example/a.csv', currency: 'EUR', daily: true }), ...more })
const server = (box: Box, says: () => string | NotThere, type = 'text/csv') => { const asked: string[] = [], lists = openLists({ box, inTurn: (run) => run(), reach: async (address) => { asked.push(address); const now = says(); if (now instanceof NotThere) throw now; return { bytes: bytes(now), type, at: address } } }); return { asked, ...lists } }

describe('a list at an address', () => {
  it('does not publish uncertain whole-unit prices unattended', async () => {
    const box = open(), one = link(box, { currency: 'VND' })
    await server(box, () => 'Code;Name;Price\nA1;Cup;850').look()
    expect(box.one('supply', one.id)).toMatchObject({ lines: [], reads: [{ wrong: 'unit' }] })
  })
  it('is read as soon as it is there, and says what is on it', async () => {
    const box = open(), one = link(box), { asked, look } = server(box, () => CSV); await look()
    expect(asked).toEqual(['https://lists.example/a.csv']); expect(box.one('supply', one.id)).toMatchObject({ read: NOW, lines: [{ code: 'Q1', left: 8 }, { code: 'Q2', left: 0 }], reads: [{ by: 'server', many: 2 }], changes: [] }); expect(waiting(box.one('supply', one.id)!)).toMatchObject([{ code: 'Q1', now: 420, hold: 'no-reference', by: 'server', fed: 'me' }, { code: 'Q2', now: 1500 }]); expect(letIn(box.one('supply', one.id)!).lines.map((line) => line.price)).toEqual([420, 1500]); expect(box.one('supply', one.id)!.ask).toBeUndefined()
    await look(); expect(asked).toHaveLength(1)
  })
  it('is read again the next morning, not before five, and says what is different', async () => {
    const box = open(), one = link(box); let text = CSV; const { asked, look } = server(box, () => text); await look(); text = CSV.replace('Q1,Mug red,8', 'Q1,Mug red,3')
    vi.setSystemTime(Date.UTC(2027, 2, 4, 3)); await look(); expect(asked).toHaveLength(1); vi.setSystemTime(Date.UTC(2027, 2, 4, 6)); await look(); expect(asked).toHaveLength(2)
    expect(box.one('supply', one.id)!.changes).toMatchObject([{ code: 'Q1', what: 'left', was: 8, now: 3 }])
  })
  it('that cannot be read keeps what it said, says why, and is tried again after an hour', async () => {
    const box = open(), one = link(box); let gone = false; const { asked, look } = server(box, () => (gone ? new NotThere('gone') : CSV)); await look(); gone = true; vi.setSystemTime(NOW + DAY); await look()
    const now = box.one('supply', one.id)!; expect(now.lines).toHaveLength(2); expect(now.reads.at(-1)).toMatchObject({ wrong: 'gone' }); expect(stateOf(now, Date.now())).toBe('wrong')
    await look(); expect(asked).toHaveLength(2); vi.setSystemTime(NOW + DAY + HOUR); gone = false; await look(); expect(asked).toHaveLength(3); expect(stateOf(box.one('supply', one.id)!, Date.now())).toBe('ok')
  })
  it('that leads to a page and not to a file is told so', async () => { const box = open(), one = link(box), { look } = server(box, () => '<!doctype html><p>Sign in</p>', 'text/html'); await look(); expect(box.one('supply', one.id)!.reads.at(-1)).toMatchObject({ wrong: 'page' }) })
  it('with almost nothing left waits for somebody, and is taken when they say it is right', async () => {
    const many = Array.from({ length: 30 }, (_, n) => `Q${n},Thing number ${n},5,2.00`), box = open(), one = link(box); let text = `Code,Name,Stock,Price\n${many.join('\n')}\n`; const { look } = server(box, () => text); await look()
    text = `Code,Name,Stock,Price\n${many.slice(0, 4).join('\n')}\n`; vi.setSystemTime(NOW + DAY); await look(); const now = () => box.one('supply', one.id)!
    expect(now().lines).toHaveLength(30); expect(now().held).toMatchObject({ by: 'server', lines: [{ code: 'Q0' }, {}, {}, {}] }); expect(strange(now().lines, now().held!.lines)).toEqual([{ what: 'few', was: 30, now: 4 }]); expect(stateOf(now(), Date.now())).toBe('look')
    // Asked for once more it is as short as before: asking is not an answer.
    vi.setSystemTime(NOW + DAY + 60_000); box.patch('supply', one.id, { ask: Date.now() }); await look(); expect(now().lines).toHaveLength(30); expect(now().held!.lines).toHaveLength(4)
    takeHeld(box, one.id, true); expect(now().lines).toHaveLength(4); expect(now().held).toBeUndefined(); expect(now().changes.filter((each) => each.what === 'gone')).toHaveLength(26); expect(now().reads.at(-1)).toMatchObject({ by: 'me', many: 4 }); expect(stateOf(now(), Date.now())).toBe('ok')
  })
  it('keeps jumps at the last price but holds a file that lost all prices', async () => {
    const row = (n: number, price: string) => `Q${n},Thing ${n},5,${price}`, sheet = (price: (n: number) => string) => `Code,Name,Stock,Price\n${Array.from({ length: 12 }, (_, n) => row(n, price(n))).join('\n')}\n`, box = open(), one = link(box); let text = sheet(() => '2.00'); const { look } = server(box, () => text); await look(); letAllIn(box); const now = () => box.one('supply', one.id)!
    text = sheet((n) => (n === 3 ? '2.80' : '2.00')); vi.setSystemTime(NOW + DAY); await look(); expect(now().held).toBeUndefined(); expect(now().lines[3]!.price).toBe(200); expect(now().heldPriceCount).toBe(1)
    text = sheet((n) => (n === 5 ? '200' : '2.00')); vi.setSystemTime(NOW + 2 * DAY); await look(); expect(now().held).toBeUndefined(); expect(now().heldPrices!.slice(12)).toMatchObject([{ status: 'superseded' }, { code: 'Q5', was: 200, now: 20000, status: 'pending' }]); expect(now().lines[5]!.price).toBe(200)
    leaveHeld(box, one.id); expect(now().held).toBeUndefined(); expect(now().lines[5]!.price).toBe(200); expect(stateOf(now(), Date.now())).toBe('ok'); expect(dueNow(now(), Date.now() + HOUR, 'UTC')).toBe(false); expect(dueNow(now(), Date.now() + DAY, 'UTC')).toBe(true)
    text = sheet(() => ''); vi.setSystemTime(NOW + 3 * DAY); await look(); expect(strange(now().lines, now().held!.lines)).toEqual([{ what: 'bare', was: 12, now: 0 }])
    text = `Code,Name,Price\n${Array.from({ length: 12 }, (_, n) => `Q${n},Thing ${n},2.00`).join('\n')}\n`; vi.setSystemTime(NOW + 3 * DAY + HOUR); box.patch('supply', one.id, { ask: Date.now() }); await look(); expect(strange(now().lines, now().held!.lines)).toEqual([{ what: 'blind', was: 12 }]); expect(now().prices).toBeUndefined()
    // The next good one takes the place of what waited.
    text = sheet(() => '2.10'); vi.setSystemTime(NOW + 4 * DAY); await look(); expect(now().held).toBeUndefined(); expect(now().lines[5]!.price).toBe(210)
  })
  it('is read by itself only once somebody switched it on; before that when it is asked for', async () => {
    const box = open(), one = addLink(box, { name: 'Daily', seller: 'Quay', url: 'https://lists.example/a.csv', currency: 'EUR' }), { asked, look } = server(box, () => CSV); await look(); expect(asked).toHaveLength(1)
    vi.setSystemTime(NOW + DAY); await look(); expect(asked).toHaveLength(1); box.patch('supply', one.id, { daily: true }); await look(); expect(asked).toHaveLength(2)
  })
  it('is taken in at its own address, as a file or out of a mail, and only while that is switched on', async () => {
    const box = open(), one = addList(box, { name: 'Sheet', seller: 'Quay', way: 'file' }, readList([{ name: 'S', cells: [['Code', 'Name', 'Stock', 'Price'], ['Q1', 'Mug red', '8', '4.20']] }], { currency: 'EUR' }) as List), key = 'k'.repeat(24), { drop } = server(box, () => CSV), body = async (request: Request) => new Uint8Array(await request.arrayBuffer()), send = (init: RequestInit, to = key) => drop(new Request('https://os.example/in/sheet/x', { method: 'POST', ...init }), to, body)
    box.patch('supply', one.id, { drop: key }); expect(await send({ body: CSV })).toBe(404); box.patch('supply', one.id, { daily: true }); expect(await send({ body: CSV }, 'k'.repeat(23))).toBe(404); expect(await send({ method: 'GET' })).toBe(405)
    expect(await send({ body: CSV })).toBe(202); expect(box.one('supply', one.id)!.lines).toHaveLength(2)
    const part = (head: string, words: string) => `--cut\r\ncontent-disposition: form-data; ${head}\r\n\r\n${words}\r\n`, mail = `${part('name="subject"', 'Today')}${part('name="attachment1"; filename="logo.png"', 'hello')}${part('name="attachment2"; filename="today.csv"', CSV.replace('Q1,Mug red,8', 'Q1,Mug red,3'))}--cut--\r\n`; expect(await send({ body: mail, headers: { 'content-type': 'multipart/form-data; boundary=cut' } })).toBe(202)
    expect(box.one('supply', one.id)).toMatchObject({ lines: [{ code: 'Q1', left: 3 }, {}], reads: [{}, {}, { by: 'server', file: 'today.csv' }] })
    expect(await send({ body: 'nothing in here' })).toBe(202); expect(box.one('supply', one.id)).toMatchObject({ lines: [{ code: 'Q1', left: 3 }, {}] }); expect(box.one('supply', one.id)!.reads.at(-1)!.wrong).toBeTruthy()
  })
  it('that is not used, or is a file, is left alone', () => { const box = open(), one = link(box); expect(dueNow(one, NOW, 'UTC')).toBe(true); expect(dueNow({ ...one, off: true }, NOW, 'UTC')).toBe(false); expect(dueNow({ ...one, way: 'file' }, NOW, 'UTC')).toBe(false) })
  it('that was changed while it was read is not written over', async () => { const box = open(), one = link(box), { look } = server(box, () => { box.patch('supply', one.id, { url: 'https://lists.example/b.csv' }); return CSV }); await look(); expect(box.one('supply', one.id)!.lines).toEqual([]) })
  it('a shared sheet is asked for as a file, with the page that was open', () => {
    expect(fileOf('https://docs.google.com/spreadsheets/d/abc_D-1/edit#gid=77')).toBe('https://docs.google.com/spreadsheets/d/abc_D-1/export?format=csv&gid=77'); expect(fileOf('https://docs.google.com/spreadsheets/d/abc_D-1/edit?usp=sharing')).toBe('https://docs.google.com/spreadsheets/d/abc_D-1/export?format=csv')
    expect(fileOf(' https://lists.example/a.csv ')).toBe('https://lists.example/a.csv')
  })
})
describe('whose it is', () => {
  const words = { table: 'Suppliers', one: 'Supplier', name: 'Name', phone: 'Phone', from: 'Bought from', all: 'All' }
  it('a new one goes in the table the shelves buy from, and the same name is the same supplier', () => { const box = open(), one = addSeller(box, ' Harbour Farm ', words); expect(one).toMatchObject({ table: 'sellers', values: { name: 'Harbour Farm' } }); expect(addSeller(box, 'harbour farm', words).id).toBe(one.id); expect(whoSells(box).map((each) => each.name)).toEqual(['Harbour Farm', 'Mill', 'Quay']) })
  it('where there is no table of them one is made, and the shelves know it', () => {
    const { from: _from, ...stock } = (GOODS as unknown as { stock: Record<string, unknown> }).stock, box = open([{ ...GOODS, fields: GOODS.fields.filter((one) => one.id !== 'from'), stock } as unknown as Table], OURS); expect(sellerTable(box)).toBeUndefined()
    const one = addSeller(box, 'Harbour Farm', words), table = box.one('table', one.table)!; expect(table.name).toBe('Suppliers'); expect(sellerTable(box)?.id).toBe(table.id); expect(box.one('table', 'goods')!.fields.at(-1)).toMatchObject({ type: 'link', to: table.id })
  })
  it('a file gives its list a name', () => { expect(calledBy('stock-list_march.xlsx')).toBe('stock list march') })
})
describe('how a supplier stands', () => {
  it('the worst of its lists says it, and its codes are counted once', () => {
    const box = open(), lines = [{ code: 'Q1', name: 'Mug', bars: '4006381333931', left: 8 }, { code: 'Q2', name: 'Garden hose', left: 5 }, { code: 'Q3', name: 'Rake', left: 0 }]; addList(box, { name: 'A', seller: 'Quay', way: 'file' }, list(lines)); const old = addList(box, { name: 'B', seller: 'Quay', way: 'file', days: 1 }, list(lines.slice(0, 1))); vi.setSystemTime(NOW + 2 * DAY); renewList(box, box.all('supply').find((one) => one.name === 'A')!.id, list(lines))
    const [one] = sourcesOf(workOf(box, Date.now()), box.all('supply'), Date.now()); expect(one).toMatchObject({ state: 'old', codes: 3, here: 2, apart: 1, waits: 1, held: 0 }); box.patch('supply', old.id, { off: true }); expect(sourcesOf(workOf(box, Date.now()), box.all('supply'), Date.now())[0]!.state).toBe('ok')
  })
  it('a list somebody said is only prices stays so with the next file, and its numbers are not stock', () => { const box = open(), one = addList(box, { name: 'A', seller: 'Quay', way: 'file' }, list([{ code: 'Q1', name: 'Mug', left: 8, price: 420 }])); letAllIn(box); box.patch('supply', one.id, { prices: true }); renewList(box, one.id, list([{ code: 'Q1', name: 'Mug', left: 9, price: 430 }])); const at = workOf(box, Date.now()).byKey.get('Quay/Q1')!; expect(at.here).toBeUndefined(); expect(at.line).toMatchObject({ price: 430 }) })
})
describe('a new thing of ours', () => {
  const lines = [{ code: 'Q9', name: 'Garden hose 20 m', brand: 'Kelda', bars: '5901234123457', left: 5, price: 1500, sell: 2990 }]
  it('has what the line says and the table has a place for, is matched, and one undo takes all of it back', () => {
    const box = open(); addList(box, { name: 'A', seller: 'Quay', way: 'file' }, list(lines)); letAllIn(box); const work = workOf(box, Date.now()), [id] = makeNew(box, work.theirs, work.theirs)
    expect(box.one('row', id!)).toMatchObject({ table: 'goods', values: { name: 'Garden hose 20 m', brand: 'Kelda', code: '5901234123457', cost: 15, from: ['Quay'] },
      // What they say it sells for waits for our yes; it is not our price yet.
      priceWait: { supplierRetail: 2990, cost: 1500, currency: 'EUR', seller: 'Quay', code: 'Q9' } }); expect(box.one('row', id!)!.values.price).toBeUndefined(); expect(box.one('row', id!)!.values.here).toBeUndefined(); expect(workOf(box, Date.now()).byKey.get('Quay/Q9')).toMatchObject({ heap: 'held' })
    box.undo(); expect(box.one('row', id!)).toBeUndefined(); expect(workOf(box, Date.now()).byKey.get('Quay/Q9')!.heap).toBe('none')
  })
  it('a price in other money is left out, never taken for ours', () => { const box = open(); addList(box, { name: 'A', seller: 'Quay', way: 'file' }, list(lines, { currency: 'USD' })); const work = workOf(box, Date.now()), [id] = makeNew(box, work.theirs, work.theirs), { values } = box.one('row', id!)!; expect([values.price, values.cost]).toEqual([undefined, undefined]) })
})
describe('the answers as a page gives them', () => {
  let page: { unmount(): void } | undefined
  afterEach(async () => { await act(async () => { page?.unmount() }); page = undefined })
  const show = async (box: Box) => {
    vi.useRealTimers(); Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true }); const at: { now?: Answers } = {}, host = document.body.appendChild(document.createElement('div')), Page = () => { const answers = useAnswers(workOf(box, Date.now())); at.now = answers; return answers.asks }
    const root = createRoot(host); page = root; await act(async () => { root.render(createElement(ToastProvider, null, createElement(BoxContext, { value: box }, createElement(Page)))) }); return at
  }
  it('a thing that has a code there already is asked about, and given to the new one only then', async () => {
    const box = open(); addList(box, { name: 'A', seller: 'Quay', way: 'file' }, list([{ code: 'Q1', name: 'Mug red', left: 1 }, { code: 'Q2', name: 'Mug blue', left: 1 }])); take(box, [{ seller: 'Quay', code: 'Q1', row: 'mug' }]); const page = await show(box), other = workOf(box, Date.now()).byKey.get('Quay/Q2')!, stands = (code: string) => standsAt(box.one('pair', pairId('Quay', code))).held?.row
    await act(async () => { page.now!.yes([other], 'mug') }); expect([stands('Q1'), stands('Q2')]).toEqual(['mug', undefined]); expect(document.body.textContent).toContain('Kelda mug red already has the code Q1 here')
    await act(async () => { [...document.querySelectorAll('button')].find((one) => one.textContent === 'Take this one')!.click() }); expect([stands('Q1'), stands('Q2')]).toEqual([undefined, 'mug'])
  })
})
it('a file is read the same by hand and by the server', () => { const cells = CSV.trim().split('\n').map((line) => line.split(',')); expect(readList([{ name: 'a', cells }], { currency: 'EUR' })).toMatchObject({ lines: [{ code: 'Q1', price: 420 }, { code: 'Q2', price: 1500 }] }) })
