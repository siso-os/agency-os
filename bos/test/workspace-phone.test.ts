// What a phone in a pocket is told, and what a yes on its lock screen does. The phones' makers are played by a list here.
import { randomBytes } from 'node:crypto'
import vm from 'node:vm'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { frameOf, iconStamp, unnamed } from '@siso-blocks/bos'
import { memorySource } from '../workspace/src/base/browser.ts'
import { Box } from '../workspace/src/base/box.ts'
import type { Change, Person } from '../workspace/src/base/model.ts'
import { markShown } from '../workspace/src/bell/read.ts'
import { bare } from '../workspace/src/bare.ts'
import { manifest, readIcon } from '../workspace/src/server/app.ts'
import type { Keep } from '../workspace/src/server/sql.ts'
import { openPhones, type Phones, type Told } from '../workspace/src/server/phone.ts'
import type { Came } from '../workspace/src/server/push.ts'
import { WORKER } from '../workspace/src/server/worker.ts'

const NOON = Date.UTC(2026, 5, 10, 12), NIGHT = Date.UTC(2026, 5, 10, 23)
const tick = () => new Promise<void>((done) => { setImmediate(done) })
beforeEach(() => { setLocale('en'); vi.useFakeTimers({ now: NOON, toFake: ['setTimeout', 'clearTimeout', 'Date'] }) })
afterEach(() => { for (const one of open.splice(0)) one.stop(); vi.useRealTimers(); vi.restoreAllMocks() })
const open: Phones[] = [], person = (id: string, part: Partial<Person> = {}): Person => ({ id, name: `${id} Moss`, role: '', team: '', email: '', access: 'member', ...part })
const line = () => ({ endpoint: `https://fcm.googleapis.com/fcm/send/${randomBytes(6).toString('hex')}`, keys: { p256dh: Buffer.concat([Buffer.from([4]), randomBytes(64)]).toString('base64url'), auth: randomBytes(16).toString('base64url') } })
/** A business of Me, who owns it, and Hana, who works there; Me has a phone. */
async function begin() {
  const box = new Box(memorySource(), bare({ name: 'Quay' })), kept = new Map<string, string>(), told: Told[] = [], looks = new Set<string>(), saw: string[][] = [], world = { came: 'sent' as Came }
  box.put('person', person('hana', { boss: 'me' })); box.patch('house', 'house', { zone: 'UTC' })
  const secrets = { get: async (id: string) => kept.get(id) ?? null, put: async (id: string, text: string) => { kept.set(id, text) }, take: async (id: string) => { kept.delete(id) }, list: async (from: string) => [...kept].filter(([id]) => id.startsWith(from)) }
  const phones = openPhones({ keep: { secrets } as unknown as Keep, box, seat: async (id) => { box.me = id; return box }, inFront: (id) => looks.has(id), from: 'https://quay.example', seen: async (person, ids) => { saw.push([person, ...ids]) }, again: [30_000, 60_000], post: async (_, words) => { told.push(JSON.parse(words) as Told); return world.came } }); open.push(phones)
  const phone = (await phones.join('me', line(), 'Safari, iPhone'))!
  // Its keys are there already, and every mark that is worked out beside us is waited for: how busy the machine is changes nothing.
  await phones.key(); const marks: Promise<unknown>[] = [], real = crypto.subtle.digest.bind(crypto.subtle)
  vi.spyOn(crypto.subtle, 'digest').mockImplementation((...given) => { const one = real(...given); marks.push(one); return one })
  const wait = async () => {
    await vi.advanceTimersByTimeAsync(2_000)
    // Drain microtask continuations and every in-flight SubtleCrypto digest deterministically (no fixed wall-clock sleep).
    for (let turn = 0; turn < 4; turn++) {
      await tick()
      while (marks.length) {
        await Promise.all(marks.splice(0))
        await tick()
      }
    }
  }
  await wait(); told.length = 0
  const put = async (of: Change['of'], one: { id: string } & Record<string, unknown>) => { box.put(of as 'leave', one as never); phones.heard([{ of, was: undefined, now: one } as never]); await wait() }
  const leave = (id: string) => ({ id, who: 'hana', from: '2026-07-01', until: '2026-07-03', kind: 'holiday', state: 'asked', at: Date.now() })
  return { box, kept, told, saw, looks, world, phones, phone, put, leave, wait }
}

it('tells what waits once, with its yes and its no, and does what is pressed', async () => {
  const { box, told, phones, put, leave } = await begin()
  await put('leave', leave('l1'))
  expect(told).toHaveLength(1); expect(told[0]).toMatchObject({ id: 'l1', yes: 'Yes', no: 'No', many: 1 }); expect(told[0]!.title).toMatch(/^hana: /); expect(told[0]!.silent).toBeUndefined()
  await put('leave', { ...leave('l1'), at: box.one('leave', 'l1')!.at }); expect(told).toHaveLength(1)
  const mark = told[0]!.mark; expect(await phones.answer('hana', 'l1', true, mark)).toBeNull(); expect(await phones.answer('me', 'l1', true)).toBeNull()
  // It says something else by now: the yes was not said to that.
  const was = box.one('leave', 'l1')!; box.put('leave', { ...was, until: '2026-09-30' }); expect(await phones.answer('me', 'l1', true, mark)).toBeNull(); expect(box.one('leave', 'l1')?.state).toBe('asked'); box.put('leave', was)
  expect(await phones.answer('me', 'l1', true, mark)).toMatchObject({ many: 0 }); expect(box.one('leave', 'l1')?.state).toBe('yes')
  expect(await phones.answer('me', 'l1', false, mark)).toBeNull(); expect(box.one('leave', 'l1')?.state).toBe('yes')
})
it('says nothing to somebody who looks, is busy or is done for the day', async () => {
  const { box, told, looks, put, leave } = await begin()
  looks.add('me'); await put('leave', leave('l1')); looks.clear()
  box.patch('person', 'me', { presence: 'busy' }); await put('leave', leave('l2')); box.patch('person', 'me', { presence: 'off' }); await put('leave', leave('l3')); expect(told).toEqual([])
  box.patch('person', 'me', { presence: 'here' }); await put('leave', leave('l4')); expect(told.map((one) => one.id)).toEqual(['l4'])
})
it('lights up without a sound at night, unless that was turned off', async () => {
  const { told, phones, phone, put, leave } = await begin()
  vi.setSystemTime(NIGHT); await put('leave', leave('l1')); expect(told[0]).toMatchObject({ silent: true })
  await phones.want('me', phone.id, { night: false }); await put('leave', leave('l2')); expect(told[1]!.silent).toBeUndefined()
})
it('puts many things into one, and leaves out what the phone does not want', async () => {
  const { box, told, phones, phone, put, leave } = await begin()
  box.together(() => { for (const id of ['a', 'b', 'c', 'd']) box.put('leave', leave(id) as never) }); await put('leave', leave('e'))
  expect(told).toHaveLength(1); expect(told[0]!.yes).toBeUndefined(); expect(told[0]!.many).toBe(5)
  await phones.want('me', phone.id, { asks: false }); await put('leave', leave('f')); expect(told).toHaveLength(1)
})
it('passes on what somebody wrote to you, which is news and nothing that needs you', async () => {
  const { box, told, put } = await begin()
  await put('notice', { id: 'n1', to: 'me', by: 'hana', at: Date.now(), words: 'thanks @[person:me]' } as never)
  expect(told[0]).toMatchObject({ title: 'hana Moss', many: 0 }); expect(told[0]!.body).not.toContain('[person:')
  box.put('room', { id: 'pair', name: '', kind: 'direct', people: ['me', 'hana'], order: 1, read: {} }); await put('message', { id: 'm1', room: 'pair', by: 'hana', at: Date.now(), words: '**Lunch** at one?', marks: {} } as never)
  expect(told[1]).toMatchObject({ title: 'hana Moss', body: 'Lunch at one?' })
})
it('leaves project summaries out of lock-screen text, including a saved notification and a quoted reply', async () => {
  const { box, told, put } = await begin()
  box.put('room', { id: 'pair', name: '', kind: 'direct', people: ['me', 'hana'], order: 1, read: {} })
  const one = { room: 'pair', by: 'hana', at: Date.now(), words: 'Private project reason', marks: {} }
  await put('message', { ...one, id: 'week', projectWeek: ['site'] })
  await put('notice', { id: 'n', by: 'hana', to: 'me', at: Date.now(), words: one.words, on: { of: 'room', id: 'pair', at: 'week' } })
  await put('message', { ...one, id: 'reply', under: 'week', words: '> ' + one.words + '\nI will check.' })
  expect(told.map(n => n.body)).toEqual(Array(3).fill('This week’s projects, for the team'))
  await put('message', { ...one, id: 'normal', under: 'week', words: 'What time?' })
  expect(told.at(-1)?.body).toBe('What time?')
})
it('forgets a phone that is gone, and one that signed out', async () => {
  const { kept, phones, world, put, leave } = await begin()
  await phones.join('me', line(), 'Chrome, Android', 's1'); expect(await phones.list('me')).toHaveLength(2)
  await phones.gone({ session: 's1' }); expect(await phones.list('me')).toHaveLength(1)
  world.came = 'gone'; await put('leave', leave('l1')); expect(await phones.list('me')).toEqual([]); expect([...kept.keys()]).toEqual(['phone-keys'])
  expect(await phones.join('me', { endpoint: 'https://169.254.169.254/x', keys: line().keys }, 'x')).toBeNull()
})

/** The script as the phone runs it, with a phone round it that writes down what it does. */
function awake(back: { ok: boolean; said?: object }, windows: { visibilityState: string; focus: () => Promise<void>; postMessage: (what: object) => void }[] = []) {
  const ears: Record<string, (event: object) => void> = {}, shown: { title: string; tag?: string; body?: string; actions?: { action: string; title: string }[]; close: () => void }[] = [], did: unknown[] = [], waits: Promise<unknown>[] = []
  const self = { addEventListener: (what: string, run: (event: object) => void) => { ears[what] = run }, navigator: { setAppBadge: async (many: number) => { did.push(['badge', many]) }, clearAppBadge: async () => { did.push(['badge', 0]) } }, clients: { matchAll: async () => windows, openWindow: async (at: string) => { did.push(['open', at]) } },
    registration: { showNotification: async (title: string, how: object) => { const one = { title, ...how, close: () => { shown.splice(shown.indexOf(one), 1) } }; const at = shown.findIndex((each) => each.tag === (one as { tag?: string }).tag); if (at >= 0) shown.splice(at, 1); shown.push(one) }, getNotifications: async ({ tag }: { tag?: string } = {}) => shown.filter((one) => !tag || one.tag === tag) } }
  vm.runInNewContext(WORKER, { self, setTimeout: (run: () => void) => { run() }, fetch: async (at: string, { body }: { body: string }) => { did.push([at, JSON.parse(body)]); return { ok: back.ok, json: async () => back.said } } })
  const fire = async (what: string, event: object) => { ears[what]!({ ...event, waitUntil: (one: Promise<unknown>) => { waits.push(one) } }); await Promise.all(waits) }
  return { shown, did, fire }
}
const TOLD = { id: 'l1', title: 'Hana: Days off', href: '#/time', tag: 'l1', yes: 'Yes', no: 'No', many: 2, at: NOON, says: { done: 'Answered', not: 'Not sent' } }

it('shows a notice with its two buttons, and sends what was pressed', async () => {
  const { shown, did, fire } = awake({ ok: true, said: { title: 'Yes: Days off', many: 1 } })
  await fire('push', { data: { json: () => TOLD } })
  expect(shown.map((one) => [one.title, one.actions?.map((each) => each.title)])).toEqual([['Hana: Days off', ['Yes', 'No']]]); expect(did).toEqual([['badge', 2]])
  await fire('notificationclick', { action: 'yes', notification: { data: TOLD, close() {} } })
  expect(did.slice(1)).toEqual([['/api/phone/answer', { id: 'l1', yes: true }], ['badge', 1]]); expect(shown).toEqual([])
})
it('says so when an answer did not get through, and opens the page on a press', async () => {
  const { shown, did, fire } = awake({ ok: false }); await fire('notificationclick', { action: 'no', notification: { data: TOLD, close() {} } }); expect(shown[0]).toMatchObject({ title: 'Hana: Days off', body: 'Not sent' })
  await fire('notificationclick', { action: '', notification: { data: TOLD, close() {} } }); expect(did.at(-1)).toEqual(['open', '/#/time'])
  const said: object[] = [], there = awake({ ok: true }, [{ visibilityState: 'visible', focus: async () => {}, postMessage: (what) => { said.push(what) } }]); await there.fire('notificationclick', { action: '', notification: { data: TOLD, close() {} } }); expect([said, there.did]).toEqual([[{ go: '#/time' }], []])
})

it('says what the business is called on a home screen, short enough to stand there', () => {
  const house = bare({ name: 'Harbour Street Bakery' }).house![0]!
  expect(manifest(house)).toMatchObject({ name: 'Harbour Street Bakery', short_name: 'Harbour', start_url: '/#/home', display: 'standalone', icons: [], theme_color: frameOf(house.look, house.frame) })
  expect(manifest({ ...house, icon: 'x1' }).icons.map((one) => [one.sizes, one.purpose])).toEqual([['192x192', 'any'], ['192x192', 'maskable'], ['512x512', 'any'], ['512x512', 'maskable']])
  expect(readIcon('192', new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1]))).not.toBeNull(); expect(readIcon('192', new TextEncoder().encode('<svg onload=x>'))).toBeNull(); expect(readIcon('../x', new Uint8Array([0x89]))).toBeNull()
})
it('a question or a message that did not get there goes again, and not once it was answered or read', async () => {
  const { box, told, world, looks, phones, put, leave, wait } = await begin(), later = async (ms: number) => { await vi.advanceTimersByTimeAsync(ms); await wait() }
  world.came = 'not'; await put('leave', leave('l1')); expect(told).toHaveLength(1); world.came = 'sent'; await later(30_000); expect(told.map((one) => one.id)).toEqual(['l1', 'l1']); await later(600_000); expect(told).toHaveLength(2)
  // Answered at the desk meanwhile: the phone has nothing to ask any more.
  world.came = 'not'; await put('leave', leave('l2')); expect(told).toHaveLength(3); box.patch('leave', 'l2', { state: 'yes' }); await later(600_000); expect(told).toHaveLength(3)
  // It never gets there: three times in all, and then no more.
  await put('leave', leave('l3')); await later(600_000); expect(told.filter((one) => one.id === 'l3')).toHaveLength(3)
  told.length = 0; box.put('room', { id: 'dm', name: '', kind: 'direct', people: ['me', 'hana'], by: 'hana', at: 1 } as never); const said = { room: 'dm', by: 'hana', words: 'The oven is on', at: Date.now() }
  await put('message', { id: 'm1', ...said }); expect(told).toHaveLength(1); looks.add('me'); await later(600_000); expect(told).toHaveLength(1); expect(phones).toBeTruthy()
  // Nor when they are out of that room, are done for the day, or the news itself was taken away.
  looks.delete('me'); await put('message', { id: 'm2', ...said, at: Date.now() }); expect(told).toHaveLength(2); box.patch('room', 'dm', { people: ['hana'] }); await later(600_000); expect(told).toHaveLength(2)
  const news = (id: string) => put('notice', { id, to: 'me', by: 'hana', at: Date.now(), words: 'Flour is here' })
  await news('w1'); expect(told).toHaveLength(3); box.drop('notice', 'w1'); await later(600_000); expect(told).toHaveLength(3)
  await news('w2'); expect(told).toHaveLength(4); box.patch('person', 'me', { presence: 'off' }); await later(600_000); expect(told).toHaveLength(4)
})
it('draws the icon again when what it is made of changes, and not for anything else', () => {
  const of = { name: 'Quay', look: 'blue', letters: 'grotesk' }, was = iconStamp(of)
  expect(iconStamp({ ...of })).toBe(was); expect(iconStamp({ ...of, name: 'Quarry' })).toBe(was)
  for (const other of [{ name: 'Bay' }, { look: 'green' }, { letters: 'serif' }, { mark: 'Rocket' }]) expect(iconStamp({ ...of, ...other })).not.toBe(was)
  expect(iconStamp({ ...of, mark: 'Layers' })).toBe(was); expect(unnamed(of)).toBe(false); expect(['', 'Agency OS'].map((name) => unnamed({ name }))).toEqual([true, true])
})
it('rings at night for what may wake somebody, also when they are done for the day; the rest lights up without a sound', async () => {
  const { box, told, put } = await begin(), alarm = (id: string, level: 'now' | 'morning', by = 'me') => put('notice', { id, to: 'me', by, at: Date.now(), words: 'Customers cannot send', alarm: level })
  vi.setSystemTime(NIGHT); await alarm('n1', 'now'); expect(told).toHaveLength(1); expect(told[0]).toMatchObject({ body: 'Customers cannot send', title: 'Quay' }); expect(told[0]!.silent).toBeUndefined()
  await alarm('n2', 'morning'); expect(told).toHaveLength(2); expect(told[1]!.silent).toBe(true); box.patch('person', 'me', { presence: 'off' }); await alarm('n3', 'now'); expect(told).toHaveLength(3); expect(told[2]!.silent).toBeUndefined(); await alarm('n4', 'morning'); expect(told).toHaveLength(3)
  // Somebody else cannot ring them by calling it urgent.
  await alarm('n5', 'now', 'hana'); expect(told).toHaveLength(3)
})
it('retries a failed alarm after the bell clears the news beside it', async () => {
  const { box, told, world, put } = await begin()
  world.came = 'not'
  await put('notice', { id: 'urgent', to: 'me', by: 'me', at: Date.now(), words: 'Check the backup', alarm: 'now' })
  expect(told.map((one) => one.id)).toEqual(['alarm urgent'])
  const update = box.put('notice', { id: 'routine', to: 'me', by: 'me', at: Date.now(), words: 'New post' })
  markShown(box, [update, box.one('notice', 'urgent')!])
  expect(box.one('notice', update.id)?.read).toBe(true)
  await vi.advanceTimersByTimeAsync(31_000)
  expect(told.map((one) => one.id)).toEqual(['alarm urgent', 'alarm urgent'])
})
it('an alarm is seen with one press, by whom it was sent to, and rings again when it did not get there', async () => {
  const { box, told, saw, world, phones, put, kept } = await begin(), alarm = (id: string, more: object = {}) => put('notice', { id, to: 'me', by: 'me', at: Date.now(), words: 'Customers cannot send', alarm: 'now', wrong: ['snag.a', 'job.send'], ...more })
  await alarm('n1'); expect(told[0]).toMatchObject({ id: 'alarm n1', taps: true, yes: 'I have seen it', tag: 'alarm snag.a job.send' }); expect(await phones.answer('hana', 'alarm n1', true)).toBeNull(); expect(saw).toEqual([]); expect(await phones.answer('me', 'alarm n1', true)).toBeTruthy(); expect(saw).toEqual([['me', 'snag.a', 'job.send']]); expect(await phones.answer('me', 'alarm n9', true)).toBeNull()
  // Not delivered: twice more, and then no more. What was seen meanwhile is not rung again.
  told.length = 0; world.came = 'not'; await alarm('n2'); expect(told).toHaveLength(1); await vi.advanceTimersByTimeAsync(31_000); expect(told).toHaveLength(2); await vi.advanceTimersByTimeAsync(300_000); expect(told).toHaveLength(3)
  told.length = 0; await alarm('n3'); box.patch('notice', 'n3', { read: true }); await vi.advanceTimersByTimeAsync(300_000); expect(told).toHaveLength(1)
  // A phone its maker has dropped is forgotten.
  world.came = 'gone'; await alarm('n4'); expect([...kept.keys()].some((id) => id.startsWith('phone/'))).toBe(false)
})
it('a press on an alarm opens the page and says that it was seen, without a word of thanks', async () => {
  const { shown, did, fire } = awake({ ok: true, said: { title: 'Seen', many: 0 } }); await fire('notificationclick', { action: '', notification: { data: { ...TOLD, id: 'alarm n1', taps: true }, close() {} } }); expect(did).toContainEqual(['/api/phone/answer', { id: 'alarm n1', yes: true }]); expect(did).toContainEqual(['open', '/#/time']); expect(shown).toEqual([])
})
