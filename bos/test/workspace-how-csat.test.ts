// origin: siso build. "How was it?" (talk-14): one question after a case is closed or an order came, by preferred channel,
// one press to answer, never twice in 30 days across orders and cases, figure by week and by person, bad answer becomes something to do today.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import type { Order, Row, Table, Thread } from '../workspace/src/base/model.ts'
import { customersAsks } from '../workspace/src/customers/asks.ts'
import { answered, answeredCase, askDue, askedItems, scoreByPerson, scoreByWeek, toAsk, toAskCases, unheardAll, wasAsked, wasAskedCase } from '../workspace/src/customers/how.ts'
import { newLine, newOrder } from '../workspace/src/order-rules/new.ts'
import { answer } from '../workspace/src/outside/answer.ts'
import type { Ctx } from '../workspace/src/outside/draw.ts'
import { USUAL } from '../workspace/src/send/names.ts'
import { lineUp, stillWanted } from '../workspace/src/server/due.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { openSend } from '../workspace/src/server/send.ts'

const DAY = 86_400_000
const NOW = Date.parse('2026-12-23T12:00:00Z') // Wednesday
const KEY1 = 'c'.repeat(24), KEY2 = 'd'.repeat(24)
const dirs: string[] = []
afterEach(() => { while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true }) })

const PEOPLE: Table = {
  id: 'people', name: 'Customers', one: 'customer', icon: 'Users', order: 1, by: 'ann', at: 1, views: [],
  fields: [
    { id: 'name', name: 'Name', type: 'text' },
    { id: 'phone', name: 'Phone', type: 'phone' },
    { id: 'email', name: 'Email', type: 'email' },
    { id: 'asks', name: 'May be asked how it was', type: 'check' },
  ],
}
const customerRow = (id: string, name: string, phone: string, email: string, asks = true): Row => ({
  id, table: 'people', order: 1, by: 'ann', at: 1, made: 1, values: { name, phone, email, asks },
})
const start = (days: number | undefined = 2, extra: Record<string, unknown> = {}) => {
  const held = bare({ name: 'Oak Studio', currency: 'USD' }, { id: 'ann', name: 'Ann' })
  return new Box({ read: async () => ({}), write: async () => {} }, {
    ...held,
    house: [{ ...held.house![0]!, ...(days ? { asks: { days } } : {}) }],
    person: [...held.person!, { ...held.person![0]!, id: 'bob', name: 'Bob', access: 'member' }],
    table: [PEOPLE],
    row: [customerRow('lan', 'Lan Ho', '+442079460123', 'lan@example.test', true), customerRow('minh', 'Minh Tran', '+442079460156', 'minh@example.test', true)],
    ...extra,
  })
}
const closedCase = (id: string, extra: Partial<Thread> = {}): Thread => ({
  id, wire: 'web', who: { name: 'Lan Ho', phone: '442079460123', handle: 'lan@example.test' },
  row: 'lan', state: 'done', whose: 'bob', read: {}, at: NOW - 1000, made: 1, heard: NOW - 2000, ...extra,
})
const sold = (box: Box, id: string, agoDays: number, extra: Partial<Order> = {}): Order =>
  box.put('order', newOrder(box, {
    id, number: id, who: 'Lan Ho', row: 'lan', by: 'ann', whose: 'ann', currency: 'USD', state: 'over',
    at: NOW - agoDays * DAY, steps: [{ id: `${id}-s`, to: 'over', by: 'ann', at: NOW - agoDays * DAY }],
    lines: [newLine({ id: `${id}-1`, words: 'Oak lamp', count: 1, price: 8000 })], ...extra,
  }))
const ctx = (box: Box, key: string, now = NOW): Ctx => ({
  box, now, key, zone: 'UTC', href: (to: string) => `/o/${to}`, pic: () => undefined, file: (id: string) => id, known: () => false, slow: () => false,
})
const sent = (values: Record<string, string>) => ({ values: Object.fromEntries(Object.entries(values).map(([k, v]) => [k, [v]])), files: {} })

describe('How was it? (talk-14)', () => {
  it('asks in the name of whoever presses, not of the colleague who had the case: the server takes nothing in another name', () => {
    const box = start(2, { thread: [{ ...closedCase('t1'), whose: 'lan' }] }), link = (key: string) => `https://oak.test/o/${key}`
    expect(askDue(box, NOW, link, 't1')).toBe(1)
    expect(box.one('thread', 't1')!.asked?.by).toBe(box.me)
    expect(box.all('turn')[0]).toMatchObject({ by: box.me })
    expect(box.all('turn')[0]!.via).toBeUndefined()
    // Asking how it was opens nothing again.
    expect(box.one('thread', 't1')!.state).toBe('done')

    // By itself it goes in the name of whoever had it.
    const alone = start(2, { thread: [{ ...closedCase('t1'), whose: 'lan' }] })
    expect(askDue(alone, NOW, link)).toBe(1)
    expect(alone.one('thread', 't1')!.asked?.by).toBe('lan')
  })
  it('asks after a case is closed by preferred channel, takes one mark alone as an answer, and respects off-by-default', () => {
    // Off by default when house.asks is not set
    const offBox = start(0, { thread: [closedCase('t1')] })
    expect(toAskCases(offBox, NOW)).toEqual([])

    // On: closed web case goes out in-thread with its page
    const box = start(2, { thread: [closedCase('t1')] })
    expect(toAskCases(box, NOW).map((one) => [one.thread.id, one.way])).toEqual([['t1', 'talk']])
    expect(askDue(box, NOW, (key) => `https://oak.test/o/${key}`)).toBe(1)
    const thread = box.one('thread', 't1')!
    expect(thread.asked?.key).toBeTruthy()
    expect(box.all('turn')).toHaveLength(1)
    expect(box.all('turn')[0]!.words).toContain(thread.asked!.key)

    // Five marks and a button: nothing is sent by choosing alone, so there is time for words and photos
    const key = thread.asked!.key
    const page = answer(ctx(box, key), [key], {})
    expect(page.status).toBe(200)
    expect(page.html.match(/type="radio"/g)).toHaveLength(5); expect(page.html).toMatch(/<button[^>]*>/); expect(page.html).not.toContain('one-press')
    const done = answer(ctx(box, key), [key, 'how'], {}, sent({ score: '5' }))
    expect(done.status).toBe(200)
    expect(box.one('thread', 't1')!.asked).toMatchObject({ score: 5, got: NOW })
  })

  it('routes email-preferred closed cases through send when enabled', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'how-send-')); dirs.push(dir)
    const keep = sqliteKeep(dir)
    const box = start(2, { thread: [closedCase('t-mail', { wire: 'whatsapp', heard: NOW - 3 * DAY, who: { name: 'Minh Tran', handle: 'minh@example.test' }, row: 'minh' })] })
    const sentBodies: string[] = []
    const fakeFetch: typeof fetch = async (_url, init) => {
      sentBodies.push(String(init?.body ?? ''))
      return new Response(JSON.stringify({ id: 'e1' }), { status: 200, headers: { 'content-type': 'application/json' } })
    }
    const vault = { list: async () => [], get: async (id: string) => (id === 'email' ? { key: 're_test', from: 'hi@oak.test' } : null) }
    const send = await openSend({ keep, box, vault, fetch: fakeFetch, wanted: (one) => stillWanted(box, one, NOW), went: () => {} })
    await send.setRules({ ...USUAL, on: { email: true } }, NOW)
    expect(await lineUp(box, send, { now: NOW, link: (k) => `https://oak.test/o/${k}` })).toBe(1)
    expect(box.one('thread', 't-mail')?.asked?.key).toBeTruthy()
    expect(await send.look(() => NOW)).toBe(1)
    expect(sentBodies[0]).toContain('minh@example.test')
    await keep.close()
  })

  it('never asks the same customer twice in thirty days across BOTH orders and closed cases', () => {
    // Asked after a closed case -> blocks an order question for 30 days!
    const box = start(2, { thread: [closedCase('t1')] })
    wasAskedCase(box, box.one('thread', 't1')!, KEY1, 'bob', NOW)
    sold(box, 'o1', 3)
    expect(toAsk(box, NOW)).toEqual([])
    expect(toAsk(box, NOW + 29 * DAY)).toEqual([])
    // After 31 days (with a fresh order), they can be asked again.
    sold(box, 'o2', -28)
    expect(toAsk(box, NOW + 31 * DAY).map((one) => one.order.id)).toEqual(['o2'])

    // Reverse: asked after an order -> blocks a closed case question for 30 days!
    const box2 = start(2, { thread: [closedCase('t2', { at: NOW + 5 * DAY })] })
    const o = sold(box2, 'o3', 3)
    wasAsked(box2, o, KEY2, 'ann', NOW)
    expect(toAskCases(box2, NOW + 5 * DAY)).toEqual([])
  })

  it('computes satisfaction figures by week and by person across orders and cases', () => {
    const box = start(2, {
      thread: [
        closedCase('c1', { whose: 'bob', row: 'lan' }),
        closedCase('c2', { whose: 'bob', row: 'minh', who: { name: 'Minh Tran', phone: '442079460156' } }),
      ],
    })
    const o1 = sold(box, 'o1', 10, { whose: 'ann' })
    const o2 = sold(box, 'o2', 3, { whose: 'ann' })
    const w1 = Date.parse('2026-12-15T10:00:00Z') // week of 2026-12-14
    const w2 = Date.parse('2026-12-22T10:00:00Z') // week of 2026-12-21
    wasAsked(box, o1, KEY1, 'ann', w1); answered(box, 'o1', { score: 5 }, undefined, w1)
    wasAsked(box, o2, KEY2, 'ann', w2); answered(box, 'o2', { score: 2, words: 'Chipped' }, undefined, w2)
    wasAskedCase(box, box.one('thread', 'c1')!, 'e'.repeat(24), 'bob', w2); answeredCase(box, 'c1', { score: 4 }, undefined, w2)
    wasAskedCase(box, box.one('thread', 'c2')!, 'f'.repeat(24), 'bob', w2); answeredCase(box, 'c2', { score: 5 }, undefined, w2)

    const items = askedItems(box)
    expect(items).toHaveLength(4)
    const weeks = scoreByWeek(items)
    expect(weeks.map((w) => [w.week, w.score.said, w.rate])).toEqual([
      ['2026-12-21', 3, 67],
      ['2026-12-14', 1, 100],
    ])
    const people = scoreByPerson(items)
    expect(people.map((p) => [p.person, p.score.said, p.rate, p.score.unhappy])).toEqual([
      ['bob', 2, 100, 0],
      ['ann', 2, 50, 1],
    ])
  })

  it('turns every bad answer (order or closed case) into something to do today until followed up', () => {
    const box = start(2, { thread: [closedCase('c-bad', { whose: 'bob', row: 'minh', who: { name: 'Minh Tran', phone: '442079460156' } })] })
    const o = sold(box, 'o-bad', 3)
    wasAsked(box, o, KEY1, 'ann', NOW - 5000); answered(box, 'o-bad', { score: 1, words: 'Arrived broken' }, undefined, NOW - 4000)
    wasAskedCase(box, box.one('thread', 'c-bad')!, KEY2, 'bob', NOW - 3000); answeredCase(box, 'c-bad', { score: 2, words: 'Slow reply' }, undefined, NOW - 2000)

    expect(unheardAll(box).map((one) => `${one.kind}:${one.id}`)).toEqual(['order:o-bad', 'case:c-bad'])
    const asksEn = customersAsks(box, 'en').filter((a) => a.id.startsWith('unhappy '))
    expect(asksEn).toHaveLength(2)
    expect(asksEn[0]!.title).toContain('Lan Ho')
    expect(asksEn[0]!.line).toContain('Arrived broken')
    expect(asksEn[1]!.title).toContain('Minh Tran')
    expect(asksEn[1]!.line).toContain('Slow reply')

    const asksVi = customersAsks(box, 'vi').filter((a) => a.id.startsWith('unhappy '))
    expect(asksVi[0]!.title).toContain('Liên hệ lại')

    // Following up on the closed case with a human reply clears it from today's asks!
    box.put('turn', { id: 'follow-1', thread: 'c-bad', way: 'out', by: 'bob', at: NOW - 500, words: 'Sorry for the wait — sending a replacement today.' })
    expect(unheardAll(box).map((one) => `${one.kind}:${one.id}`)).toEqual(['order:o-bad'])
    expect(customersAsks(box, 'en').filter((a) => a.id.startsWith('unhappy '))).toHaveLength(1)
  })
})
