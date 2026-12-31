// Somebody leaves while an answer is on its way: it is written with their name in it, and by the time names are hidden nobody knows them. And one person in
// two spellings, and whoever was called something else on an earlier day. Everybody here is made up, and a failure says how many and never whom.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import type { Box } from '../workspace/src/base/box.ts'
import type { Kind } from '../workspace/src/base/model.ts'
import { hands } from '../workspace/src/hands/mcp.ts'
import { knownIn } from '../workspace/src/masks/book.ts'
import { openDoor } from '../workspace/src/masks/door.ts'
import { keepBook, lend } from '../workspace/src/masks/kept.ts'
import { Masks } from '../workspace/src/masks/mask.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { bookDisk } from '../workspace/src/server/names-disk.ts'
import { serve } from '../workspace/src/server/server.ts'
import { tidyWorlds, world, type Any, type Put } from './big-world-kit.ts'

afterAll(tidyWorlds)
const NAME = 'Đinh Bảo Khuê', TEL = '0911222333'
const FOLK = { id: 'folk', name: 'Khách', fields: [{ id: 'name', name: 'Họ tên', type: 'text' }, { id: 'phone', name: 'Điện thoại', type: 'phone' }, { id: 'stk', name: 'Số tài khoản', type: 'text' }] } as unknown as Any
const cust = (name = NAME, phone = TEL, more = {}): Put => ['row', 'cust', { id: 'cust', table: 'folk', by: 'olga', at: 1, values: { name, phone, ...more } }], GONE: Put = ['row', 'cust', null], RENAMED = cust('Khách 12', '0999000111')
const answer = () => Response.json({ jsonrpc: '2.0', id: 1, result: { content: [{ type: 'text', text: `Khách: ${NAME}, ${TEL}` }] } }), ask = () => new Request('http://x/mcp', { method: 'POST', body: '{}' })
const wait = (ms: number) => new Promise<void>((done) => { setTimeout(done, ms) })
async function there(seed: number, many: number, { short = 30_000 } = {}) {
  const w = await world(seed, many), here = w.box as unknown as Box, held = { at: true }, leaves = new Set<Parameters<Box['leaving']>[0]>()
  const box = { one: here.one, all: here.all, leaving: (tell: Parameters<Box['leaving']>[0]) => { leaves.add(tell); return () => leaves.delete(tell) } } as unknown as Box
  const save = async (...puts: Put[]) => { const had = puts.map(([of, id]) => here.one(of, id)); await w.save(...puts); for (const [n, [of, , next]] of puts.entries()) if (had[n]) for (const tell of leaves) tell(of, had[n], next as never) }
  await save(['table', 'folk', FOLK], cust())
  const book = keepBook({ box: here, disk: bookDisk(w.big, () => held.at), wait: short }); lend(box, book)
  return { save, held, book, box, leaves, close: () => w.keep.close?.(), door: await openDoor({ box, keep: w.keep }) }
}
const through = (text: string) => Number(text.includes(NAME)) + Number(text.includes(TEL))

describe('somebody who leaves while an answer is on its way', () => {
  it.each([900, 6_000])('is hidden while the list is made, of %i', async (many) => {
    let told = 0
    for (const put of [GONE, RENAMED]) for (const after of [0, 5, 20]) {
      const one = await there(1, many), call = await one.door.agent('bot', ask()), going = call.told(answer()).then((each) => each.text())
      await wait(after); await one.save(put); told += through(await going); await one.close()
    }
    expect(told).toBe(0)
  }, 100_000)
  it('is hidden while their removal is being saved, and when that takes too long', async () => {
    for (const short of [30_000, 100]) {
      const one = await there(2, 100, { short }); await one.book.ready()
      const call = await one.door.agent('bot', ask()); one.held.at = false
      const going = call.told(answer()).then((each) => each.text()); await wait(3); await one.save(GONE); if (short > 100) one.held.at = true
      expect(through(await going)).toBe(0); await one.close()
    }
  }, 60_000)
  it('is hidden when they left between the tool and the hiding, or came and went', async () => {
    const one = await there(3, 50); await one.book.ready()
    await one.save(GONE); const call = await one.door.agent('bot', ask()); await one.save(cust()); await one.save(RENAMED)
    expect(through(await (await call.told(answer())).text())).toBe(0)
    // One who does not come out of the past any more is as anybody else.
    const later = Date.now; Date.now = () => later() + 3_600_000
    try { const next = await one.door.agent('bot', ask()); expect(await (await next.told(Response.json({ result: { content: [{ type: 'text', text: 'Khách 12 | Bàn trà' }] } }))).text()).toContain('Bàn trà') } finally { Date.now = later }
    await one.close()
  }, 60_000)
  it('takes their account number with them, for an app, in a house that lets numbers out', async () => {
    const one = await there(4, 50); await one.door.set({ open: ['number'] }); await one.save(cust(NAME, TEL, { stk: '1234 5678 9012' })); await one.book.ready()
    const call = await one.door.agent('app', ask(), true); await one.save(GONE)
    expect(await (await call.told(Response.json({ result: { content: [{ type: 'text', text: 'Ref 123456789012' }] } }))).text()).not.toContain('123456789012'); await one.close()
  }, 60_000)
  it('tells nothing when it cannot be said who left', async () => {
    const one = await there(5, 50); await one.book.ready(); const call = await one.door.agent('bot', ask())
    for (const tell of one.leaves) tell('row', undefined, null)
    const said = await (await call.told(answer())).text(); expect(through(said)).toBe(0); expect(said).toContain('Read it again'); await one.close()
  }, 60_000)
  it('and a column that stops being one of names', async () => {
    const one = await there(6, 50); await one.book.ready(); const call = await one.door.agent('bot', ask())
    await one.save(['table', 'folk', { ...FOLK, fields: [{ id: 'name', name: 'Mô tả', type: 'long' }] } as Any])
    expect(through(await (await call.told(answer())).text())).toBe(0); await one.close()
  }, 60_000)
  it('and a column that was something else for a moment while the list was made', async () => {
    const other = { ...FOLK, fields: (FOLK as unknown as { fields: { id: string; name: string }[] }).fields.map((one) => (one.id === 'stk' ? { ...one, name: 'Ghi chú' } : one)) }
    const w = await world(7, 50), here = w.box as unknown as Box; await w.save(['table', 'folk', FOLK], cust(NAME, TEL, { stk: '40-88-1' }))
    // Changed back before anybody looks at all the tables again: only who asks for the one meets it.
    let between = true; const box = { all: here.all, one: (of: Kind, id: string) => (between && of === 'table' && id === 'folk' ? other : here.one(of, id)) } as unknown as Box
    const book = keepBook({ box, disk: bookDisk(w.big, () => true) }); await book.ready(); between = false
    expect(book.known()?.some((all) => all.numbers.has('40881'))).toBe(true); await w.keep.close?.()
  }, 60_000)
  it('costs nothing to wait for a server that never comes to rest', async () => {
    const one = await there(7, 10, { short: 1_500 }); one.held.at = false
    const from = process.cpuUsage(); await one.book.ready(); const { user, system } = process.cpuUsage(from)
    expect((user + system) / 1_000).toBeLessThan(600); await one.close()
  }, 60_000)
})

describe('one person in two spellings', () => {
  it('has the parts of every one hidden, whichever came first, and after an undo', async () => {
    let left = 0
    for (const kind of ['visit', 'row'] as Kind[]) for (const asked of [false, true]) {
      const one = await there(8, 10), as = (id: string, name: string): Put => [kind, id, kind === 'row' ? { id, table: 'folk', by: 'olga', at: 1, values: { name } } : { id, name }]
      await one.save(as('a1', 'Đỗ Thuý'), as('a2', 'Đỗ Thúy'), as('b1', 'Phạm Quốc Đạt'), as('b2', 'Pham Quoc Dat')); await one.book.ready(); knownIn(one.box)
      const look = () => { const known = knownIn(one.box); for (const text of ['Thuý', 'Thúy', 'Phạm', 'Pham', 'Đạt', 'Đỗ']) left += Number(String(new Masks().hide(`Chị ${text}`, known)).includes(text)) }
      look(); await one.save([kind, 'a1', null], [kind, 'b1', null]); if (asked) knownIn(one.box); await one.save(as('a1', 'Đỗ Thuý'), as('b1', 'Phạm Quốc Đạt')); look(); await one.close()
    }
    expect(left).toBe(0)
  }, 60_000)
})

describe('on the server', () => {
  const AT = 'http://team.test', F = (id: string, name: string, type = 'text') => ({ id, name, type }), person = (id: string, more = {}) => ({ id, name: id, role: '', team: '', email: `${id}@team.test`, access: 'member', ...more })
  const NAMES = ['Đinh Bảo Khuê', 'Tạ Kim Ngân', 'Lý Gia Hân', '0987111222', '0903555019', '0987111333'], row = (id: string, name: string, phone: string) => ({ id, table: 'people', order: 1, by: 'ann', at: 1, values: { name, phone, note: '' } })
  async function open() {
    const folder = mkdtempSync(join(tmpdir(), 'gone-')), start = bare({ house: { id: 'house', name: 'Team', currency: 'VND', lang: 'en' }, me: person('ann', { access: 'owner' }) } as never) as object
    const os = await serve({ keep: sqliteKeep(folder), first: () => ({ ...start, person: [person('ann', { access: 'owner' }), person('scout', { agent: true, may: { delete: 'alone' } })], table: [{ id: 'people', name: 'People', order: 1, fields: [F('name', 'Name'), F('phone', 'Phone', 'phone'), F('note', 'Notes', 'long')] }], row: [row('r1', NAMES[0]!, NAMES[3]!), row('r2', NAMES[1]!, NAMES[4]!), row('r3', NAMES[2]!, NAMES[5]!)] }) as never, who: async (request: Request) => request.headers.get('x-who') ?? undefined, hands } as never)
    const send = (path: string, body: unknown) => os.fetch(new Request(`${AT}${path}`, { method: 'POST', headers: { 'x-who': 'ann', 'content-type': 'application/json', origin: AT, 'sec-fetch-site': 'same-origin' }, body: JSON.stringify(body) }))
    const { key } = await (await send('/api/keys', { agent: 'scout', name: 'Desk' })).json() as { key: string }
    const call = async (name: string, args: object) => { const all = await (await os.fetch(new Request(`${AT}/mcp`, { method: 'POST', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) }), '10.0.0.2')).json() as { result: { isError?: boolean; content: { text: string }[] } }; return { text: all.result.content.map((one) => one.text).join('\n'), wrong: !!all.result.isError, leaks: NAMES.filter((one) => all.result.content.some(({ text }) => text.includes(one))).length } }
    return { os, call, close: async () => { await os.close(); rmSync(folder, { recursive: true, force: true }) } }
  }
  it('tells what happened to a customer without who they were', async () => {
    const { os, call, close } = await open()
    os.box.put('row', { ...os.box.one('row', 'r1')!, values: { name: 'Khách 12', phone: '0999000111', note: '' } } as never); await os.box.settled()
    const { text, leaks } = await call('open', { what: 'row/r1' }); expect(text).toContain('What happened'); expect(text).toMatch(/from \[NAME_\w{4}\]/); expect(leaks).toBe(0); await close()
  })
  it('tells how a list stood before somebody was renamed and another removed', async () => {
    const { os, call, close } = await open(), at = Date.now(), real = Date.now
    try {
      Date.now = () => real() + 7_200_000
      os.box.put('row', { ...os.box.one('row', 'r1')!, values: { name: 'Khách 12', phone: '0999000111', note: '' } } as never); os.box.drop('row', 'r2'); await os.box.settled()
      Date.now = () => real() + 14_400_000
      const { text, leaks, wrong } = await call('rows', { table: 'People', as_of: new Date(at + 3_600_000).toISOString() })
      expect(wrong, text.slice(0, 200)).toBe(false); expect(text).toContain('row/r2'); expect(text).not.toContain('Khách 12'); expect(leaks).toBe(0)
    } finally { Date.now = real }
    await close()
  })
  it('tells an agent that removed a customer itself no name', async () => {
    const { os, call, close } = await open()
    const gone = await call('remove', { what: ['row/r3'] }); expect(gone.wrong, gone.text).toBe(false); expect((os.box.one('row', 'r3') as { bin?: number } | undefined)?.bin).toBeGreaterThan(0); expect(gone.leaks).toBe(0)
    const back = await call('undo', {}); expect(back.leaks).toBe(0); await close()
  })
})
