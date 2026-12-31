// A link names the order or the verified customer. Form values never choose another one.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Box } from '../workspace/src/base/box.ts'
import { newKey } from '../workspace/src/doors/keys.ts'
import { newLine } from '../workspace/src/order-rules/new.ts'
import { step } from '../workspace/src/after/claim.ts'
import { answer } from '../workspace/src/outside/answer.ts'
import type { Ctx } from '../workspace/src/outside/draw.ts'
import { outsideAsks } from '../workspace/src/outside/asks-kind.ts'
import { draftOf } from '../workspace/src/outside/sites.ts'
import { billNow, changeRepeat, goRound, restRepeat, writeRepeat } from '../workspace/src/repeats/acts.ts'
import { mayWrite } from '../workspace/src/server/sight.ts'
import { open } from '../workspace/src/retainer/acts.ts'
import { left, shop, sold } from './workspace-deliver-kit.ts'

const now = Date.parse('2027-01-01T12:00:00Z'), day = 86_400_000
beforeEach(() => { vi.useFakeTimers({ now }) })
afterEach(() => vi.useRealTimers())
function page(box: Box, key: string, path = '', fields?: Record<string, string | string[]>, known = true) {
  const on: Ctx = { box, now: Date.now(), key, zone: 'UTC', href: (to) => `/o/${to}`, pic: (ref) => ref, file: () => undefined, known: (id) => known && id === 'mine', slow: () => false }
  const values = Object.fromEntries(Object.entries(fields ?? {}).map(([name, value]) => [name, Array.isArray(value) ? value : [value]]))
  return answer(on, path ? [key, path] : [key], {}, fields ? { values, files: {} } : undefined)
}
function fixture() {
  const { box } = shop(), key = newKey(), manage = { skip: true, pause: true, amount: true, stop: true }
  box.put('site', draftOf(box, 'mine', { on: true, returnDays: 14, manage }))
  box.put('thread', { id: 'mine', wire: 'web', row: 'ada', who: { name: 'Ada', phone: '4412345678' }, page: { key, on: true, by: box.me, at: now }, state: 'open', read: {}, typing: {}, at: now, made: now })
  return { box, key }
}
const web = () => ({ key: newKey(), at: now, by: 'me' })
const plan = (box: Box, row = 'ada') => writeRepeat(box, { who: row, row, every: 'month', begins: '2027-01-31', send: false, due: 10, lines: [{ id: 'l', words: row + ' plan', count: 1, price: 2500 }] })
const version = (html: string) => html.match(/name="version" value="([^"]+)"/)?.[1] ?? 'missing'

describe('returning an order', () => {
  it('rejects the whole submission if even one item belongs to a different order', () => {
    const { box } = fixture(), a = sold(box, { web: web(), state: 'over' }), b = sold(box, { web: web(), state: 'over', who: 'Ben' })
    const key = a.web!.key
    expect(page(box, key, 'wrong').html).toContain(`/o/${key}/return`)
    expect(page(box, key, 'return').html).not.toContain(b.lines[0]!.id)
    expect(page(box, key, 'return', { line: [a.lines[0]!.id, b.lines[0]!.id], words: 'Wrong size', way: 'swap' }).status).toBe(422)
    expect(box.all('claim')).toHaveLength(0)
  })
  it('uses the handover day in the shop zone and checks the cutoff again at submit', () => {
    const { box } = fixture()
    box.patch('house', 'house', { zone: 'Asia/Ho_Chi_Minh' })
    const order = sold(box, { web: web(), state: 'over' }), key = order.web!.key
    vi.setSystemTime(now + 14 * day + 5 * 3600000 - 1)
    expect(page(box, key, 'return').html).toContain('14 days after delivery')
    vi.setSystemTime(Date.now() + 1)
    const late = page(box, key, 'return', { line: order.lines[0]!.id, words: 'Too big', way: 'refund' })
    expect(late.status).toBe(409)
    expect(late.html).not.toContain('name="way"')
    expect(box.all('claim')).toHaveLength(0)
  })
  it.each(['refund', 'swap', 'credit'])('opens %s claims once on the last day, with human decisions and no money or stock movement', (way) => {
    const { box } = fixture(), lines = ['mug', 'pan'].map((stock) => newLine({ words: stock, count: 2, price: 1200, stock }))
    const order = sold(box, { web: web(), state: 'over', lines }), key = order.web!.key, shelf = left(box)
    vi.setSystemTime(now + 14 * day)
    const fields = { line: lines.map((one) => one.id), way, words: 'Too big', [`qty-${lines[0]!.id}`]: '1' }
    expect(page(box, key, 'return', { ...fields, [`qty-${lines[0]!.id}`]: '3' }).status).toBe(422)
    expect(page(box, key, 'return', fields).status).toBe(200)
    expect(page(box, key, 'return', fields).status).toBe(422)
    const claims = box.all('claim')
    expect(claims).toHaveLength(2)
    expect(claims[0]).toMatchObject({ state: 'asked', by: '', web: true, order: order.id, requested: { way, count: 1 } })
    expect(outsideAsks(box, 'en').some((ask) => ask.href.includes(claims[0]!.id))).toBe(true)
    expect(step(box, claims[0]!.id, 'in')).toBeUndefined()
    expect(step(box, claims[1]!.id, 'off', { why: 'Used' })).toBeUndefined()
    expect(page(box, claims[0]!.key).html).toContain('Approved')
    expect(page(box, claims[1]!.key).html).toContain('Declined')
    expect(box.one('order', order.id)).toEqual(order)
    expect(box.all('payment')).toEqual([])
    expect(left(box)).toEqual(shelf)
  })
})

describe('managing recurring bills', () => {
  it('requires verification and rejects another customer’s plan even when its id is posted directly', () => {
    const { box, key } = fixture(), a = plan(box), b = plan(box, 'ben'), html = page(box, key).html
    expect(html).toContain('ada plan')
    expect(html).not.toContain('ben plan')
    expect(page(box, key, 'manage', { plan: b.id, version: version(html), action: 'stop' }).status).toBe(404)
    expect(page(box, key, 'manage', { plan: a.id, version: version(html), action: 'pause' }, false).status).toBe(403)
    box.patch('site', 'mine', { manage: { stop: true } })
    expect(page(box, key, 'manage', { plan: a.id, version: version(html), action: 'pause' }).status).toBe(403)
    expect(box.all('repeat')).toEqual([a, b])
  })
  it('skips once on a second press, pauses and resumes, and never lifts a staff hold', () => {
    const { box, key } = fixture(), a = plan(box), send = (action: string, stamp = version(page(box, key).html)) => page(box, key, 'manage', { plan: a.id, version: stamp, action })
    const before = version(page(box, key).html)
    expect(send('skip', before).status).toBe(200)
    expect(send('skip', before).status).toBe(409)
    expect(box.one('repeat', a.id)?.next).toBe('2027-02-28')
    expect(send('pause').html).toContain('Paused')
    expect(send('resume').status).toBe(200)
    expect(box.one('repeat', a.id)?.next).toBe('2027-02-28')
    restRepeat(box, a.id, 'Payment overdue')
    expect(send('resume').status).toBe(403)
  })
  it('stops future bills and keeps the existing unpaid bill due', () => {
    const { box, key } = fixture(), a = plan(box), draft = billNow(box, a.id, false)!
    box.patch('bill', draft.id, { state: 'sent' })
    const bill = box.one('bill', draft.id)
    const done = page(box, key, 'manage', { plan: a.id, action: 'stop', version: version(page(box, key).html) })
    expect(done.html).toContain('Stopped')
    expect(done.html).toContain('still due')
    expect(goRound(box, { now: now + day * 180 })).toBe(0)
    expect(box.all('bill')).toEqual([bill])
    expect(box.all('payment')).toEqual([])
  })
  it('applies an exact price only on owner approval and ignores an old decision', () => {
    const { box, key } = fixture(), a = plan(box), send = (amount: string) => page(box, key, 'manage', { plan: a.id, action: 'amount', amount, line: 'l', version: version(page(box, key).html) })
    expect(send('19.001').status).toBe(422)
    expect(send('19.25').html).toContain('Waiting for approval')
    expect(box.one('repeat', a.id)?.lines).toEqual(a.lines)
    const ask = () => outsideAsks(box, 'en').find((one) => one.href.includes(a.id))!
    const first = ask()
    first.no!.run()
    expect(send('21.00').status).toBe(200)
    first.yes!.run()
    expect(box.one('repeat', a.id)?.lines).toEqual(a.lines)
    const pending = box.one('repeat', a.id)!
    ask().yes!.run()
    const approved = box.one('repeat', a.id)!
    expect(approved.lines[0]?.price).toBe(2100)
    expect(mayWrite(box, box.me, { of: 'repeat', was: pending, now: approved })).toBe(true)
    expect(mayWrite(box, box.me, { of: 'repeat', was: pending, now: { ...approved, lines: a.lines } })).not.toBe(true)
    send('22.00')
    const stale = ask()
    changeRepeat(box, a.id, { lines: a.lines })
    stale.yes!.run()
    expect(box.one('repeat', a.id)?.lines).toEqual(a.lines)
  })
  it('offers only the matching delivery, and never rewrites the sale', () => {
    const { box, key } = fixture(), order = sold(box, { row: 'ada', state: 'over', placed: { way: 'post', phone: '123', pay: 'delivery', thread: 'mine', lang: 'en', again: { next: '2027-01-31', weeks: 2 } } })
    const send = (action: string) => page(box, key, 'manage', { plan: 'delivery/' + order.id, version: version(page(box, key).html), action })
    expect(send('pause').html).toContain('Paused')
    expect(send('resume').status).toBe(200)
    expect(send('skip').html).toContain('2027-02-14')
    expect(send('stop').html).toContain('Stopped')
    expect(box.one('order', order.id)!.lines).toEqual(order.lines)
  })
  it('keeps monthly fees unchanged while the lead reviews them and honours the notice period', () => {
    const { box, key } = fixture()
    const deal = open(box, { who: 'Ada', row: 'ada', whose: box.me, from: '2026-12-01', unit: 'care', many: 0, cents: 15000, rest: 'gone', notice: 14 })
    if (typeof deal === 'string') throw Error(deal)
    box.patch('deal', deal.id, { open: true })
    expect(page(box, key).html).toContain(deal.key)
    const send = (action: string) => page(box, deal.key, 'manage', { plan: deal.id, action, amount: '125', version: version(page(box, deal.key).html) })
    expect(send('amount').status).toBe(200)
    expect(box.one('deal', deal.id)?.asks).toHaveLength(1)
    expect(box.one('deal', deal.id)?.terms).toEqual(deal.terms)
    expect(send('stop').status).toBe(200)
    expect(box.one('deal', deal.id)?.ends?.day).toBe('2027-01-15')
  })
})
