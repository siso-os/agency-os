// The real server yields between pages, and rejects a changed target before writing.
import { cpSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import type { Held } from '../workspace/src/base/model.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve } from '../workspace/src/server/server.ts'
import type { Written } from '../workspace/src/server/sql.ts'

const place = mkdtempSync(join(tmpdir(), 'erase-bites-')), first = join(place, 'first'), many = <T,>(n: number, make: (at: number) => T) => Array.from({ length: n }, (_, one) => make(one))
const NAME = 'Zenobia Quill', PHONE = '0912 345 678', MAIL = 'zenobia@quill.test', T = Date.now() - 1e7
afterAll(() => { rmSync(place, { recursive: true, force: true }) })
const order = (id: string, more: object = {}) => ({ id, number: id.toUpperCase(), who: 'A buyer', by: 'olga', state: 'confirmed', at: T, steps: [], currency: 'VND', lines: [{ id: 'l', words: 'Fan', count: 1, price: 1000 }], ...more })
const person = (id: string, n: string, p: string, e = '') => ({ id, table: 'people', by: 'olga', at: 1, made: 1, body: [], values: { n, p, e } })
const message = (id: string, words: string) => ({ id, room: 'hall', by: 'olga', at: T, words, marks: {} })
beforeAll(async () => {
  const start = bare({ name: 'Made up', currency: 'VND' }, { id: 'olga', name: 'Olga' }), keep = sqliteKeep(first), fields = [['n', 'Name', 'text'], ['p', 'Phone', 'phone'], ['e', 'Email', 'email']].map(([id, name, type]) => ({ id, name, type }))
  const held = { ...start, house: [{ ...start.house![0]! }], table: [...(start.table ?? []), { id: 'people', name: 'Customers', one: 'Customer', icon: 'Table2', order: 1, by: 'olga', at: 1, views: [], fields }],
    room: [...(start.room ?? []), { id: 'hall', name: 'Hall', kind: 'room', people: ['olga'], order: 9 }],
    row: [person('them', NAME, PHONE, MAIL), person('zen', 'Zenobia Other', '0987 111 222'), ...many(300, (n) => person(`p${n}`, `Made-up ${n}`, `0900 ${100_000 + n}`))],
    thread: [{ id: 't1', way: 'whatsapp', who: { name: NAME, phone: '+84912345678' }, row: 'them', state: 'open', at: T }, { id: 't2', way: 'whatsapp', who: { name: 'Made-up 1', phone: '0900100001' }, state: 'open', at: T }],
    turn: [{ id: 'u1', thread: 't1', from: 'them', at: T, words: 'My own words' }, { id: 'u2', thread: 't2', from: 'them', at: T, words: `Ask ${NAME}` }],
    message: [message('m1', `${NAME.toUpperCase()} rang from (+84) 912.345.678`), message('m2', 'Zenobia rang'), ...many(200, (n) => message(`n${n}`, 'Nothing about anybody'))],
    order: [order('theirs', { row: 'them', who: NAME }), ...many(30_000, (n) => order(`o${n}`))], bill: [{ ...order('b1', { row: 'them', who: NAME, email: MAIL, order: 'theirs' }), state: 'sent', due: 1 }],
    payment: [{ id: 'paid', order: 'theirs', dir: 'in', way: 'cash', for: 'part', amount: 10, currency: 'VND', by: 'olga', at: T, note: `from ${NAME}` }] } as unknown as Record<string, { id: string }[]>
  let n = 0; await keep.write(Object.entries(held).flatMap(([of, all]) => all.map((now) => ({ n: ++n, id: `c${n}`, of, item: now.id, by: 'olga', at: 1, was: null, now, whole: now }))) as unknown as Written[])
  await keep.close()
}, 60_000)

type Edit = { of: string; item: string; was: object | null; now: object | null }
const shown = async (os: { fetch(request: Request): Promise<Response> }) => (await (await os.fetch(new Request('http://erase.test/api/forget?of=row&id=them'))).json() as { is: string }).is
const open = async (name: string, bites: boolean) => {
  const folder = join(place, name); cpSync(first, folder, { recursive: true }); const keep = sqliteKeep(folder), seen = { ready: 0, not: 0 }; let yes = false; let begun!: () => void; const going = new Promise<void>((done) => { begun = done })
  const os = await serve({ keep: { ...keep, ready: bites ? function* (how, only) { const steps = keep.ready!(how, only); if (!yes) return yield* steps; seen.ready += 1; for (let n = 0; ; n += 1) { const one = steps.next(); if (one.done) return one.value; if (n === 2_000) begun(); yield } } : undefined, still: (how, ready) => { const good = keep.still!(how, ready); if (!good) seen.not += 1; return good } }, first: () => ({}) as Held, who: () => 'olga' }) as Awaited<ReturnType<typeof serve>> & { close(): Promise<void> }
  await keep.big!.ready()
  const post = (path: string, body: object) => os.fetch(new Request(`http://erase.test/api${path}`, { method: 'POST', headers: { 'content-type': 'application/json', origin: 'http://erase.test' }, body: JSON.stringify(body) }))
  let n = name === 'busy' ? 0 : 5; const save = async (edits: Edit[]) => { for (const one of edits) { const answer = await post('/changes', { changes: [{ ...one, id: `s${n += 1}`, by: 'olga', at: T + n }] }); expect(answer.status, await answer.clone().text()).toBe(200) } }
  return { os, keep, seen, going, save, folder, /** What goes is read first, as the window does it; only the erase itself is counted. */
    erase: async () => { const is = await shown(os); yes = true; return post('/forget', { of: 'row', id: 'them', papers: 0, is }) } }
}
it('five unrelated saves finish during an erase of a shop with 30,000 orders', async () => {
  const a = await open('busy', true), erase = a.erase()
  await a.going
  await Promise.all(Array.from({ length: 5 }, (_, n) => a.save([{ of: 'message', item: 'new' + n, was: null, now: message('new' + n, NAME) }])))
  expect((await erase).status).toBe(200)
  expect((await a.keep.all()).held.message!.filter(m => m.id.startsWith('new'))).toHaveLength(5)
  expect((await a.keep.checkLog()).ok).toBe(true)
  await a.os.close()
}, 60_000)

it('a new linked order during preparation needs another preview', async () => {
  const a = await open('changed', true), erase = a.erase()
  await a.going
  await a.save([{ of: 'order', item: 'new', was: null, now: order('new', { row: 'them', who: NAME }) }])
  expect((await erase).status).toBe(409)
  expect(a.os.box.one('row', 'them')?.values.n).toBe(NAME)
  await a.os.close()
}, 60_000)
