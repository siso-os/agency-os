// The morning line on the real server: sums only and no name, a sum that failed says so, once a day, off until switched on, by the one way out.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { configureRegion, setLocale } from '@siso-blocks/ui'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import type { Box } from '../workspace/src/base/box.ts'
import { worldOf } from '../workspace/src/base/browser.ts'
import type { Bill, Held, House, Order, Person, Room } from '../workspace/src/base/model.ts'
import { dayAfter, dayIn, fromWall, wallOf } from '../workspace/src/calendar/times.ts'
import { dueOn, morningOf, roomsFor, sayMorning, SUMS, wordsOf } from '../workspace/src/daily/morning.ts'
import { sendMorning } from '../workspace/src/server/due.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import type { Post } from '../workspace/src/server/send.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { asSeen } from '../workspace/src/server/sight.ts'

const ZONE = 'Asia/Tokyo'
beforeEach(() => { setLocale('en'); configureRegion({ currency: 'GBP', timeZone: ZONE }) })
const folders: string[] = [], opened: Served[] = []
afterEach(async () => { for (const os of opened.splice(0)) await os.close().catch(() => {}); for (const one of folders.splice(0)) rmSync(one, { recursive: true, force: true }) })
const DAY = '2026-03-10', at = (day: string, hour: number, minute = 0) => fromWall(wallOf(day), ZONE) + (hour * 60 + minute) * 60_000, NOW = at(DAY, 7, 30)
const PERSON = (id: string, part: Partial<Person> = {}): Person => ({ id, name: id[0]!.toUpperCase() + id.slice(1), role: '', team: '', email: `${id}@team.test`, access: 'member', ...part })
const ORDER = (n: number, when: number, price: number, currency = 'GBP'): Order => ({ id: `o${n}`, number: `${n}`, who: 'Zelda Quay', lines: [{ id: 'l', words: 'Tea', count: 1, price }], tax: '0', currency, state: 'confirmed', by: 'bob', at: when, steps: [{ to: 'confirmed', at: when, by: 'bob' }] }) as unknown as Order
const BILL = (id: string, way: Bill['way'], price: number, due: string, part: Partial<Bill> = {}): Bill => ({ id, way, number: id, who: 'Zelda Quay', lines: [{ id: 'l', words: 'Work', count: 1, price }], tax: '0', currency: 'GBP', sent: '2026-01-01', due, state: 'sent', by: 'ann', at: 1, ...part })
const ROOM = (id: string, people: string[]): Room => ({ id, name: id, kind: 'room', people, order: 1, read: {} })
function held(morning?: House['morning']): Held {
  const base = bare({ name: 'Team', currency: 'GBP' }, { id: 'ann', name: 'Ann' })
  return { ...base, house: base.house!.map((one) => ({ ...one, lang: 'en' as const, zone: ZONE, ...(morning ? { morning } : {}) })), person: [...base.person!, PERSON('bob', { boss: 'ann' }), PERSON('gus', { access: 'guest' })],
    order: [ORDER(1, at(dayAfter(DAY, -1), 0, 5), 1000), ORDER(2, at(dayAfter(DAY, -1), 23, 55), 250), ORDER(3, at(DAY, 0, 5), 9999), ORDER(4, at(dayAfter(DAY, -2), 23, 55), 9999), ORDER(5, at(dayAfter(DAY, -1), 9), 9999, 'USD')],
    bill: [BILL('in-late', 'in', 700, '2026-03-09'), BILL('in-today', 'in', 300, DAY), BILL('out-late', 'out', 450, '2026-03-01'), BILL('out-asks', 'out', 80, '2026-04-01', { by: 'bob' })],
    room: [...(base.room ?? []), ROOM('office', ['ann', 'bob']), ROOM('mixed', ['ann', 'gus'])] }
}
const boxOf = (all: Held) => ({ ...worldOf(all), me: 'ann' }) as Box
const SET = { on: true, at: 450, room: 'office', by: 'ann' }

describe('the sums', () => {
  it('are of yesterday on the clock of the house, and only in its own money', () => {
    expect(morningOf(boxOf(held()), NOW)).toEqual([{ is: 'sold', cents: 1250, many: 2 }, { is: 'late', cents: 700, many: 1 }, { is: 'bills', cents: 450, many: 1 }, { is: 'waits', many: 1 }])
  })
  it('name nobody', () => {
    const words = wordsOf(morningOf(boxOf(held()), NOW), 'GBP', 'en')
    expect(words).toBe('Sold yesterday, after returns: £12.50 · 2 orders\nCustomers owe, late: £7 · 1 invoice\nWe owe, late: £4.50 · 1 bill\nWaits for a yes: 1 thing')
    expect(words).not.toMatch(/Zelda|Quay|Ann|Bob/)
  })
  it('one that failed says it is missing and the others still go', () => {
    const lines = morningOf(boxOf(held()), NOW, { ...SUMS, late: () => { throw new Error('Zelda Quay') }, bills: () => ({ cents: NaN }) })
    expect(wordsOf(lines, 'GBP', 'en').split('\n')).toEqual(['Sold yesterday, after returns: £12.50 · 2 orders', 'Customers owe, late: could not be counted today', 'We owe, late: could not be counted today', 'Waits for a yes: 1 thing'])
    expect(wordsOf(lines, 'GBP', 'vi')).toContain('hôm nay chưa tính được')
  })
})
describe('when and where', () => {
  it('nothing goes until it is switched on, before its time, twice in a day, or hours late', () => {
    expect(dueOn(boxOf(held()), NOW)).toBeUndefined(); expect(dueOn(boxOf(held({ ...SET, on: false })), NOW)).toBeUndefined()
    const box = boxOf(held(SET))
    expect(dueOn(box, NOW - 60_000)).toBeUndefined(); expect(dueOn(box, NOW)).toBe(DAY); expect(dueOn(box, NOW + 4 * 3_600_000)).toBeUndefined()
    expect(dueOn(boxOf(held({ ...SET, last: DAY })), NOW)).toBeUndefined()
  })
  it('a room with somebody from outside in it is none of ours', () => { expect(roomsFor(boxOf(held())).map((one) => one.id)).toContain('office'); expect(roomsFor(boxOf(held())).map((one) => one.id)).not.toContain('mixed') })
  it('goes by mail and Telegram by the one way out, once a day each', async () => {
    const all: Post[] = [], send = { add: async (one: Post) => { all.push(one); return { id: one.once } } } as unknown as Parameters<typeof sendMorning>[1]
    await sendMorning(boxOf(held(SET)), send, { words: 'Sold yesterday: nothing', set: { ...SET, email: 'office@team.test', telegram: true }, by: 'ann', day: DAY, now: NOW, address: 'https://os.team.test' })
    expect(all).toMatchObject([{ way: 'email', to: 'office@team.test', once: `morning.${DAY}.email`, head: 'Team: This morning', kind: 'morning' }, { way: 'telegram', to: 'team', once: `morning.${DAY}.telegram`, kind: 'morning' }])
  })
  it('only an owner reads where it goes', () => { const box = boxOf(held({ ...SET, email: 'office@team.test' })), house = box.one('house', 'house')!; expect(asSeen(box, 'ann', 'house', house).morning?.email).toBe('office@team.test'); expect(asSeen(box, 'bob', 'house', house)).not.toHaveProperty('morning') })
  it('the server says it in the room by itself, one time', async () => {
    const data = mkdtempSync(join(tmpdir(), 'os-morning-')); folders.push(data)
    const now = Date.now(), minutes = Math.floor(((now + 9 * 3_600_000) % 86_400_000) / 60_000)
    const os = await serve({ keep: sqliteKeep(data), first: () => held({ ...SET, at: minutes }) }); opened.push(os)
    const day = dayIn(now, ZONE)
    for (let n = 0; n < 60 && !os.box.one('message', `morning ${day}`); n += 1) await new Promise((done) => setTimeout(done, 100))
    expect(os.box.one('message', `morning ${day}`)).toMatchObject({ room: 'office', by: 'ann' }); expect(os.box.one('house', 'house')?.morning?.last).toBe(day)
    expect(dueOn(os.box, now)).toBeUndefined(); expect(sayMorning(os.box, day, now)?.by).toBe('ann'); expect(os.box.all('message').filter((one) => one.room === 'office')).toHaveLength(1)
  })
})
