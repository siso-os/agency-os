// origin: siso build. A customer group can be kept from the staff. Which files hang on such a customer is worked out once and shared (trade/hush.ts), and what
// one person gets is kept as well (server/small-kept.ts). Here a file is everybody's, on the real server, until the owner says whose it is: from then on nobody
// behind the wall gets its record, also who had it ready, and also where the thing it hangs on only names a talk or an invoice.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import type { Held } from '../workspace/src/base/model.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve } from '../workspace/src/server/server.ts'
import type { Written } from '../workspace/src/server/sql.ts'

const folder = mkdtempSync(join(tmpdir(), 'hush-kept-')), at = Date.now()
const many = <T,>(n: number, make: (at: number) => T) => Array.from({ length: n }, (_, one) => make(one))
const keep = sqliteKeep(folder)
let os: Awaited<ReturnType<typeof serve>>
beforeAll(async () => {
  const start = bare({ name: 'Made up', currency: 'VND' }, { id: 'olga', name: 'Olga' }), some = [0, 1, 2, 3, 4]
  const held = { ...start, house: [{ ...start.house![0]!, groups: [{ id: 'vip', name: 'VIP', hush: ['r-desk'] }] }],
    person: [...start.person!, ...['ann', 'bea'].map((id) => ({ ...start.person![0]!, id, name: id, access: 'member' }))],
    table: [...(start.table ?? []), { id: 'people', name: 'Customers', one: 'Customer', icon: 'Table2', order: 1, by: 'olga', at: 1, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }] }],
    row: ['c1', 'c2'].map((id) => ({ id, table: 'people', by: 'olga', at: 1, made: 1, body: [], values: { name: `Made-up ${id}` } })), buyer: [{ id: 'c1', group: 'vip', by: 'olga', at: 1 }],
    thread: some.map((n) => ({ id: `talk${n}`, way: 'email', who: 'Somebody', at: 2, state: 'open' })),
    turn: [0, 1].map((n) => ({ id: `said${n}`, thread: `talk${n}`, words: 'here', at: 2, files: [`pic${n}`], by: 'olga' })),
    bill: some.map((n) => ({ id: `b${n}`, number: `HD${n}`, way: 'out', who: 'A buyer', state: 'sent', sent: '2026-01-02', due: '2026-02-02', tax: '0', at: 2, by: 'olga', currency: 'VND', lines: [{ id: 'l', words: 'Fan', count: 1, price: 1000 }] })),
    case: [2, 3].map((n) => ({ id: `case${n}`, flow: 'none', name: 'A case', steps: [], made: 2, on: { of: 'bill', id: `b${n}` }, trail: [], by: 'olga', at: 2 })),
    hatch: [2, 3].map((n) => ({ id: `door${n}`, key: `k${n}`, who: 'Somebody', on: { of: 'case', id: `case${n}` }, until: '2099-01-01', by: 'olga', at: 2, came: [{ id: `pic${n}`, name: 'x', size: 1, type: 'image/jpeg', at: 2, said: { yes: true, by: 'olga', at: 3 } }] })),
    file: some.map((n) => ({ id: `pic${n}`, name: `made-up-${n}.jpg`, kind: 'image/jpeg', size: 1, by: 'olga', at: 2 })),
    order: many(3_000, (n) => ({ id: `o${n}`, ...(n === 7 ? { files: ['pic4'] } : {}), number: `DH${n}`, who: 'A buyer', by: 'olga', state: 'confirmed', at: at - n * 1000, steps: [], currency: 'VND', lines: [{ id: 'l', words: 'Fan', count: 1, price: 1000 }] })),
    payment: many(3_000, (n) => ({ id: `p${n}`, order: `o${n}`, dir: 'in', way: 'cash', for: 'part', amount: 10, currency: 'VND', by: 'olga', at: at - n * 1000 })) } as unknown as Record<string, { id: string }[]>
  let n = 0
  await keep.write(Object.entries(held).flatMap(([of, all]) => all.map((now) => ({ n: ++n, id: `c${n}`, of, item: now.id, by: 'olga', at: 1, was: null, now, whole: now }))) as unknown as Written[])
  os = await serve({ keep, first: () => ({}) as Held, who: (request) => request.headers.get('x-user') ?? '' })
  await keep.big!.ready()
}, 60_000)
afterAll(async () => { await (os as { close?: () => Promise<void> | void }).close?.(); rmSync(folder, { recursive: true, force: true }) })

const ask = async (who: string, path: string, changes?: object[]) => {
  const answer = await os.fetch(new Request(`http://hush.test/api${path}`, { method: changes ? 'POST' : 'GET', headers: { 'x-user': who, 'content-type': 'application/json', origin: 'http://hush.test' }, ...(changes ? { body: JSON.stringify({ changes }) } : {}) }))
  const text = await answer.text(); expect(answer.status, `${path}: ${text.slice(0, 200)}`).toBe(200); return text
}
const sees = async (who: string, n: number) => { const boot = JSON.parse(await ask(who, '/boot?parts=1')) as { parts: string }; return (await ask(who, `/parts?key=${encodeURIComponent(boot.parts)}`)).includes(`made-up-${n}.jpg`) }
const both = async (n: number) => [await sees('ann', n), await sees('bea', n)]
let puts = 0
const putTo = (of: 'thread' | 'bill' | 'order', item: string, row: string) => ask('olga', '/changes', [{ id: `put${++puts}`, of, item, by: 'olga', at: Date.now(), was: {}, now: { row } }])

it('a talk is put to a hidden customer: whoever got the shared answer ready-made loses its file too', async () => {
  // Two who open at the same time: one works the shared answer out, the other gets it.
  expect(await Promise.all([sees('ann', 0), sees('bea', 0)])).toEqual([true, true])
  await putTo('thread', 'talk0', 'c1')
  expect(await both(0)).toEqual([false, false])
  expect(await sees('olga', 0)).toBe(true)
  // And to somebody who is not hidden: it is there again.
  await putTo('thread', 'talk0', 'c2')
  expect(await both(0)).toEqual([true, true])
}, 60_000)

it('one who opens just before and just after', async () => {
  expect(await sees('ann', 1)).toBe(true); await putTo('thread', 'talk1', 'c1')
  expect(await sees('ann', 1)).toBe(false); expect(await both(1)).toEqual([false, false])
}, 60_000)

it('the same two steps away: handed in for a case, and the case is about an invoice, one of the large lists', async () => {
  expect(await Promise.all([sees('ann', 2), sees('bea', 2)])).toEqual([true, true])
  // Another invoice changes nothing for this one.
  await putTo('bill', 'b3', 'c2'); expect(await both(2)).toEqual([true, true])
  await putTo('bill', 'b2', 'c1'); expect(await both(2)).toEqual([false, false])
  expect(await both(3)).toEqual([true, true])
}, 60_000)

it('and where it hangs on an order: all orders were read for that, so any order counts', async () => {
  expect(await both(4)).toEqual([true, true])
  await putTo('order', 'o7', 'c1'); expect(await both(4)).toEqual([false, false])
}, 60_000)
