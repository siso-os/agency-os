// "Xin bán" for somebody who is told no suppliers (the retail seller): a board of bare lines with one hashed key each, and a press with that key. Nothing of the supplier reaches her:
// no id, no code, no name, no price. Made-up goods and made-up suppliers only.
import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Held, Person, Row, Table } from '../workspace/src/base/model.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve } from '../workspace/src/server/server.ts'
import { KEY, askByKey, askCode, bareKey, boardFor, type BareLine } from '../workspace/src/supply/bare.ts'
import { addList } from '../workspace/src/supply/lists.ts'
import { take } from '../workspace/src/supply/pairs.ts'
import { readList, type List } from '../workspace/src/supply/read.ts'
import { cellsOf } from '../workspace/src/sheets-in/bring.ts'
import { letIn } from './supply-fixture.ts'
import { AT, Browser, came, folder, shutAll } from './workspace-ways-kit.ts'

beforeEach(() => { setLocale('vi') })
afterAll(shutAll)
const base = { by: 'me', at: 0, views: [], icon: 'Table2' }
const GOODS = {
  ...base, id: 'goods', name: 'Sản phẩm', one: 'Sản phẩm', order: 1,
  fields: [
    { id: 'name', name: 'Tên', type: 'text' }, { id: 'here', name: 'Tồn kho', type: 'number' }, { id: 'price', name: 'Giá bán', type: 'money', currency: 'VND' }, { id: 'cost', name: 'Giá vốn', type: 'money', currency: 'VND' },
    { id: 'code', name: 'Mã', type: 'text' }, { id: 'brand', name: 'Hãng', type: 'text' }, { id: 'family', name: 'Dòng', type: 'text' }, { id: 'colour', name: 'Màu', type: 'text' },
  ],
  sell: { price: 'price', code: 'code', brand: 'brand', family: 'family', options: ['colour'] }, stock: { field: 'here', cost: 'cost', moves: [] },
} as unknown as Table
const SELLERS = { ...base, id: 'sellers', name: 'Nhà cung cấp', one: 'Nhà cung cấp', order: 2, fields: [{ id: 'name', name: 'Tên', type: 'text' }] } as unknown as Table
const row = (id: string, values: Row['values'], table = 'goods', order = 1): Row => ({ id, table, order, values: { name: id, ...values }, by: 'me', at: 1, made: 1 })
const HEAD = 'Code\tName\tBrand\tColour\tTrade price\tRetail price\tStock'
const list = (lines: string[]) => readList([{ name: 'S', cells: cellsOf([HEAD, ...lines].join('\n')) }], { currency: 'VND' }) as List
const person = (id: string, more: Partial<Person> = {}): Person => ({ id, name: id, role: '', team: '', email: `${id}@x.test`, access: 'member', ...more }) as Person
const ROLE = { at: 1, by: 'me', order: 1, icon: 'Shield', parts: {} }
/** What is told to nobody outside this file: a supplier called Ánh Dương, its codes, and what it charges. */
const SECRETS = ['sup', 'Ánh Dương', 'L-1', 'L-2', 'ZZ-9', '100000', '200000', '5100', '9900', 'price', 'cents', 'seller', 'supply']
const LINES = ['L-1\tĐèn Aria\tAria\t\t100000\t200000\t5', 'L-2\tL-2 ống khói\t\t\t5100\t9900\t0', 'ZZ-9\t\t\t\t5100\t9900\t']
const shop = () => {
  const box = new Box(memorySource(), { ...bare({ name: 'Cửa hàng', currency: 'VND' }), table: [GOODS, SELLERS], row: [row('sup', { name: 'Ánh Dương' }, 'sellers')] })
  box.put('role', { ...ROLE, id: 'dep', name: 'Phó', deputy: true, opens: ['goods', 'supply'], tables: { goods: { sees: 'all', add: true, change: true } } } as never)
  box.put('role', { ...ROLE, id: 'ret', name: 'Bán lẻ', hideSuppliers: true, opens: ['goods', 'till', 'xin'], tables: { goods: { sees: 'all' }, sellers: { sees: 'none' } } } as never)
  box.put('role', { ...ROLE, id: 'whole', name: 'Bán sỉ', opens: ['goods', 'supply'], tables: { goods: { sees: 'all' }, sellers: { sees: 'all' } } } as never)
  for (const one of [person('boss', { access: 'owner' }), person('phó', { roles: ['dep'] }), person('le', { roles: ['ret'] }), person('le2', { roles: ['ret'] }), person('si', { roles: ['whole'] }), person('ai', { agent: true } as never), person('kh', { access: 'guest' })]) box.put('person', one)
  box.put('supply', letIn(addList(box, { name: 'L', seller: 'sup', way: 'file' }, list(LINES))))
  return box
}
const as = (box: Box, who: string) => { box.me = who; return box }
const keyOf = (box: Box, code: string) => bareKey('sup', code)
const said = (out: { body: object }) => JSON.stringify(out.body)
const linesOf = (out: { body: object }) => (out.body as { lines: BareLine[] }).lines
const apply = (box: Box, out: { changes?: { now: unknown }[] }) => { for (const one of out.changes ?? []) box.put('sellAsk', one.now as never) }

describe('her board', () => {
  it('is bare: a hashed key, a name when there is one, whether they have it, and nothing of the supplier', () => {
    const out = boardFor(as(shop(), 'le'), undefined as never, Date.now()); expect([out.status, out.body]).toEqual([200, { lines: [] }])
    const board = boardFor(as(shop(), 'le'), shop().one('person', 'le'), Date.now()); expect(board.status).toBe(200)
    const lines = linesOf(board); expect(lines).toHaveLength(3)
    for (const one of lines) { expect(one.key).toMatch(KEY); expect(Object.keys(one).every((name) => ['key', 'name', 'has'].includes(name))).toBe(true) }
    for (const word of SECRETS) expect(said(board)).not.toContain(word)
    // The lamp has a name of its own; the one named by its code, or with its code in the name, has none; what they have is a yes or a no, never how many.
    expect(lines.map((one) => [one.name, one.has])).toEqual([['Đèn Aria', true], [null, false], [null, undefined]])
  })
  it('is only for somebody told no suppliers who may ask: the others see the lines and ask on them', () => {
    const box = shop()
    for (const who of ['boss', 'phó', 'si', 'ai', 'kh']) expect([who, JSON.stringify(boardFor(as(box, who), box.one('person', who), Date.now()))]).toEqual([who, JSON.stringify({ status: 200, body: { lines: [] } })])
    expect(boardFor(as(box, 'le'), box.one('person', 'le'), Date.now()).status).toBe(200)
  })
  it('leaves out what is a product already, and what is gone', () => {
    const box = shop(); box.put('row', row('lamp', { name: 'Đèn Aria', code: 'A1' })); take(box, [{ seller: 'sup', code: 'L-1', row: 'lamp', how: 'hand' }])
    expect(linesOf(boardFor(as(box, 'le'), box.one('person', 'le'), Date.now()))).toHaveLength(2)
  })
})

describe('her press', () => {
  it('files the request on the real line and answers only the request code, made of the key', () => {
    const box = as(shop(), 'le'), key = keyOf(box, 'L-1'), out = askByKey(box, box.one('person', 'le'), { key }, Date.now())
    expect(out.status).toBe(200); expect(out.body).toEqual({ asked: true, again: false, code: askCode(key) })
    for (const word of SECRETS) expect(said(out)).not.toContain(word)
    expect(out.changes).toHaveLength(1); expect(out.changes![0]).toMatchObject({ of: 'sellAsk', item: 'xin:sup/L-1', now: { seller: 'sup', code: 'L-1', state: 'open', by: 'le', name: 'Đèn Aria' } })
    expect(JSON.stringify(out.changes![0]!.now)).not.toMatch(/100000|200000|price|cents/i)
  })
  it('asking again, by her or by another who has the key, is the one request that stands', () => {
    const box = as(shop(), 'le'), key = keyOf(box, 'L-1'); apply(box, askByKey(box, box.one('person', 'le'), { key }, 1))
    const again = askByKey(box, box.one('person', 'le2'), { key }, 2); expect(again.body).toEqual({ asked: true, again: true, code: askCode(key) }); expect(again.changes).toBeUndefined()
    expect(box.all('sellAsk')).toHaveLength(1)
    // Her board says where hers stands, and the code; another's request shows on nobody else's.
    expect(linesOf(boardFor(box, box.one('person', 'le'), 3)).find((one) => one.key === key)).toMatchObject({ asked: 'open', code: askCode(key) })
    expect(linesOf(boardFor(box, box.one('person', 'le2'), 3)).find((one) => one.key === key)?.asked).toBeUndefined()
  })
  it('404 for a key that names no bare line, in words with nothing of any supplier', () => {
    const box = shop()
    box.put('row', row('lamp', { name: 'Đèn Aria', code: 'A1' })); take(box, [{ seller: 'sup', code: 'L-1', row: 'lamp', how: 'hand' }])
    for (const key of [keyOf(box, 'L-1'), keyOf(box, 'KHONG-CO'), `l:${'0'.repeat(20)}`]) {
      const out = askByKey(as(box, 'le'), box.one('person', 'le'), { key }, Date.now())
      expect(out.status).toBe(404); expect(out.changes).toBeUndefined()
      for (const word of SECRETS) expect(said(out)).not.toContain(word)
    }
    expect(box.all('sellAsk')).toHaveLength(0)
  })
  it('409 when two lines would share a key, and nothing is asked', () => {
    const box = as(shop(), 'le'), same = () => 'l:00000000000000000000'
    const out = askByKey(box, box.one('person', 'le'), { key: same() }, Date.now(), same)
    expect(out.status).toBe(409); expect(out.changes).toBeUndefined(); for (const word of SECRETS) expect(said(out)).not.toContain(word)
  })
  it('422 for anything but the key, in its own shape: never the real pair, never the real id of a request', () => {
    const box = as(shop(), 'le'), key = keyOf(box, 'L-1'), me = box.one('person', 'le')
    for (const body of [{}, { key, seller: 'sup', code: 'L-1' }, { seller: 'sup', code: 'L-1' }, { key: 'l:sup:L-1' }, { key: 'xin:sup/L-1' }, { key: key.toUpperCase() }, { key: 7 }, { key, more: 1 }]) {
      const out = askByKey(box, me, body as never, Date.now()); expect([JSON.stringify(body), out.status]).toEqual([JSON.stringify(body), 422]); for (const word of SECRETS) expect(said(out)).not.toContain(word)
    }
    expect(box.all('sellAsk')).toHaveLength(0)
  })
  it('403 for everybody who is not her: the owner, a deputy and wholesale ask on the lines, an agent and a guest ask nothing', () => {
    const box = shop(), key = keyOf(box, 'L-1')
    for (const who of ['boss', 'phó', 'si', 'ai', 'kh']) expect([who, askByKey(as(box, who), box.one('person', who), { key }, Date.now()).status]).toEqual([who, 403])
  })
})

describe('on a server of its own', () => {
  it('her page and her answers hold nothing of the supplier, and the owner finds the real request', async () => {
    const box = shop(), held: Held = { ...bare({ name: 'Cửa hàng', currency: 'VND' }, { id: 'boss', name: 'boss' }), table: [GOODS, SELLERS], row: box.all('row'), role: box.all('role'), person: box.all('person'), supply: box.all('supply') }
    const os = await serve({ keep: sqliteKeep(folder()), first: () => held, seal: 'a key only this server has, long enough' }), text = async (one: Browser, method: string, path: string, body?: unknown) => { const got = await one.ask(method, path, body); return { status: got.status, text: await got.text() } }
    try {
      const le = await came(os, 'le'), key = bareKey('sup', 'L-1')
      const board = await text(le, 'GET', '/api/modules/supply/bare'); expect(board.status).toBe(200); expect(board.text).toContain(key)
      const pressed = await text(le, 'POST', '/api/modules/supply/bare-ask', { key }); expect(pressed.status).toBe(200); expect(JSON.parse(pressed.text)).toEqual({ asked: true, again: false, code: askCode(key) })
      // Everything that goes to her: the board, the answer, what the whole page opens with and what the supplier lists say.
      // What the server keeps for her: everything it would send her page, as it reads it back.
      const all = await text(le, 'GET', '/api/all'); expect(all.status).toBe(200); expect(JSON.parse(all.text).held.person.some((one: { id: string }) => one.id === 'le')).toBe(true); expect(JSON.parse(all.text).held.row).toBeDefined()
      const boot = all
      for (const [name, body] of [['board', board.text], ['answer', pressed.text], ['boot', boot.text], ['availability', (await text(le, 'GET', '/api/modules/supply/availability')).text]] as const) for (const word of ['Ánh Dương', 'L-1', 'ZZ-9', '100000', '200000', 'xin:sup']) expect([name, body.includes(word)]).toEqual([name, false])
      expect(os.box.all('sellAsk').map((one) => [one.seller, one.code, one.by, one.state])).toEqual([['sup', 'L-1', 'le', 'open']])
      expect((await text(le, 'POST', '/api/modules/supply/bare-ask', { key: `l:${'1'.repeat(20)}` })).status).toBe(404)
      expect((await text(le, 'POST', '/api/modules/supply/bare-ask', { seller: 'sup', code: 'L-1' })).status).toBe(422)
      const boss = await came(os, 'boss'), other = await text(boss, 'GET', '/api/modules/supply/bare'); expect([other.status, JSON.parse(other.text)]).toEqual([200, { lines: [] }])
      expect((await text(boss, 'POST', '/api/modules/supply/bare-ask', { key })).status).toBe(403)
    } finally { await os.close() }
    void AT
  })
})
