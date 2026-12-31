// origin: siso build. Whom to ring today: each reason by what is kept, one reason for one customer, and what a call changes. The cases
// are the ways such a list goes wrong: ringing twice for the same thing, ringing whoever asked for quiet, a promise nobody looks at again.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import type { Bill, Call, Held, Person, Role, Row, Table, Thread } from '../workspace/src/base/model.ts'
import { READ } from '../workspace/src/roles/things.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { sample } from '../workspace/src/sample.ts'
import { modulesFor } from '../workspace/src/all.tsx'
import { bringAsks } from '../workspace/src/asks-late.ts'
import { act } from '../workspace/src/hands/deeds.ts'
import { DOSE, everyDue, inSome, rang, rests, todayFor } from '../workspace/src/calls/who.ts'
import { opener, reason, short } from '../workspace/src/calls/say.ts'
import { refused } from '../workspace/src/people/refused.ts'
import { dayKey } from '../workspace/src/fields/values.ts'

beforeAll(async () => { setLocale('en'); await bringAsks() })
const DAY = 86_400_000, now = Date.now(), on = (days: number) => inSome(days, now)
const TABLE: Table = { id: 'c', name: 'Clients', one: 'Client', icon: 'Users', order: 1, views: [], by: 'ann', at: 1, fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'phone', name: 'Phone', type: 'phone' }, { id: 'who', name: 'Who', type: 'person' }, { id: 'stage', name: 'Stage', type: 'choice', options: [{ id: 'talk', label: 'Talking', tone: 'info' }, { id: 'yes', label: 'Customer', tone: 'ok' }] }] }
const person = (id: string, part: Partial<Person> = {}): Person => ({ id, name: id === 'ann' ? 'Ann Lee' : 'Bob Ray', role: '', team: '', email: '', access: 'member', ...part })
const client = (id: string, part: Partial<Row> = {}): Row => ({ id, table: 'c', order: 1, values: { name: id.toUpperCase(), phone: `+44 20 7946 01${id.length}0`, who: ['ann'], stage: 'yes' }, by: 'ann', at: now, made: 1, ...part })
const bill = (id: string, row: string, due: number, part: Partial<Bill> = {}): Bill => ({ id, way: 'in', number: id, who: row, row, lines: [{ id: 'l', words: 'Work', count: 1, price: 10_000 }], tax: '0', currency: 'EUR', sent: on(due - 14), due: on(due), state: 'sent', by: 'ann', at: 1, ...part })
const talk = (id: string, part: Partial<Thread>): Thread => ({ id, wire: 'web', who: { name: id }, state: 'waiting', read: {}, at: now, made: 1, ...part })
const open = (held: Held, me = 'ann') => { const box = new Box({ read: async () => ({}), write: async () => {} }, { house: [{ id: 'house', name: 'Quay', look: 'day', mode: 'light', currency: 'EUR', zone: 'UTC', lang: 'en', ground: '', places: [], me, hours: { days: [1, 2, 3, 4, 5, 6, 7], from: '00:00', until: '23:59', soon: 60 } }], person: [person('ann', { access: 'owner' }), person('bob')], table: [TABLE], ...held }); box.me = me; return box }
const why = (box: Box) => everyDue(box, now).map((one) => `${one.id} ${one.why}`)

describe('who is rung', () => {
  it('for one reason each, the heaviest, and is told what else there is', () => {
    const box = open({ row: [client('kay'), client('leo'), client('mia', { at: now - 20 * DAY, values: { name: 'Mia', phone: '+44 1', stage: 'talk' } })], bill: [bill('1', 'kay', -3), bill('2', 'kay', -9), bill('3', 'leo', 2)], thread: [talk('t', { row: 'kay', state: 'open', since: now - 5 * 3_600_000 })], turn: [{ id: 'u', thread: 't', way: 'in', by: '', at: now - 5 * 3_600_000, words: 'Is it ready?' }] })
    expect(why(box)).toEqual(['kay waits', 'mia still']); expect(everyDue(box, now)[0]).toMatchObject({ name: 'KAY', thing: 'Is it ready?', also: ['late'], whose: 'ann', phone: '+44 20 7946 0130' })
    box.patch('thread', 't', { state: 'done', since: undefined }); expect(why(box)).toEqual(['kay late', 'mia still']); const [late] = everyDue(box, now)
    expect(late).toMatchObject({ amount: 20_000, thing: '1, 2' }); expect(reason(late!, 'en', now)).toBe('2 invoices are late, the oldest by *9 days*. Together *€200*.'); expect(short(late!, 'vi', now)).toContain('trễ 9 ngày')
  })
  it('when they called off and asked for no other day', () => {
    const visit = { id: 'v', key: 'k', offer: 'o', day: 'd', thread: 't', name: 'Kay', start: now + DAY, end: now + DAY + 1, zone: 'UTC', state: 'off' as const, gone: 'them' as const, at: now - DAY }, box = open({ thread: [talk('t', {})], visit: [visit] })
    expect(why(box)).toEqual(['t off']); box.patch('visit', 'v', { gone: 'us' }); expect(why(box)).toEqual([]); box.patch('visit', 'v', { gone: 'them' }); box.put('visit', { ...visit, id: 'w', state: 'yes', gone: undefined, start: now + 5 * DAY }); expect(why(box)).toEqual([])
  })
  it('when they used to buy, by their own habit and not by ours', () => {
    const paid = (row: string, ...days: number[]) => days.map((day) => bill(`${row}${day}`, row, day + 14, { state: 'paid', sent: on(day) }))
    expect(why(open({ row: [client('kay'), client('leo'), client('mia')], bill: [...paid('kay', -160, -130, -100, -70), ...paid('leo', -90, -60, -30), ...paid('mia', -300, -70)] }))).toEqual(['kay quiet'])
  })
  it('not when they asked for quiet, unless they owe, and nobody who is thrown away', () => {
    const box = open({ row: [client('kay', { values: { name: 'Kay', phone: '+44 1', stage: 'talk' }, at: now - 30 * DAY }), client('leo', { bin: 1 })], bill: [bill('9', 'leo', -5)], thread: [talk('t', { row: 'kay', stop: 1, at: now - 30 * DAY })] })
    expect(why(box)).toEqual([]); box.put('bill', bill('1', 'kay', -1)); expect(why(box)).toEqual(['kay late'])
  })
  it('by whoever looks after them, and by anybody once that one is gone', () => {
    const box = open({ row: [client('kay')], bill: [bill('1', 'kay', -3)] }, 'bob'); expect(todayFor(box, 'bob', false, now).next).toEqual([]); expect(todayFor(box, 'bob', true, now).next).toHaveLength(1)
    box.patch('person', 'ann', { left: now }); expect(todayFor(box, 'bob', false, now).next).toHaveLength(1)
  })
})
describe('after a call', () => {
  const owed = () => open({ row: [client('kay')], bill: [bill('1', 'kay', -3)] })
  it('nobody rings for it again, until the day they named has passed', () => {
    const box = owed(), [kay] = everyDue(box, now); rang(box, kay!, 'spoke', { words: 'The money goes out on Friday.', again: on(3), word: true }); expect(why(box)).toEqual([])
    expect(box.all('remark').map((one) => one.words)).toEqual([expect.stringMatching(/^On the phone: The money goes out on Friday\. They said it is done by \w+/)])
    expect(everyDue(box, now + 4 * DAY)).toEqual([]); const later = now + 6 * DAY, [again] = everyDue(box, later); expect(again).toMatchObject({ why: 'word', amount: 10_000, last: { words: 'The money goes out on Friday.' } }); expect(reason(again!, 'en', later)).toMatch(/^They said it would be paid by .+\. \*€100\* is still open\.$/)
    box.patch('bill', '1', { state: 'paid', paid: dayKey(now) }); expect(everyDue(box, later)).toEqual([])
  })
  it('that nobody answered comes last, two hours on, and says how often', () => {
    const box = open({ row: [client('kay'), client('leo')], bill: [bill('1', 'kay', -9), bill('2', 'leo', -2)] }); expect(why(box)).toEqual(['kay late', 'leo late']); rang(box, everyDue(box, now)[0]!, 'missed')
    expect(everyDue(box, Date.now()).map((one) => one.id)).toEqual(['leo']); expect(todayFor(box).tries).toHaveLength(1); expect(everyDue(box, Date.now() + 2.1 * 3_600_000).map((one) => [one.id, one.missed])).toEqual([['leo', 0], ['kay', 1]]); expect(box.all('remark')).toEqual([])
  })
  it('"later" is for the whole customer, "not needed" for this reason only', () => {
    const box = open({ row: [client('kay', { at: now - 40 * DAY, values: { name: 'Kay', phone: '+44 1', stage: 'talk' } })], bill: [bill('1', 'kay', -3)] }); rang(box, everyDue(box, now)[0]!, 'later', { again: on(2) }); expect(why(box)).toEqual([])
    expect(everyDue(box, now + 2.5 * DAY)[0]).toMatchObject({ why: 'again', also: expect.arrayContaining(['late', 'still']) as string[] }); box.drop('call', box.all('call')[0]!.id); rang(box, everyDue(box, now)[0]!, 'skip'); expect(why(box)).toEqual(['kay still'])
    expect(rests(box.all('call'), 'late', now + 20 * DAY)).toBe(true); expect(rests(box.all('call'), 'late', now + 31 * DAY)).toBe(false)
  })
  it('the day has an end, and it moves by what is done', () => {
    const many = Array.from({ length: 13 }, (_, n) => `c${n}`), box = open({ row: many.map((id) => client(id)), bill: many.map((id, n) => bill(id, id, -2 - n)) }); expect(todayFor(box)).toMatchObject({ done: [], more: 13 - DOSE }); expect(todayFor(box).next).toHaveLength(DOSE)
    for (let n = 0; n < DOSE; n += 1) rang(box, todayFor(box).next[0]!, 'spoke'); const { next, done, more } = todayFor(box); expect([next.length, done.length, more]).toEqual([0, DOSE, 5]); expect(todayFor(box, box.me, false, Date.now(), DOSE * 2).next).toHaveLength(5)
  })
})
it('begins every call in both languages, by the name of whoever answers', () => {
  const box = new Box({ read: async () => ({}), write: async () => {} }, sample()); box.me = 'ines'; const { next } = todayFor(box, 'ines', true), house = box.one('house', 'house')!, me = box.one('person', 'ines')!
  expect(next.length).toBeGreaterThan(4); expect(new Set(next.map((one) => one.why)).size).toBeGreaterThan(3)
  for (const one of next) for (const lang of ['en', 'vi'] as const) for (const said of [reason(one, lang), short(one, lang), opener(one, me, { ...house, lang })]) { expect(said).not.toMatch(/undefined|NaN|Invalid/); expect(said.length).toBeGreaterThan(3) }
  expect(opener(next.find((one) => one.ask === 'Mei Chen')!, me, house)).toMatch(/^Hello Mei, this is Ines from Common\./)
  expect(modulesFor('en').find((one) => one.id === 'calls')!.waits!(box)).toBe(todayFor(box).next.length); expect(refused(box, [])).toBeUndefined()
})
describe('an agent', () => {
  it('reads whom to ring and why, and is told of it where it starts', () => {
    const box = new Box({ read: async () => ({}), write: async () => {} }, sample()), told = act(box, 'scout', 'open', { what: 'calls' }).text, first = todayFor(box, 'scout', true).next[0]!
    expect(told).toContain(`1. ${first.name}`); expect(told).not.toContain('*'); expect(told).toMatch(/\((row|thread)\/[\w.-]+\)/); expect(act(box, 'scout', 'look', {}).text).toContain(`## To ring today\n${first.name}`)
  })
})
describe('call visibility on the server', () => {
  const dirs: string[] = [], servers: Served[] = []
  afterEach(async () => { for (const os of servers.splice(0)) await os.close().catch(() => {}); for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true }) })
  it('hides calls for customers a role cannot see, while keeping calls for visible customers and threads', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'os-calls-sight-')); dirs.push(dir)
    const secret: Table = { ...TABLE, id: 'secret', name: 'VIP Clients' }
    const role: Role = { id: 'desk', name: 'Desk', icon: 'Users', order: 1, by: 'ann', at: 1, opens: ['tables'], parts: { customers: READ }, tables: { c: READ } }
    const calls: Call[] = [
      { id: 'c-hid', to: 'hid', name: 'Hidden VIP', why: 'late', how: 'spoke', words: 'Private debt details', by: 'ann', at: now },
      { id: 'c-vis', to: 'vis', name: 'Visible Client', why: 'late', how: 'spoke', words: 'Public follow-up', by: 'ann', at: now },
      { id: 'c-thr', to: 't-open', name: 'Chat Lead', why: 'waits', how: 'spoke', words: 'Replied on chat', by: 'ann', at: now },
    ]
    const first = (): Held => {
      const held = bare({ name: 'Quay', currency: 'EUR', zone: 'UTC' }, { id: 'ann', name: 'Ann' })
      return { ...held, person: [...held.person!, person('wes', { roles: ['desk'] })], role: [role], table: [TABLE, secret], row: [client('vis', { table: 'c' }), client('hid', { table: 'secret' })], thread: [talk('t-open', {})], call: calls }
    }
    const os = await serve({ keep: sqliteKeep(dir), first }); servers.push(os)
    const enter = async (who: string) => {
      const link = (await os.link(who)).split('/').at(-1)
      const res = await os.fetch(new Request('http://team.test/api/door', { method: 'POST', headers: { origin: 'http://team.test', 'content-type': 'application/json' }, body: JSON.stringify({ link }) }), '10.0.0.1')
      expect(res.status).toBe(200)
      return res.headers.get('set-cookie')!.split(';')[0]!
    }
    const get = (cookie: string, path: string) => os.fetch(new Request(`http://team.test${path}`, { headers: { cookie } }), '10.0.0.1')
    const wes = await enter('wes'), ann = await enter('ann')
    const wesAll = (await (await get(wes, '/api/all')).json() as { held: Held }).held.call?.map((one) => one.id) ?? []
    expect(wesAll).toEqual(['c-vis', 'c-thr'])
    const wesK = (await (await get(wes, '/api/k/call?limit=50')).json() as { rows: Call[] }).rows.map((one) => one.id)
    expect(wesK).toEqual(['c-thr', 'c-vis'])
    const annAll = (await (await get(ann, '/api/all')).json() as { held: Held }).held.call?.map((one) => one.id) ?? []
    expect(annAll).toEqual(['c-hid', 'c-vis', 'c-thr'])
  })
})
