// What a helper's model is told, in the ways people really write: account numbers behind the name of a bank, a family name in a column of its own, what is
// told short, somebody's old name in another one's notes, half an address, and an answer that is on its way while somebody is erased. Everybody here is
// made up, and a failure says how many and never whom.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, afterEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import type { Box } from '../workspace/src/base/box.ts'
import type { Row, Table } from '../workspace/src/base/model.ts'
import { hands } from '../workspace/src/hands/mcp.ts'
import { atOnce, later, short } from '../workspace/src/base/cut.ts'
import { knownIn } from '../workspace/src/masks/book.ts'
import { openDoor } from '../workspace/src/masks/door.ts'
import { keepBook, lend } from '../workspace/src/masks/kept.ts'
import { saidBy, toldIn } from '../workspace/src/masks/left.ts'
import { Masks } from '../workspace/src/masks/mask.ts'
import { ownOf } from '../workspace/src/masks/own.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { bookDisk } from '../workspace/src/server/names-disk.ts'
import { serve } from '../workspace/src/server/server.ts'
import { tidyWorlds, world, type Any, type Put } from './big-world-kit.ts'

const real = Date.now, HOUR = 3_600_000
afterEach(() => { Date.now = real })
afterAll(tidyWorlds)
const F = (id: string, name: string, type = 'text') => ({ id, name, type })
const LONG = 'Số 12 ngõ 34 đường Nguyễn Trãi, Phường Thượng Đình, Quận Thanh Xuân, Hà Nội'
const TABLES = [
  { id: 'people', name: 'People', order: 1, fields: [F('name', 'Name'), F('phone', 'Phone', 'phone'), F('home', 'Địa chỉ'), F('stk', 'Số tài khoản'), F('note', 'Notes', 'long')] },
  { id: 'split', name: 'Split', order: 2, fields: [F('ma', 'Mã'), F('ho', 'Họ'), F('mid', 'Tên đệm'), F('name', 'Tên')] },
  { id: 'goods', name: 'Goods', order: 3, sell: { price: 'price' }, fields: [F('name', 'Name'), F('price', 'Price', 'money')] },
] as unknown as Table[]
const row = (id: string, table: string, values: Record<string, unknown>) => ({ id, table, order: 1, by: 'ann', at: 1, values }) as unknown as Row
const plainBox = (rows: Row[], more: Record<string, unknown[]> = {}) => { const all: Record<string, unknown[]> = { table: TABLES, row: rows, ...more }, none: unknown[] = []; return { all: (of: string) => all[of] ?? none, one: (of: string, id?: string) => (all[of] ?? none).find((one) => (one as { id: string }).id === id) } as unknown as Box }
/** How many of these came through. A code is drawn by lot and may have "222" in it: it is not looked at. */
const left = (text: string, all: string[]) => { const said = text.replace(/\[[A-Z]+_\w{4}\]/g, '#'); return all.filter((one) => said.includes(one)).length }

describe('as people write', () => {
  const box = plainBox([
    row('a', 'people', { name: 'Lê Ngọc Mai', phone: '0911222333', home: '12 Lê Lợi, Phường 3, Quận 1', stk: 'VCB 1012345678' }), row('b', 'people', { name: 'Tạ Kim Ngân', phone: '0903555019', home: '14 Harbour Street, Hamburg', stk: '9704 2292 1111' }),
    row('s1', 'split', { ma: 'K1', ho: 'Âu Dương', mid: 'Thị', name: 'Uyển' }), row('s2', 'split', { ma: 'K2', ho: 'Đặng', mid: 'Văn', name: 'Mai' }),
    row('g1', 'goods', { name: 'Ấm trà Hoa Sen', price: 4_900 }),
  ]), known = knownIn(box), hide = (text: string, how = {}) => String(new Masks().hide(text, known, how))
  it('an account number is no money, whatever letters stand before it', () => {
    for (const text of ['Số tài khoản: VCB 1012345678', 'TCB 1012345678', '1012345678 ACB', 'STK 1012345678', 'VND 1012345678', 'MBB 970422921111']) expect(left(hide(text), ['1012345678', '970422921111'])).toBe(0)
    for (const text of ['1.250.000 VND', 'EUR 40.00', '1,250.00 USD', '$1012', 'VND 250000000']) expect(hide(text)).toBe(text)
  })
  it('a family name in a column of its own', () => {
    expect(left(hide('address | Mã | Họ | Tên đệm | Tên\nrow/s1 | K1 | Âu Dương | Thị | Uyển\nrow/s2 | K2 | Đặng | Văn | Mai\nchị Âu Dương Thị Uyển, chị Uyển'), ['Âu Dương', 'Uyển', 'Đặng', 'Mai', '| Thị', '| Văn'])).toBe(0)
    for (const text of ['Thị trường tháng này', 'Văn phòng ở tầng 2 còn trống']) expect(hide(text)).toBe(text)
  })
  it('a number and a name with anything between their parts', () => {
    for (const text of ['911.222.333', 'SDT 911222333', '0911_222_333', '0911·222·333', '0911222333', '+84 911 222 333', 'anh_0911222333_1.jpg']) expect(left(hide(text), ['222', '0911', '911222333'])).toBe(0)
    for (const text of ['Lê_Ngọc_Mai.pdf', 'Hợp đồng Lê_Ngọc_Mai_2026.pdf', 'Ms.Mai gọi lại', 'Ms. Mai gọi lại', 'le_ngoc_mai.pdf']) expect(left(hide(text), ['Mai', 'Ngọc', 'ngoc'])).toBe(0)
    for (const text of ['911.222.334', 'mã 0911_222_334', 'IMG_20261224_101010.jpg']) expect(hide(text)).toBe(text)
  })
  it('a street with its number, without the rest of it', () => {
    for (const text of ['giao tới 12 Lê Lợi nhé', '12 lê lợi, chiều nay', 'to 14 Harbour Street today']) expect(left(hide(text), ['Lê Lợi', 'lê lợi', 'Harbour'])).toBe(0)
    for (const text of ['2 Hoa Sen', '12 ấm trà', '2 Ấm trà Hoa Sen', 'Phường 3']) expect(hide(text)).toBe(text)
  })
  it('leaves where the house itself is as it is', () => {
    const house = { id: 'house', name: 'Tiệm', head: '12 Lê Lợi, Phường 3, Quận 1', stores: [{ id: 'x', name: 'Hai', line: '14 Harbour Street, Hamburg' }] }, here = plainBox([], { house: [house] }), own = ownOf({ one: here.one, all: here.all } as never)
    expect(hide('Ghé 12 Lê Lợi hoặc 14 Harbour Street', { own })).toBe('Ghé 12 Lê Lợi hoặc 14 Harbour Street')
    expect(left(hide('Ghé 12 Lê Lợi'), ['Lê Lợi'])).toBe(1 - 1)
  })
  it('has both spellings of one name hidden by half of it', () => {
    for (const names of [['Kha Zương', 'Kha Zường'], ['Kha Zường', 'Kha Zương']]) expect(left(String(new Masks().hide('chị Zương gọi, chị Zường gọi', knownIn(plainBox(names.map((name, n) => row(`z${n}`, 'people', { name })))))), ['Zương', 'Zường'])).toBe(0)
  })
})

describe('what is told short', () => {
  const known = knownIn(plainBox([row('a', 'people', { name: 'Lê Ngọc Mai', phone: '0911222333', home: LONG })])), hide = (text: string) => String(new Masks().hide(text, known))
  it('is hidden first and cut afterwards, wherever the cut falls', () => {
    const text = `Gọi Lê Ngọc Mai theo số 0911 222 333, giao ở ${LONG}, sau đó quay về kho`
    for (let most = 1; most < text.length; most += 1) { const out = hide(`x ${later(text, most)} | y`); expect(left(out, ['Ngọc', 'Mai', '0911', '222', '333', 'Nguyễn', 'Trãi', 'Thượng', 'Xuân'])).toBe(0); expect(out).toMatch(/… \| y$/); expect(out).not.toMatch(/[\ue000-\uf8ff]/) }
    expect(hide(later('một hai ba bốn', 7))).toBe('một hai…'); expect(hide(later('một', 7))).toBe('một')
  })
  it('and what is kept short ends before a name or a number, never within', () => {
    const text = 'Gọi cho Lê Ngọc Mai theo số 0911 222 333 trước ba giờ chiều'
    for (let most = 1; most < text.length; most += 1) { const said = short(text, most); expect(said.length).toBeLessThanOrEqual(most + 1); const begun = ['Lê', '0911'].filter((one) => said.includes(one)).length, whole = ['Lê Ngọc Mai', '0911 222 333'].filter((one) => said.includes(one)).length; expect(begun).toBe(whole) }
    expect(atOnce(`a ${later('gọi số 0911 222 333 nhé', 14)} b`)).toBe('a gọi số… b')
  })
})

describe('the kept list', () => {
  const FOLK = { id: 'folk', name: 'Khách', fields: [F('name', 'Họ tên'), F('phone', 'Điện thoại', 'phone')] } as unknown as Any
  const cust = (id: string, name: string, phone = '0911222333'): Put => ['row', id, { id, table: 'folk', by: 'olga', at: 1, values: { name, phone } }]
  async function there(...first: Put[]) {
    const w = await world(3, 20), here = w.box as unknown as Box, leaves = new Set<Parameters<Box['leaving']>[0]>()
    const box = { one: here.one, all: here.all, leaving: (tell: Parameters<Box['leaving']>[0]) => { leaves.add(tell); return () => leaves.delete(tell) } } as unknown as Box
    const save = async (...puts: Put[]) => { const had = puts.map(([of, id]) => here.one(of, id)); await w.save(...puts); for (const [n, [of, , next]] of puts.entries()) if (had[n]) for (const tell of leaves) tell(of, had[n], next as never) }
    await save(['table', 'folk', FOLK], ...first)
    lend(box, keepBook({ box: here, disk: bookDisk(w.big, () => true) }))
    const door = await openDoor({ box, keep: w.keep, log: w.big.before }), ask = () => door.agent('bot', new Request('http://x/mcp', { method: 'POST', body: '{}' }))
    const tell = async (call: Awaited<ReturnType<typeof ask>>, text: string) => ((await (await call.told(Response.json({ jsonrpc: '2.0', id: 1, result: { content: [{ type: 'text', text }] } }))).json()) as { result: { content: { text: string }[] } }).result.content[0]!.text
    return { w, save, door, ask, tell, close: () => w.keep.close?.() }
  }
  it('has the halves of every spelling, whichever came first', async () => {
    for (const [a, z] of [['Kha Zương', 'Kha Zường'], ['Kha Zường', 'Kha Zương']] as const) {
      const one = await there(cust('h1', a), cust('h2', z, '0911222334')); expect(left(await one.tell(await one.ask(), 'chị Zương gọi, chị Zường gọi, anh Zường'), ['Zương', 'Zường'])).toBe(0); await one.close()
    }
  }, 60_000)
  it('hides whoever was removed up to a minute before the question', async () => {
    const one = await there(cust('h1', 'Kha Zuyaph')), now = real(); Date.now = () => now
    await one.save(['row', 'h1', null]); Date.now = () => now + 45_000
    expect(left(await one.tell(await one.ask(), 'Khách: Kha Zuyaph, 0911222333'), ['Zuyaph', '0911222333'])).toBe(0); await one.close()
  }, 60_000)
  it('takes half of a name that two people have for neither of them', async () => {
    const one = await there(cust('h1', 'Đinh Zuyaph'), cust('h2', 'Tạ Zuyaph', '0911222334')), call = await one.ask(); await one.save(['row', 'h2', null])
    const [whole, half] = (await one.tell(call, 'Đinh Zuyaph | chị Zuyaph')).split(' | ') as [string, string], code = /NAME_\w{4}/.exec(whole)![0]
    expect(half).toMatch(/^chị \[NAME_\w{4}\]$/); expect(half.includes(code)).toBe(false); await one.close()
  }, 60_000)
  it('keeps what somebody was called before for as long as they are on the list, and nothing of an erased one', async () => {
    const one = await there(cust('h1', 'Kha Zuyaph'), cust('h2', 'Tạ Kim Ngân', '0903555019')); await one.save(cust('h1', 'Khách 12', '0999000111')); await one.save(cust('h2', 'Khách 13', '0999000112'))
    const now = real(), note = 'Chị Kha Zuyaph giới thiệu, 0911 222 333', words = ['Zuyaph', '222']; Date.now = () => now + 3 * HOUR
    expect(left(await one.tell(await one.ask(), note), words)).toBe(0)
    // As after a start, when it is read out of the log.
    const again = await openDoor({ box: { one: one.w.box.one, all: one.w.box.all, leaving: () => () => {} } as never, keep: one.w.keep, log: one.w.big.before }), told = await (await again.agent('bot', new Request('http://x', { method: 'POST', body: '{}' }))).told(Response.json({ result: { content: [{ type: 'text', text: note }] } }))
    expect(left(await told.text(), words)).toBe(0)
    // Somebody who is taken off the list is nobody's old name either; under v13b's free-text masking an honorific phrase ("Chị Kha Zuyaph") stays masked too.
    await one.save(['row', 'h1', null]); Date.now = () => now + 6 * HOUR
    const said = await one.tell(await one.ask(), `${note}; Tạ Kim Ngân`); expect(left(said, ['Zuyaph'])).toBe(0); expect(left(said, ['Kim Ngân'])).toBe(0)
    expect(left(await one.tell(await one.ask(), 'Zuyaph; Tạ Kim Ngân'), ['Zuyaph'])).toBe(1); await one.close()
  }, 60_000)
  it('holds what an erased record said while an answer that began before is on its way, and then no more', async () => {
    const one = await there(cust('h1', 'Kha Zuyaph'), cust('h2', 'Tạ Kim Ngân', '0903555019')), now = real(); Date.now = () => now
    const slow = await one.ask(), were = saidBy('row', one.w.box.one('row', 'h1') as never, one.w.box as never)
    one.door.erase(['row/h1'], were, () => {}); await one.w.save(['row', 'h1', null]); expect(one.door.holds).toBe(1)
    const quick = await one.tell(await one.ask(), 'Khách: Kha Zuyaph'); expect(quick).not.toContain('Read it again'); expect(left(quick, ['Zuyaph'])).toBe(0)
    Date.now = () => now + 90_000; await one.tell(await one.ask(), 'x'); expect(one.door.holds).toBe(1)
    expect(left(await one.tell(slow, 'Khách: Kha Zuyaph, 0911222333'), ['Zuyaph', '0911222333'])).toBe(0); expect(one.door.holds).toBe(0); await one.close()
  }, 60_000)
})

describe('on the server', () => {
  const AT = 'http://team.test', person = (id: string, more = {}) => ({ id, name: id, role: '', team: '', email: `${id}@team.test`, access: 'member', ...more }), folders: string[] = []
  afterAll(() => { for (const one of folders) rmSync(one, { recursive: true, force: true }) })
  const NAMES = ['Khuê', 'Bảo', '0911222333', '1012345678', 'Nguyễn Trãi', 'Thượng Đình', 'Âu Dương', 'Uyển']
  async function open() {
    const folder = mkdtempSync(join(tmpdir(), 'told-')); folders.push(folder)
    const start = bare({ house: { id: 'house', name: 'Team', currency: 'VND', lang: 'en' }, me: person('ann', { access: 'owner' }) } as never) as object
    const rows = [row('r1', 'people', { name: 'Đinh Bảo Khuê', phone: '0911222333', home: LONG, stk: 'VCB 1012345678', note: '' }), row('r2', 'people', { name: 'Rosa Weberling', phone: '0987111333', note: 'Chị Đinh Bảo Khuê giới thiệu, gọi 0911 222 333' }), row('s1', 'split', { ma: 'K1', ho: 'Âu Dương', name: 'Uyển' })]
    const os = await serve({ keep: sqliteKeep(folder), first: () => ({ ...start, person: [person('ann', { access: 'owner' }), person('scout', { agent: true })], table: TABLES, row: rows }) as never, who: async (request: Request) => request.headers.get('x-who') ?? undefined, hands } as never)
    const send = (path: string, body: unknown) => os.fetch(new Request(`${AT}${path}`, { method: 'POST', headers: { 'x-who': 'ann', 'content-type': 'application/json', origin: AT, 'sec-fetch-site': 'same-origin' }, body: JSON.stringify(body) }), '10.0.0.1')
    const { key } = await (await send('/api/keys', { agent: 'scout', name: 'Desk' })).json() as { key: string }
    const call = async (name: string, args: object = {}) => { const all = await (await os.fetch(new Request(`${AT}/mcp`, { method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) }), '10.0.0.2')).json() as { result: { content: { text: string }[] } }, text = all.result.content.map((one) => one.text).join('\n'); return { text, leaks: left(text, NAMES) } }
    const set = async (id: string, values: object) => { const one = os.box.one('row', id)!; os.box.put('row', { ...one, values: { ...one.values, ...values } } as Row); await os.box.settled() }
    return { os, send, call, set }
  }
  it('tells no account number, no family name and no part of an address, in a list, in one, in a search', async () => {
    const { os, call } = await open()
    for (const [name, args] of [['rows', { table: 'People' }], ['open', { what: 'row/r1' }], ['find', { words: '1012345678' }], ['find', { words: 'Nguyễn Trãi' }], ['rows', { table: 'Split' }], ['open', { what: 'row/s1' }]] as const) { const { text, leaks } = await call(name, args); expect(leaks, name).toBe(0); expect(text, name).toMatch(/_\w{4}\]/) }
    await os.close()
  })
  it('tells the history of a long address without a part of it, and says in that itself who it was', async () => {
    const { os, call, set } = await open(); await set('r1', { home: `${LONG}, tầng 4` }); await set('r1', { home: '9 Trần Phú' })
    const { text, leaks } = await call('open', { what: 'row/r1' }); expect(text).toContain('What happened'); expect(leaks).toBe(0); expect(left(text, ['Trần Phú', 'Phường', 'Thanh Xuân'])).toBe(0)
    const was = os.box.one('row', 'r1')!, here = Object.create(os.box, { source: { value: { ...os.box.source, steps: async () => [{ id: 'c', of: 'row', item: 'r1', by: 'ann', at: 5, was, now: { ...was, values: { ...was.values, name: 'Khách 12' } } }] } } }) as Box
    const answer = await hands(new Request(AT, { method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'open', arguments: { what: 'row/r1' } } }) }), 'scout', here)
    // Whoever hides it is told by the answer itself: nothing else has to know the name any more.
    expect(toldIn(answer)?.known.names.some(({ name }) => name === 'Đinh Bảo Khuê')).toBe(true); await os.close()
  })
  it('says what a helper did with the name of today', async () => {
    const { os, call, set } = await open(), done = (await call('put_rows', { table: 'People', rows: [{ row: 'r1', values: { Notes: 'gọi lại' } }] })).text, deed = /deed\/[\w-]+/.exec(done)![0]
    await set('r1', { name: 'Khách Zuyaph' }); const real = Date.now, now = real(); Date.now = () => now + 3 * HOUR
    const { text, leaks } = await call('open', { what: deed }), stands = [...text.matchAll(/NAME_\w{4}/g)].map(([one]) => one), today = /# \[(NAME_\w{4})/.exec((await call('open', { what: 'row/r1' })).text)![1]
    expect(leaks).toBe(0); expect(stands.length).toBeGreaterThan(0); expect(stands.every((one) => one === today)).toBe(true); expect(text).not.toContain('Zuyaph'); await os.close()
  })
  it('says what a helper did with somebody who is gone for good, without the name, days or hours later', async () => {
    const { os, call } = await open(), now = real(), done = (await call('put_rows', { table: 'People', rows: [{ row: 'r1', values: { Notes: 'gọi lại' } }] })).text, deed = /deed\/[\w-]+/.exec(done)![0]
    os.box.drop('row', 'r1'); await os.box.settled(); Date.now = () => now + 3 * HOUR
    for (const [name, args] of [['open', { what: deed }], ['look', {}]] as const) { const { text, leaks } = await call(name, args); expect(text, name).toMatch(/_\w{4}\]/); expect(leaks, name).toBe(0) }
    await os.close()
  })
  it('hides the old name in another one\'s notes, hours after it was changed', async () => {
    const { os, call, set } = await open(); await set('r1', { name: 'Khách 12', phone: '0999000111', home: '', stk: '' }); const now = real(); Date.now = () => now + 3 * HOUR
    const { text, leaks } = await call('open', { what: 'row/r2' }); expect(text).toContain('giới thiệu'); expect(leaks).toBe(0); await os.close()
  })
  it('answers every helper right after somebody was erased, and keeps nothing of them', async () => {
    const { os, send, call } = await open(); const { is } = await (await os.fetch(new Request(`${AT}/api/forget?of=row&id=r1`, { headers: { 'x-who': 'ann' } }), '10.0.0.1')).json() as { is: string }; expect((await send('/api/forget', { of: 'row', id: 'r1', papers: 0, is })).status).toBe(200)
    for (const [name, args] of [['look', {}], ['rows', { table: 'People' }], ['open', { what: 'row/r2' }]] as const) { const { text, leaks } = await call(name, args); expect(text, name).not.toContain('Read it again'); expect(leaks, name).toBe(0) }
    await os.close()
  })
})

it('the newest orders give a seller no record or count for anybody else', async () => {
  const w = await world(26, 0)
  const sale = (id: string, by: string, at: number): Put => ['order', id, { ...w.makes.order(id), by, who: id, at, row: undefined, whose: undefined }]
  await w.save(['house', 'house', { ...w.box.one('house', 'house')!, places: [] }], sale('mine', 'p-sales', 1), sale('private', 'north', 2))
  const os = await serve({ keep: w.keep, first: () => { throw new Error('already here') }, who: () => 'p-sales' })
  try {
    const read = async (path: string) => {
      const response = await os.fetch(new Request('http://team.test/api/' + path))
      expect(response.status).toBe(200)
      return response.json()
    }
    const first = await read('newest')
    expect(first).toEqual({ installationId: expect.any(String), who: 'p-sales', orders: [{ id: 'mine', number: 'mine', who: 'mine', at: 1, lines: [{ words: 'x', count: 1 }] }] })
    // A tab opened before the update still gets complete counts for its own snapshot.
    expect(await read('boot?parts=1')).toMatchObject({ counts: { order: 1 } })
  } finally { await os.close?.() }
})
