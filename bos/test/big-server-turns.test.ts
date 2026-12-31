// origin: siso build. What the real server does in turns (server/turns.ts, server/wide-page.ts): a large page is read in bites and gives way to whoever saves,
// an erase never says "done" while the file is not clean, and the book of the money is begun at the start and not by the first person who opens.
import { DatabaseSync } from 'node:sqlite'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import type { Held } from '../workspace/src/base/model.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve } from '../workspace/src/server/server.ts'
import type { Written } from '../workspace/src/server/sql.ts'

const folder = mkdtempSync(join(tmpdir(), 'server-turns-')), at = Date.now()
const many = <T,>(n: number, make: (at: number) => T) => Array.from({ length: n }, (_, one) => make(one))
const keep = sqliteKeep(folder)
let os: Awaited<ReturnType<typeof serve>>
beforeAll(async () => {
  const start = bare({ name: 'Made up', currency: 'VND' }, { id: 'olga', name: 'Olga' })
  const held = { ...start, house: [{ ...start.house![0]! }],
    role: [{ id: 'seller', name: 'Seller', by: 'olga', at: 1, opens: ['orders'], parts: { orders: { sees: 'own', add: true } }, tables: { people: { sees: 'all' } } }],
    person: [...start.person!, ...['ann', 'bea'].map((id) => ({ ...start.person![0]!, id, name: id, access: 'member', ...(id === 'ann' ? { roles: ['seller'] } : {}) }))],
    table: [...(start.table ?? []), { id: 'people', name: 'Customers', one: 'Customer', icon: 'Table2', order: 1, by: 'olga', at: 1, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }] }],
    row: ['c1', 'c2'].map((id) => ({ id, table: 'people', by: 'olga', at: 1, made: 1, body: [], values: { name: `Made-up ${id}` } })),
    order: many(3_000, (n) => ({ id: `o${n}`, number: `DH${n}`, who: 'A buyer', by: 'olga', state: 'confirmed', at: at - n * 1000, steps: [], currency: 'VND', lines: [{ id: 'l', words: 'Fan', count: 1, price: 1000 }] })),
    payment: many(3_000, (n) => ({ id: `p${n}`, order: `o${n}`, dir: 'in', way: 'cash', for: 'part', amount: 10, currency: 'VND', by: 'olga', at: at - n * 1000 })) } as unknown as Record<string, { id: string }[]>
  let n = 0
  await keep.write(Object.entries(held).flatMap(([of, all]) => all.map((now) => ({ n: ++n, id: `c${n}`, of, item: now.id, by: 'olga', at: 1, was: null, now, whole: now }))) as unknown as Written[])
  os = await serve({ keep, first: () => ({}) as Held, who: (request) => request.headers.get('x-user') ?? '' })
  await keep.big!.ready()
}, 60_000)
afterAll(async () => { await (os as { close?: () => Promise<void> | void }).close?.(); rmSync(folder, { recursive: true, force: true }) })

const ask = async (who: string, path: string, changes?: object[]) => {
  const answer = await os.fetch(new Request(`http://turns.test/api${path}`, { method: changes ? 'POST' : 'GET', headers: { 'x-user': who, 'content-type': 'application/json', origin: 'http://turns.test' }, ...(changes ? { body: JSON.stringify({ changes }) } : {}) }))
  const text = await answer.text(); expect(answer.status, `${path}: ${text.slice(0, 200)}`).toBe(200); return text
}
const page = async (cursor: string | null, limit: number) => JSON.parse(await ask('olga', `/k/order?limit=${limit}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`)) as { rows: { id: string }[]; at: number; total: number; nextCursor: string | null }

it('the book of the money is begun before anybody opens', async () => {
  expect(os.overviewReady).toBeDefined(); await os.overviewReady
}, 30_000)

it('a large page has what the small ones have, and a save goes in between', async () => {
  const first = await page(null, 100), small: { id: string }[] = []
  for (let next = first.nextCursor; next && small.length < 2_000;) { const one = await page(next, 250); small.push(...one.rows); next = one.nextCursor }
  // Queue the save after the first read. On a fast core the entire page can finish before a 1 ms timer runs.
  const order: string[] = [], big = keep.big!, read = big.page.bind(big)
  const started = new Promise<void>((done) => {
    big.page = (kind, after, limit) => {
      const rows = read(kind, after, limit)
      big.page = read
      done()
      return rows
    }
  })
  const large = page(first.nextCursor, 2_000).then((one) => { order.push('page'); return one })
  await Promise.race([started, large])
  const save = ask('olga', '/changes', [{ id: 'in-between', of: 'order', item: 'o2500', by: 'olga', at: Date.now(), was: {}, now: { note: 'later' } }]).then(() => { order.push('save') })
  const [one] = await Promise.all([large, save])
  expect(order).toEqual(['save', 'page'])
  expect(one.rows).toEqual(small.slice(0, 2_000)); expect(one.total).toBe(first.total); expect(one.at).toBe(first.at)
  const after = await page(one.nextCursor, 2_000); expect(after.rows.length).toBe(3_000 - 2_100); expect(after.nextCursor).toBeNull()
}, 60_000)

const shown = async (id: string) => (await (await os.fetch(new Request(`http://turns.test/api/forget?of=row&id=${id}`, { headers: { 'x-user': 'olga' } }))).json() as { is: string }).is

it('an erase while another program reads the file: answered at once, gone for everybody, and it says that the file follows', async () => {
  const other = new DatabaseSync(join(folder, 'business.db')); other.exec('BEGIN'); other.prepare('SELECT COUNT(*) FROM items').get()
  const is = await shown('c2'), erase = () => os.fetch(new Request('http://turns.test/api/forget', { method: 'POST', headers: { 'x-user': 'olga', 'content-type': 'application/json', origin: 'http://turns.test' }, body: JSON.stringify({ of: 'row', id: 'c2', is }) }))
  const from = performance.now(), answer = await erase(), said = await answer.json() as { gone: number; later?: true }
  expect(answer.status).toBe(200); expect(said).toMatchObject({ stays: 1, later: true }); expect(performance.now() - from).toBeLessThan(2_000)
  expect((await keep.all()).held.row?.find((one) => one.id === 'c2')?.erased).toBe(true)
  other.exec('COMMIT'); other.close()
}, 60_000)

it('an erase while a seller has a page open: done for the owner, and the page is told to open anew', async () => {
  const ear = new AbortController(), line = await os.fetch(new Request(`http://turns.test/api/follow?paged=1&tab=one&from=${(await page(null, 1)).at}`, { headers: { 'x-user': 'ann' }, signal: ear.signal }))
  expect(line.status).toBe(200); const reader = line.body!.getReader(); let heard = ''
  const reads = (async () => { for (;;) { const { value, done } = await reader.read(); if (done) return; heard += new TextDecoder().decode(value) } })().catch(() => undefined)
  const answer = await os.fetch(new Request('http://turns.test/api/forget', { method: 'POST', headers: { 'x-user': 'olga', 'content-type': 'application/json', origin: 'http://turns.test' }, body: JSON.stringify({ of: 'row', id: 'c1', is: await shown('c1') }) }))
  expect(answer.status, await answer.text()).toBe(200)
  for (let n = 0; n < 40 && !heard.includes('reset'); n += 1) await new Promise((done) => setTimeout(done, 50))
  ear.abort(); await reader.cancel().catch(() => undefined); await reads
  expect(heard).toContain('reset')
}, 60_000)
