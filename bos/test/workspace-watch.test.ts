// @vitest-environment node
// The system says itself when something is wrong: once, again after a while that grows, once when it is back, and by night only what may ring.
import { utimesSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import type { Snag } from '../workspace/src/base/model.ts'
import { copiesIn, type CopyShelf } from '../workspace/src/server/copies.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { NotThere, type Reach } from '../workspace/src/server/reach.ts'
import { openWatch, type Telling } from '../workspace/src/server/watch.ts'
import { causes, saysCause } from '../workspace/src/snags/cause.ts'
import { judge, type Copy } from '../workspace/src/watch/copies.ts'
import { againAt, lateFrom, standsStill } from '../workspace/src/watch/late.ts'
import { kindOfJob, levelOf } from '../workspace/src/watch/level.ts'
import { FX_STALE_MS } from '../workspace/src/server/rates.ts'
import { OUTSIDE_STUCK_MS } from '../workspace/src/people/outside.ts'
import { came, folder, open, shutAll } from './workspace-ways-kit.ts'

afterEach(shutAll)
const MINUTE = 60_000, HOUR = 60 * MINUTE, DAY = 24 * HOUR, /** Ten in the morning. */ T0 = Date.UTC(2026, 11, 1, 10)
interface More { reach?: Reach; shelf?: CopyShelf; given?: () => string | null; data?: string; began?: number }
async function bench({ reach, shelf, given = () => null, data = folder(), began = T0 - DAY }: More = {}) {
  const os = await open(); os.box.patch('house', 'house', { zone: 'UTC' }); const keep = sqliteKeep(data), told: Telling[] = []
  const watch = await openWatch({ keep, box: os.box, vault: { get: async () => { const address = given(); return address ? { address } : null } }, reach, shelf, address: 'https://shop.example/', tell: async (one) => { told.push(one) }, began })
  return { os, box: os.box, keep, data, told, watch, said: () => told.splice(0).map((one) => `${one.how} ${one.level} ${one.names.map(([en]) => en).join('+')}`) }
}
const keyOf = async (watch: Awaited<ReturnType<typeof bench>>['watch'], n = 0) => (await watch.shown()).things[n]!.address.split('/').at(-1)!

describe('what should come in', () => {
  it('is late after its time and some more, never before it came once, and not for the hours the server was off', () => {
    expect(lateFrom({ every: HOUR })).toBe(Infinity); expect(lateFrom({ last: T0, every: HOUR })).toBe(T0 + 70 * MINUTE); expect(lateFrom({ last: T0, every: DAY })).toBe(T0 + 27 * HOUR); expect(lateFrom({ last: T0, every: HOUR }, T0 + 5 * HOUR)).toBe(T0 + 5 * HOUR + 10 * MINUTE)
  })
  it('is told once, again after 1, 4, 12 and 24 hours, and once when it is back for good', async () => {
    const one = await bench(); expect(await one.watch.add(' Till  at the front ', HOUR, 'ann', T0)).toBe('ok'); await one.watch.round(T0 + 40 * DAY); expect(one.said()).toEqual([])
    const key = await keyOf(one.watch), from = T0 + 41 * DAY; expect(await one.watch.heard(key, from)).toBe(true); expect(await one.watch.heard('nobody', from)).toBe(false)
    const at: number[] = []; for (let min = 0; min <= 45 * 60; min += 5) { await one.watch.round(from + min * MINUTE); if (one.told.length) { at.push(min); one.said() } }
    // 70 minutes, then an hour, four, twelve and a day later; what falls into the night waits for the morning.
    expect(at.slice(0, 3)).toEqual([70, 130, 370]); expect(at[3]).toBe(21 * 60); expect(at).toHaveLength(5); expect(at[4]).toBe(45 * 60)
    const back = from + 46 * HOUR; await one.watch.heard(key, back); await one.watch.round(back + MINUTE); expect(one.said()).toEqual([]); await one.watch.round(back + 6 * MINUTE); expect(one.said()).toEqual(['back morning Till at the front']); await one.watch.round(back + 20 * MINUTE); expect(one.said()).toEqual([]); await one.keep.close()
  })
  it('that comes and goes is one fault, not ten', async () => {
    const one = await bench(), job = (how: 'failed' | 'well', at: number) => one.watch.job({ id: 'lists', name: ['Lists', 'Danh sách'], how }, at)
    for (let n = 0; n < 10; n++) { await job('failed', T0 + n * 2 * MINUTE); await one.watch.round(T0 + n * 2 * MINUTE); await job('well', T0 + (n * 2 + 1) * MINUTE); await one.watch.round(T0 + (n * 2 + 1) * MINUTE) }
    expect(one.said()).toEqual(['wrong morning Lists']); await one.watch.round(T0 + 30 * MINUTE); expect(one.said()).toEqual(['back morning Lists']); await one.keep.close()
  })
  it('is not told again because the server was started again', async () => {
    const one = await bench(); await one.watch.job({ id: 'lists', name: ['Lists', 'Danh sách'], how: 'failed' }, T0); expect(one.said()).toHaveLength(1); await one.keep.close()
    const two = await bench({ data: one.data }); await two.watch.round(T0 + 10 * MINUTE); expect(two.said()).toEqual([]); await two.watch.round(T0 + HOUR); expect(two.said()).toEqual(['still morning Lists']); await two.keep.close()
  })
  it('reports at an address of its own that needs no door, and says nothing to who guesses', async () => {
    const os = await open(), ann = await came(os, 'ann'), bob = await came(os, 'bob')
    expect((await bob.ask('GET', '/api/watch')).status).toBe(403); expect((await bob.ask('POST', '/api/watch/things', { name: 'Till', every: HOUR })).status).toBe(403)
    const now = await ann.say<{ things: { id: string; address: string; last?: number }[] }>('POST', '/api/watch/things', { name: 'Till', every: HOUR }); expect(now.things).toHaveLength(1); expect(now.things[0]!.last).toBeUndefined()
    const path = `/in/beat/${now.things[0]!.address.split('/').at(-1)}`, call = async (path: string, method = 'GET') => (await os.fetch(new Request(`http://team.test${path}`, { method }), '10.9.9.9')).status
    expect(await call(path)).toBe(204); expect(await call(path, 'POST')).toBe(204); expect(await call('/in/beat/abcdefghijklmnop')).toBe(404); expect(await call(path, 'DELETE')).toBe(405)
    expect((await ann.say<typeof now>('GET', '/api/watch')).things[0]!.last).toBeGreaterThan(0); await ann.say('DELETE', `/api/watch/things/${now.things[0]!.id}`); expect(await call(path)).toBe(404)
  })
})

describe('stale rates and stuck outside closeouts', () => {
  it('surfaces stale FX rates and stuck leaving closeouts in the watch feed', async () => {
    const os = await open(), ann = await came(os, 'ann')
    const now = Date.now(), old = now - Math.max(FX_STALE_MS, OUTSIDE_STUCK_MS) - 60_000
    const other = os.box.one('house', 'house')!.currency === 'EUR' ? 'USD' : 'EUR'
    os.box.patch('house', 'house', { rates: [{ id: 'r1', currency: other, rate: '1', per: 'ours', from: new Date(now).toISOString().slice(0, 10), by: 'ann', at: old }] })
    os.box.put('stay', { id: 'bob', steps: [], trail: [], outside: [{ id: 'oc1', service: 'mail', state: 'pending', attempts: 0, createdAt: old }], by: 'ann', at: old })
    await os.box.settled()
    const ran = await ann.ask('POST', '/api/jobs/watch')
    expect(ran.status).toBe(200)
    const got = await ann.say<{ wrong: { id: string }[] }>('GET', '/api/watch')
    expect(got.wrong.map((w) => w.id)).toEqual(expect.arrayContaining(['feed.fx', 'feed.outside-close']))
  })
})

describe('urgent or not', () => {
  it('has good defaults, and the house says otherwise', () => { expect([levelOf(undefined, 'customers'), levelOf(undefined, 'sending'), levelOf(undefined, 'backup'), levelOf({ alarms: { backup: 'now' } }, 'backup')]).toEqual(['now', 'now', 'morning', 'now']); expect([kindOfJob('send'), kindOfJob('copy'), kindOfJob('lists')]).toEqual(['sending', 'backup', 'jobs']) })
  it('by night the one rings, the other waits for the morning', async () => {
    const one = await bench(), night = T0 + 16 * HOUR; await one.watch.job({ id: 'lists', name: ['Lists', 'Danh sách'], how: 'failed' }, night); expect(one.said()).toEqual([]); expect((await one.watch.shown(night)).wrong[0]!.next).toBe(T0 + 21 * HOUR); await one.watch.job({ id: 'send', name: ['Sending', 'Gửi'], how: 'failed' }, night); expect(one.said()).toEqual(['wrong now Sending'])
    await one.watch.round(T0 + 21 * HOUR + MINUTE); expect(one.said()).toContain('wrong morning Lists'); await one.keep.close()
  })
  it('that was over before the morning is not told at all', async () => { const one = await bench(), night = T0 + 16 * HOUR; await one.watch.job({ id: 'lists', name: ['Lists', ''], how: 'failed' }, night); await one.watch.job({ id: 'lists', name: ['Lists', ''], how: 'well' }, night + HOUR); await one.watch.round(T0 + 22 * HOUR); expect(one.said()).toEqual([]); await one.keep.close() })
})

describe('from outside', () => {
  it('nobody is called until an owner says so; then the watcher is, and what it said stands there', async () => {
    let given: string | null = null, up = true; const calls: string[] = [], one = await bench({ given: () => given, reach: async (to) => { calls.push(to); if (!up) throw new NotThere('gone'); return { bytes: new Uint8Array(), type: 'text/plain', at: to } }, began: T0 })
    expect(await one.watch.call(T0)).toBe(false); expect(calls).toEqual([]); expect((await one.watch.shown(T0)).outside).toEqual({ can: true, on: false })
    given = 'https://up.example/ping/k3'; expect(await one.watch.call(T0 + MINUTE)).toBe(true); expect(calls).toEqual([given]); expect((await one.watch.shown(T0)).outside).toMatchObject({ on: true, host: 'up.example', ok: true, last: T0 + MINUTE })
    up = false; await expect(one.watch.call(T0 + 2 * MINUTE)).rejects.toThrow('did not answer'); expect(JSON.stringify(await one.watch.shown(T0))).not.toContain('ping/k3'); await one.keep.close()
  })
  it('a server that stands still, or cannot write any more, falls silent', async () => {
    let n = 0; const one = await bench({ given: () => 'https://up.example/a', reach: async (to) => { n += 1; return { bytes: new Uint8Array(), type: '', at: to } }, began: T0 }); await one.watch.round(T0)
    expect(await one.watch.call(T0 + 4 * MINUTE)).toBe(false); expect(n).toBe(0); await one.watch.round(T0 + 4 * MINUTE); expect(await one.watch.call(T0 + 4 * MINUTE)).toBe(true); expect(n).toBe(1)
    await one.keep.close(); await expect(one.watch.call(T0 + 5 * MINUTE)).rejects.toThrow(); expect(n).toBe(1)
  })
  it('the page knows when nobody looked', () => { expect(standsStill(T0, T0 + 2 * MINUTE)).toBe(false); expect(standsStill(T0, T0 + 4 * MINUTE)).toBe(true); expect(againAt(T0, 1)).toBe(T0 + HOUR); expect(againAt(T0, 9)).toBe(T0 + DAY) })
})

describe('the backup', () => {
  const copy = (days: number, part: Partial<Copy> = {}): Copy => ({ name: `os-${days}.db`, at: T0 - days * DAY, size: 1_000_000, people: 6, ...part }), before = [copy(1), copy(2), copy(3)]
  it('is well when it is new, as large as before, opens, and somebody is in it', () => expect(judge([copy(0), ...before], T0 + HOUR)).toMatchObject({ many: 4, people: 6, size: 1_000_000 }))
  it.each([['old', [copy(2), copy(3), copy(4)]], ['small', [copy(0, { size: 400_000 }), ...before]], ['empty', [copy(0, { people: 0 }), ...before]], ['broken', [copy(0, { broken: true }), ...before]], ['broken', [copy(0, { size: 0 })]]] as const)('%s is a fault', (wrong, all) => expect(judge([...all], T0).wrong).toBe(wrong))
  it('that shrinks a little every day is still one, and none at all is not called good', () => { expect(judge([copy(0, { size: 600_000 }), ...before], T0).wrong).toBeUndefined(); expect(judge([], T0)).toEqual({ many: 0 }) })
  it('is opened and read by the server itself, and a file that is none is found out', async () => {
    const place = folder(), src = sqliteKeep(folder()), os = await open(); void src; const now = Date.now(); await os.keep.backup(join(place, 'os-1.db')); utimesSync(join(place, 'os-1.db'), new Date(now - HOUR), new Date(now - HOUR)); await src.close()
    const shelf = copiesIn(place), [good] = await shelf.look(true); expect(good).toMatchObject({ name: 'os-1.db' }); expect(good!.people).toBeGreaterThan(0)
    writeFileSync(join(place, 'os-2.db'), 'x'.repeat(good!.size)); utimesSync(join(place, 'os-2.db'), new Date(now - 10 * MINUTE), new Date(now - 10 * MINUTE)); expect((await shelf.look(true))[0]).toMatchObject({ name: 'os-2.db', broken: true }); expect(await copiesIn(join(place, 'none')).look(true)).toEqual([])
  })
  it('is told, and a place that does not answer is no new fault but gets old', async () => {
    let all: Copy[] | null = [copy(0), ...before]; const one = await bench({ shelf: { place: '/copies', look: async () => { if (!all) throw new Error('gone'); return all } } })
    await one.watch.copies(T0 + HOUR); expect(one.said()).toEqual([]); all = null; await one.watch.copies(T0 + 2 * HOUR); expect(one.said()).toEqual([]); expect((await one.watch.shown(T0)).copies).toMatchObject({ unread: true, people: 6 })
    await one.watch.copies(T0 + 2 * DAY + 2 * HOUR); expect(one.said()).toEqual(['wrong morning The backup']); await one.keep.close()
  })
  it('none at all is told once a business was worked in on two days, and stops with the first copy; one that only looks around hears nothing', async () => {
    const place = join(folder(), 'copies'), order = (id: string, at: number) => ({ id, number: id, who: 'Mia', at, lines: [], state: 'new', by: 'ann', currency: 'USD' }) as never
    const looks = await bench({ shelf: copiesIn(place) }); for (let at = 0; at < 9 * DAY; at += 6 * HOUR) await looks.watch.copies(T0 + at); expect(looks.said()).toEqual([])
    expect((await looks.watch.shown(T0)).copies.wrong).toBeUndefined(); await looks.keep.close()
    const book = (id: string, at: number) => one.keep.write([{ n: Number(id.slice(1)), id: `c${id}`, of: 'order', item: id, by: 'ann', at, was: null, now: order(id, at), whole: order(id, at) }] as never)
    let one!: Awaited<ReturnType<typeof bench>>; one = await bench({ shelf: copiesIn(place, () => T0 + 2 * DAY, (file) => one.keep.backup(file)) })
    await one.watch.copies(T0); await book('n1', T0 + HOUR); await one.watch.copies(T0 + 2 * HOUR); expect(one.said()).toEqual([])
    await book('n2', T0 + DAY); await one.watch.copies(T0 + DAY + HOUR); expect(one.said()).toEqual(['wrong morning The backup']); expect((await one.watch.shown(T0)).copies).toMatchObject({ many: 0, wrong: 'never' })
    await one.watch.makeCopy(() => T0 + 2 * DAY); expect((await one.watch.shown(T0)).copies.many).toBe(1); expect((await one.watch.shown(T0)).copies.wrong).not.toBe('never'); await one.keep.close()
  })
})

describe('what went wrong for somebody', () => {
  const snag = (by: string, part: Partial<Snag> = {}): Snag => ({ id: by + (part.page ?? '') + (part.error ?? ''), how: 'broke', by, at: T0, state: 'new', words: '', page: '#/files', title: 'Files', error: 'Upload 413', ...part }), at = (one: number) => new Date(one).toISOString().slice(11, 16)
  it('is one line for one cause, whoever it met and wherever', () => {
    const [one, ...rest] = causes([snag('bob', { at: T0 + HOUR }), snag('cy', { page: '#/tables/a', title: 'Tables', many: 3 }), snag('ann'), snag('bob', { how: 'said', words: 'It is slow' })]); expect(rest).toEqual([]); expect(one).toMatchObject({ kind: 'upload', people: 3, times: 5, since: T0 }); expect(saysCause(one!, false, at)).toBe('Uploads do not work for 3 people since 10:00'); expect(saysCause(one!, true, at)).toBe('Không tải tệp lên được với 3 người từ 10:00')
  })
  it('two causes are two, and strangers are counted without a name', () => { const all = causes([snag('bob', { error: 'TypeError · a.js:1' }), snag('bob', { error: 'RangeError · a.js:9' }), snag('', { how: 'outside', page: '/o', error: 'Error', title: undefined, sent: true, people: 4, many: 6 })]); expect(all).toHaveLength(3); expect(saysCause(all[0]!, false, at)).toBe('What customers send does not come in for 4 people since 10:00') })
  it('what stops a customer rings, and lets go when somebody took it on', async () => {
    const one = await bench(); one.box.put('snag', snag('', { id: 's1', how: 'outside', page: '/o', sent: true, people: 2, at: T0 + 16 * HOUR })); await one.watch.round(T0 + 16 * HOUR + MINUTE); expect(one.told[0]).toMatchObject({ how: 'wrong', level: 'now', kinds: ['customers'], page: 'problems' }); one.said()
    one.box.patch('snag', 's1', { state: 'done' }); await one.watch.round(T0 + 16 * HOUR + 2 * MINUTE); await one.watch.round(T0 + 16 * HOUR + 8 * MINUTE); expect(one.told.map((each) => each.how)).toEqual(['back']); await one.keep.close()
  })
})
