// How it was: who is asked and who is not, one answer and no second, whose it may not be, and an unhappy one that waits for a talk.
import { describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import type { Order, Row, Table, Thread } from '../workspace/src/base/model.ts'
import { everyDue, rang } from '../workspace/src/calls/who.ts'
import { reason } from '../workspace/src/calls/say.ts'
import { answered, askDue, askField, askWords, cameOf, mayAsk, scoreOf, toAsk, unheard, wasAsked } from '../workspace/src/customers/how.ts'
import { newLine, newOrder } from '../workspace/src/order-rules/new.ts'
import { answer } from '../workspace/src/outside/answer.ts'
import type { Ctx } from '../workspace/src/outside/draw.ts'
import { newKey } from '../workspace/src/doors/keys.ts'
import { mayWrite } from '../workspace/src/server/sight.ts'

const DAY = 86_400_000, now = Date.now(), base = { by: 'ann', at: 1 }, KEY = 'k'.repeat(24)
const PEOPLE: Table = { ...base, id: 'people', name: 'Customers', one: 'customer', icon: 'Users', order: 1, views: [], fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'phone', name: 'Phone', type: 'phone' }, { id: 'asks', name: 'May be asked how it was', type: 'check' }] }
const who = (id: string, asks?: boolean): Row => ({ ...base, id, table: 'people', order: 1, made: 1, values: { name: id === 'lan' ? 'Lan Ho' : 'Minh', phone: '+442079460123', ...(asks === undefined ? {} : { asks }) } })
const start = (days: number | undefined = 2, part: Record<string, unknown> = {}) => { const held = bare({ name: 'Shop', currency: 'EUR' }, { id: 'ann', name: 'Ann' }); return new Box({ read: async () => ({}), write: async () => {} }, { ...held, house: [{ ...held.house![0]!, ...(days ? { asks: { days } } : {}) }], person: [...held.person!, { ...held.person![0]!, id: 'bob', name: 'Bob', access: 'member' }, { ...held.person![0]!, id: 'bot', name: 'Bot', access: 'member', agent: { model: 'm' } as never }], table: [PEOPLE], row: [who('lan', true), who('minh')], ...part }) }
const sold = (box: Box, id: string, ago: number, part: Partial<Order> = {}): Order => box.put('order', newOrder(box, { id, number: id, who: 'Lan Ho', row: 'lan', by: 'ann', currency: 'EUR', state: 'over', at: now - ago * DAY, steps: [{ id: `${id}-s`, to: 'over', by: 'ann', at: now - ago * DAY }], lines: [newLine({ id: `${id}-1`, words: 'Oak table', count: 1, price: 9000 }), newLine({ id: `${id}-2`, words: 'Wax', count: 1, price: 900 })], ...part }))
const talk = (part: Partial<Thread> = {}): Thread => ({ id: 't', wire: 'whatsapp', who: { name: 'Lan Ho', phone: '442079460123' }, row: 'lan', state: 'done', read: {}, at: now, made: 1, heard: now - DAY / 4, ...part })
const ctx = (box: Box, part: Partial<Ctx> = {}): Ctx => ({ box, now, key: KEY, zone: 'UTC', href: (to: string) => `/o/${to}`, pic: () => undefined, file: (id: string) => id, known: () => false, slow: () => false, ...part })
const sent = (values: Record<string, string>) => ({ values: Object.fromEntries(Object.entries(values).map(([key, value]) => [key, [value]])), files: {} })

describe('who is asked how it was', () => {
  it('whoever said yes, some days after it was handed over, and only while it is fresh', () => {
    const box = start(); sold(box, 'a', 1); expect(toAsk(box, now)).toEqual([]); sold(box, 'b', 3); expect(toAsk(box, now).map((one) => [one.order.id, one.way])).toEqual([['b', 'hand']])
    const old = start(); sold(old, 'a', 40); sold(old, 'b', 3, { state: 'confirmed' }); sold(old, 'c', 3, { market: {} as never }); expect(toAsk(old, now)).toEqual([])
    const off = start(0); sold(off, 'a', 3); expect(toAsk(off, now)).toEqual([])
  })
  it('never whoever said nothing, said no, or asked not to be written to', () => {
    const box = start(); sold(box, 'a', 3, { row: 'minh', who: 'Minh' }); expect(toAsk(box, now)).toEqual([]); expect(mayAsk(box, box.one('row', 'minh'))).toBe(false)
    const no = start(2, { row: [who('lan', false)] }); sold(no, 'a', 3); expect(toAsk(no, now)).toEqual([])
    const stop = start(2, { thread: [talk({ stop: now - DAY })] }); sold(stop, 'a', 3); expect(toAsk(stop, now)).toEqual([])
    expect(askField({ ...PEOPLE, fields: [{ id: 'x', name: 'Đồng ý được hỏi thăm', type: 'check' }] })?.id).toBe('x'); expect(askField({ ...PEOPLE, fields: [{ id: 'x', name: 'Paid', type: 'check' }] })).toBeUndefined()
  })
  it('once for an order, one order of several, and nobody twice in a month', () => {
    const box = start(); sold(box, 'a', 9); const b = sold(box, 'b', 3); expect(toAsk(box, now).map((one) => one.order.id)).toEqual(['b'])
    expect(wasAsked(box, b, KEY, 'ann', now)).toBe(true); expect(wasAsked(box, b, newKey(), 'bob', now)).toBe(false); expect(box.one('order', 'b')!.asked!.key).toBe(KEY); expect(toAsk(box, now)).toEqual([])
    sold(box, 'c', -20); expect(toAsk(box, now + 24 * DAY)).toEqual([]); expect(toAsk(box, now + 31 * DAY).map((one) => one.order.id)).toEqual(['c'])
  })
  it('not when all of it came back', () => { const box = start(); sold(box, 'a', 3, { back: [{ id: 'r', by: 'ann', at: now - DAY, lines: [{ line: 'a-1', count: 1 }, { line: 'a-2', count: 1 }] }] }); expect(toAsk(box, now)).toEqual([]) })
  it('goes by itself only to somebody who is writing with us, and only with an address to open', () => {
    const box = start(2, { thread: [talk()] }); sold(box, 'a', 3); expect(toAsk(box, now)[0]!.way).toBe('talk'); expect(askDue(box, now)).toBe(0); expect(askDue(box, now, (key) => `https://x.test/o/${key}`)).toBe(1); expect(askDue(box, now, (key) => key)).toBe(0)
    const [turn] = box.all('turn'), { key } = box.one('order', 'a')!.asked!; expect(turn!.words).toContain(`https://x.test/o/${key}`); expect(turn!.words).toContain('Oak table'); expect(box.all('turn')).toHaveLength(1)
    const quiet = start(2, { thread: [talk({ heard: now - 3 * DAY })] }); const one = sold(quiet, 'a', 3); expect(askDue(quiet, now, (each) => each)).toBe(0); expect(toAsk(quiet, now)[0]!.way).toBe('hand'); expect(askWords(quiet, { order: one, name: 'Lan Ho' }, 'L')).toMatch(/^Hello Lan.*L$/)
  })
})
describe('the answer', () => {
  const asked = (box = start()) => { const one = sold(box, 'a', 3); wasAsked(box, one, KEY, 'ann', now); return box }
  it('is given on its own page, once, and an open page with nothing chosen says so', () => {
    const box = asked(), page = answer(ctx(box), [KEY], {}); expect(page.status).toBe(200); expect(page.html).toContain('Oak table'); expect(page.html.match(/type="radio"/g)).toHaveLength(5)
    const none = answer(ctx(box), [KEY, 'how'], {}, sent({ words: 'Hm' })); expect(none.status).toBe(422); expect(none.html).toContain('Hm'); expect(box.one('order', 'a')!.asked!.got).toBeUndefined(); expect(answer(ctx(box), [KEY, 'how'], {}, sent({ score: '9' })).status).toBe(422)
    expect(answer(ctx(box), [KEY, 'how'], {}, sent({ score: '2', words: '<b>It rocks</b>' })).html).toContain('gets in touch'); expect(box.one('order', 'a')!.asked).toMatchObject({ score: 2, words: '<b>It rocks</b>', got: now })
    answer(ctx(box), [KEY, 'how'], {}, sent({ score: '5' })); expect(box.one('order', 'a')!.asked!.score).toBe(2); expect(answer(ctx(box), [KEY, 'else'], {}).status).toBe(404); expect(answer(ctx(box), ['z'.repeat(24)], {}).status).toBe(404)
  })
  it('is closed after two weeks, and nobody who works here gives it on their page', () => {
    const box = asked(); expect(answer(ctx(box, { staff: true }), [KEY, 'how'], {}, sent({ score: '5' })).status).toBe(403); expect(answer(ctx(box, { now: now + 15 * DAY }), [KEY, 'how'], {}, sent({ score: '5' })).status).toBe(409); expect(box.one('order', 'a')!.asked!.got).toBeUndefined()
  })
  it('is written down by somebody else than whoever sold it', () => {
    const box = asked(); expect(answered(box, 'a', { score: 5 }, 'ann', now)).toBe('own'); expect(answered(box, 'a', { score: 4.5 }, 'bob', now)).toBe('score'); expect(answered(box, 'a', { score: 4 }, 'bob', now)).toBeUndefined(); expect(answered(box, 'a', { score: 5 }, 'bob', now)).toBe('said'); expect(box.one('order', 'a')!.asked).toMatchObject({ score: 4, wrote: 'bob' })
  })
  it('is held to all that by the server', () => {
    const box = start(), was = sold(box, 'a', 3), ask = { key: KEY, by: 'ann', at: now }, may = (who_: string, from: Order, part: Partial<Order>) => mayWrite(box, who_, { of: 'order', was: from, now: { ...from, ...part } } as never) === true, done = { ...was, asked: ask }
    expect(may('ann', was, { asked: ask })).toBe(true); expect(may('bob', was, { asked: ask })).toBe(false); expect(may('ann', was, { asked: { ...ask, score: 5, got: now } })).toBe(false); expect(may('ann', was, { asked: { ...ask, key: 'short' } })).toBe(false); expect(may('ann', { ...was, row: 'minh' }, { asked: ask })).toBe(false); expect(may('bot', was, { asked: { ...ask, by: 'bot' } })).toBe(false)
    expect(may('ann', done, { asked: { ...ask, score: 5, got: now, wrote: 'ann' } })).toBe(false); expect(may('bob', done, { asked: { ...ask, score: 5, got: now, wrote: 'bob' } })).toBe(true); expect(may('bob', done, { asked: { ...ask, score: 5, got: now } })).toBe(false); expect(may('bob', done, { asked: undefined })).toBe(false)
    const said = { ...done, asked: { ...ask, score: 1, got: now, wrote: 'bob' } }; expect(may('bob', said, { asked: { ...said.asked, score: 5 } })).toBe(false); expect(may('bob', said, { note: 'x' })).toBe(true)
  })
})
describe('an unhappy answer', () => {
  it('waits for a call until somebody wrote what came of it', () => {
    const box = start(), one = sold(box, 'a', 3); wasAsked(box, one, KEY, 'ann', now - 2000); answered(box, 'a', { score: 2, words: 'It rocks' }, undefined, now - 1000)
    const due = () => everyDue(box, Date.now() + 1000).find((each) => each.why === 'unhappy'); expect(due()).toMatchObject({ id: 'lan', thing: 'Oak table', words: 'It rocks' }); expect(reason(due()!, 'en')).toContain('not happy'); expect(reason(due()!, 'vi')).toContain('Chưa hài lòng')
    rang(box, due()!, 'spoke'); expect(due()).toBeTruthy(); rang(box, due()!, 'skip'); expect(due()).toBeTruthy(); expect(unheard(box)).toHaveLength(1)
    rang(box, due()!, 'spoke', { words: 'We bring a new leg on Monday' }); expect(due()).toBeUndefined(); expect(unheard(box)).toEqual([]); expect(cameOf(box.one('order', 'a')!, box.all('call'))?.words).toContain('new leg')
  })
  it('does not hang on whether they may be written to, and a talk about something else does not end it', () => {
    const box = start(2, { thread: [talk()] }), one = sold(box, 'a', 3); wasAsked(box, one, KEY, 'ann', now - 2000); answered(box, 'a', { score: 1 }, undefined, now - 1000); box.patch('thread', 't', { stop: now })
    rang(box, { id: 'lan', name: 'Lan Ho', why: 'again', row: box.one('row', 'lan')! }, 'spoke', { words: 'About the delivery' }); expect(unheard(box)).toHaveLength(1); expect(everyDue(box, Date.now() + 1000)[0]?.why).toBe('unhappy')
  })
  it('counts in the share, which is only said from five answers', () => {
    const box = start(), give = (n: number, score?: number): Order => ({ ...sold(box, `s${n}`, 3), asked: { key: KEY, by: 'ann', at: now, ...(score ? { score, got: now } : {}) } }), four = [give(1, 5), give(2, 4), give(3, 3), give(4, 1)]
    expect(scoreOf(four)).toEqual({ asked: 4, said: 4, happy: 2, unhappy: 1 }); expect(scoreOf([...four, give(5), give(6, 5)])).toEqual({ asked: 6, said: 5, happy: 3, unhappy: 1, share: 60 })
  })
})
