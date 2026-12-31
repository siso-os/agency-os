// origin: siso build. Automatic payment reminders: before, on, and after due day; through send with switches, quiet hours and stop list; stops at once on paid, promised, disputed or told to.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { Box } from '../workspace/src/base/box.ts'
import type { Bill, ChaseRules, House, Person, Start } from '../workspace/src/base/model.ts'
import { chaseDue, chaseReady, chaseStopReason, defaultChase, recordChaseSent, setBillChaseOff, setBillDisputed } from '../workspace/src/debts/chase.ts'
import { hasGone, lineUp, stillWanted } from '../workspace/src/server/due.ts'
import { openSend } from '../workspace/src/server/send.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { USUAL } from '../workspace/src/send/names.ts'
import { minor } from '../workspace/src/money/sums.ts'

const dirs: string[] = []
beforeEach(() => { setLocale('en') })
afterEach(() => { while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true }) })

const HOUSE: House = { id: 'house', name: 'Oak Studio', look: 'slate', mode: 'light', currency: 'USD', zone: 'UTC', lang: 'en', ground: 'plain', places: ['money', 'debts'], me: 'ann' }
const ANN: Person = { id: 'ann', name: 'Ann', role: 'Owner', team: 'Ops', email: 'ann@oak.test', access: 'owner' }
const bill = (id: string, due: string, extra: Partial<Bill> = {}): Bill => ({
  id, way: 'in', number: `INV-${id}`, who: 'River Co', email: 'pay@river.test',
  lines: [{ id: 'l1', words: 'Design work', count: 1, price: 25000 }], tax: '0', currency: 'USD',
  sent: '2026-12-01', due, state: 'sent', by: 'ann', at: Date.parse('2026-12-01T10:00:00Z'), ...extra,
})
const openBox = async (start: Start) => Box.open({ read: async () => start, write: async () => {} }, () => start)

const RULES: ChaseRules = {
  on: true,
  yes: { by: 'ann', at: Date.parse('2026-12-01T10:00:00Z') },
  every: 3,
  ways: ['email', 'sms'],
  steps: [
    { id: 'pre', days: -3, words: 'Soon: {who} {number} {sum} due {due} — {house}' },
    { id: 'due', days: 0, words: 'Today: {who} {number} {sum}' },
    { id: 'late7', days: 7, words: 'Overdue: {who} {number} {sum}' },
  ],
}

describe('automatic payment reminders (money-05)', () => {
  it('stays off by default and waits for a yes on the first round before anything leaves', async () => {
    const b1 = bill('1', '2026-12-10')
    const offBox = await openBox({ house: [HOUSE], person: [ANN], bill: [b1] })
    expect(chaseReady(offBox.one('house', 'house'))).toBe(false)
    expect(chaseDue(offBox, '2026-12-10')).toEqual([])

    const unapproved: ChaseRules = { ...defaultChase('en'), on: true }
    const waitBox = await openBox({ house: [{ ...HOUSE, chase: unapproved }], person: [ANN], bill: [b1] })
    expect(chaseReady(waitBox.one('house', 'house'))).toBe(false)
    expect(chaseDue(waitBox, '2026-12-10')).toEqual([])
    // Preview shows the first round for a yes before anything leaves.
    const preview = chaseDue(waitBox, '2026-12-10', { preview: true })
    expect(preview).toHaveLength(1)
    expect(preview[0]!.way).toBe('email')
    expect(preview[0]!.to).toBe('pay@river.test')
    expect(preview[0]!.words).toContain('INV-1')
  })

  it('fires before the due day, on the day, and after it in the owner words, respecting spacing and repeat', async () => {
    const b1 = bill('1', '2026-12-10')
    const box = await openBox({ house: [{ ...HOUSE, chase: { ...RULES, repeat: true } }], person: [ANN], bill: [b1] })

    // 4 days before due -> not yet
    expect(chaseDue(box, '2026-12-06')).toEqual([])
    // 3 days before due -> fires 'pre'
    const pre = chaseDue(box, '2026-12-07')
    expect(pre).toHaveLength(1)
    expect(pre[0]!.key).toBe('pre')
    expect(pre[0]!.words).toContain('Soon: River Co INV-1')
    expect(pre[0]!.words).toContain('Oak Studio')
    recordChaseSent(box, '1', { step: 'pre', days: -3, way: 'email', to: 'pay@river.test', at: Date.parse('2026-12-07T09:00:00Z'), words: pre[0]!.words })

    // Too soon (2 days later, every=3) -> blocked by spacing
    expect(chaseDue(box, '2026-12-09')).toEqual([])
    // On due day (3 days later) -> fires 'due'
    const onDay = chaseDue(box, '2026-12-10')
    expect(onDay).toHaveLength(1)
    expect(onDay[0]!.key).toBe('due')
    recordChaseSent(box, '1', { step: 'due', days: 0, way: 'email', to: 'pay@river.test', at: Date.parse('2026-12-10T09:00:00Z'), words: onDay[0]!.words })

    // 7 days after due -> fires 'late7'
    const late = chaseDue(box, '2026-12-17')
    expect(late).toHaveLength(1)
    expect(late[0]!.key).toBe('late7')
    recordChaseSent(box, '1', { step: 'late7', days: 7, way: 'email', to: 'pay@river.test', at: Date.parse('2026-12-17T09:00:00Z'), words: late[0]!.words })

    // Repeat after last step respects `every` (3 days): day 19 blocked, day 20 fires repeat #1
    expect(chaseDue(box, '2026-12-19')).toEqual([])
    const rep = chaseDue(box, '2026-12-20')
    expect(rep).toHaveLength(1)
    expect(rep[0]!.key).toBe('late7.r1')
    // Three more at most: after that a person has to ring.
    for (const [n, day] of ['2026-12-20', '2026-12-23', '2026-12-26'].entries()) { expect(chaseDue(box, day)[0]!.key).toBe(`late7.r${n + 1}`); recordChaseSent(box, '1', { step: `late7.r${n + 1}`, days: 7, way: 'email', to: 'pay@river.test', at: Date.parse(`${day}T09:00:00Z`), words: '' }) }
    expect(chaseDue(box, '2026-12-29')).toEqual([]); expect(chaseDue(box, '2027-03-01')).toEqual([])
  })

  it('stops at once when paid, promised, disputed, or told to', async () => {
    const bPaid = bill('paid', '2026-12-01', { state: 'paid' })
    const bPartPaid = bill('fullpay', '2026-12-01')
    const bPromised = bill('prom', '2026-12-01', { who: 'Prom Co', email: 'p@prom.test' })
    const bDisputed = bill('disp', '2026-12-01', { who: 'Disp Co', email: 'd@disp.test' })
    const bMuted = bill('mute', '2026-12-01', { who: 'Mute Co', email: 'm@mute.test' })
    const bStopThread = bill('stop', '2026-12-01', { who: 'Stop Co', email: 'stop@co.test' })
    const bOpen = bill('open', '2026-12-01', { who: 'Open Co', email: 'o@open.test' })

    const box = await openBox({
      house: [{ ...HOUSE, chase: RULES }],
      person: [ANN],
      bill: [bPaid, bPartPaid, bPromised, bDisputed, bMuted, bStopThread, bOpen],
      payment: [{ id: 'pay1', dir: 'in', way: 'transfer', for: 'rest', amount: 25000, currency: 'USD', bill: 'fullpay', by: 'ann', at: Date.parse('2026-12-05T10:00:00Z') }],
      call: [{ id: 'c1', to: '~prom co', name: 'Prom Co', why: 'late', how: 'spoke', by: 'ann', at: Date.parse('2026-12-05T10:00:00Z'), again: '2026-12-15', word: true, owed: { went: 'promised', currency: 'USD', promised: 25000 } }],
      thread: [{ id: 't1', wire: 'web', state: 'open', stop: Date.parse('2026-12-02T10:00:00Z'), who: { name: 'Stop Co', handle: 'stop@co.test' }, read: {}, made: 1, at: Date.parse('2026-12-02T10:00:00Z') }],
    })
    setBillDisputed(box, 'disp', true, 'Wrong quantity')
    setBillChaseOff(box, 'mute', true)

    expect(chaseStopReason(box, box.one('bill', 'paid')!, '2026-12-10')).toBe('paid')
    expect(chaseStopReason(box, box.one('bill', 'fullpay')!, '2026-12-10')).toBe('paid')
    expect(chaseStopReason(box, box.one('bill', 'prom')!, '2026-12-10')).toBe('promised')
    expect(chaseStopReason(box, box.one('bill', 'disp')!, '2026-12-10')).toBe('disputed')
    expect(chaseStopReason(box, box.one('bill', 'mute')!, '2026-12-10')).toBe('stopped')
    expect(chaseStopReason(box, box.one('bill', 'stop')!, '2026-12-10')).toBe('stopped')
    expect(chaseStopReason(box, box.one('bill', 'open')!, '2026-12-10')).toBeNull()

    const due = chaseDue(box, '2026-12-10')
    expect(due.map((one) => one.bill.id)).toEqual(['open'])
  })

  it('asks for what is still to come: not for money that is on its way to us', async () => {
    const box = await openBox({ house: [{ ...HOUSE, chase: RULES }], person: [ANN], bill: [bill('whole', '2026-12-01', { who: 'Whole Co', email: 'w@whole.test' }), bill('some', '2026-12-01', { who: 'Some Co', email: 's@some.test' })] })
    const sent = (id: string, of: string, cents: number) => box.put('transit', { id, how: 'transfer', bill: of, cents, currency: 'USD', on: '2026-12-09', by: 'ann', at: Date.parse('2026-12-09T10:00:00Z') })
    expect(chaseDue(box, '2026-12-10').map((one) => [one.bill.id, one.owes]).sort()).toEqual([['some', 25_000], ['whole', 25_000]])
    sent('t1', 'whole', 25_000); sent('t2', 'some', 10_000)
    expect(chaseStopReason(box, box.one('bill', 'whole')!, '2026-12-10')).toBe('promised')
    expect(chaseDue(box, '2026-12-10').map((one) => [one.bill.id, one.owes])).toEqual([['some', 15_000]])
  })
  it('goes through send with switches, quiet hours, stop list, re-checks before sending, and records on the bill', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'chase-send-')); dirs.push(dir)
    const keep = sqliteKeep(dir)
    const b1 = bill('s1', '2026-12-10', { email: 'go@river.test' })
    const b2 = bill('s2', '2026-12-10', { who: 'Paid Midflight', email: 'mid@river.test' })
    const box = await openBox({ house: [{ ...HOUSE, chase: RULES }], person: [ANN], bill: [b1, b2] })
    const sent: string[] = []
    const fakeFetch: typeof fetch = async (_url, init) => {
      sent.push(String(init?.body ?? ''))
      return new Response(JSON.stringify({ id: `msg-${sent.length}` }), { status: 200, headers: { 'content-type': 'application/json' } })
    }
    const vault = {
      list: async () => [],
      get: async (id: string) => (id === 'email' ? { key: 're_test', from: 'billing@oak.test' } : null),
    }
    let clock = Date.parse('2026-12-10T22:30:00Z') // inside quiet hours (21:00–08:00)
    const send = await openSend({
      keep, box, vault, fetch: fakeFetch,
      wanted: (one) => stillWanted(box, one, clock),
      went: (one) => hasGone(box, one, clock),
    })
    // Switch off -> queues nothing
    expect(await lineUp(box, send, { now: clock })).toBe(0)
    // Turn email switch on -> queues both
    await send.setRules({ ...USUAL, on: { email: true } }, clock)
    expect(await lineUp(box, send, { now: clock })).toBe(2)
    // Quiet hours -> sends nothing yet
    expect(await send.look(() => clock)).toBe(0)
    expect(sent).toHaveLength(0)

    // Bill s2 gets paid while sitting in the queue -> dropped when morning comes!
    box.patch('bill', 's2', { state: 'paid', paid: '2026-12-11' })
    clock = Date.parse('2026-12-11T09:00:00Z')
    expect(await send.look(() => clock)).toBe(1)
    expect(sent).toHaveLength(1)
    expect(sent[0]).toContain('go@river.test')
    // Recorded on the bill so it shows on the bill and on Who owes!
    expect(box.one('bill', 's1')?.chase?.sent).toHaveLength(1)
    expect(box.one('bill', 's1')?.chase?.sent?.[0]).toMatchObject({ step: 'due', way: 'email', to: 'go@river.test' })
    expect(box.one('bill', 's2')?.chase?.sent).toBeUndefined()
    await keep.close()
  })

  it('never sends twice for one day even in non-UTC timezones and drops mid-flight when paid by payment record', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'chase-once-')); dirs.push(dir)
    const keep = sqliteKeep(dir)
    const vnHouse: House = { ...HOUSE, zone: 'Asia/Ho_Chi_Minh', chase: { ...RULES, every: 1, repeat: true } }
    const b1 = bill('vn1', '2026-12-01', { email: 'vn1@river.test' })
    const b2 = bill('vn2', '2026-12-01', { who: 'Paid By Transfer', email: 'vn2@river.test' })
    const box = await openBox({ house: [vnHouse], person: [ANN], bill: [b1, b2] })
    const sent: string[] = []
    const fakeFetch: typeof fetch = async (_url, init) => {
      sent.push(String(init?.body ?? ''))
      return new Response(JSON.stringify({ id: `m-${sent.length}` }), { status: 200, headers: { 'content-type': 'application/json' } })
    }
    const vault = { list: async () => [], get: async (id: string) => (id === 'email' ? { key: 're_test', from: 'billing@oak.test' } : null) }
    // 2026-12-10 08:30 in Asia/Ho_Chi_Minh (UTC+7) = 2026-12-10T01:30:00Z; wait: test 01:00 local (previous UTC day!) with quiet hours off.
    let clock = Date.parse('2026-12-09T18:00:00Z') // 2026-12-10 01:00 in Asia/Ho_Chi_Minh
    const send = await openSend({
      keep, box, vault, fetch: fakeFetch,
      wanted: (one) => stillWanted(box, one, clock),
      went: (one) => hasGone(box, one, clock),
    })
    await send.setRules({ ...USUAL, on: { email: true }, quiet: { from: '03:00', until: '04:00' } }, clock)
    expect(await lineUp(box, send, { now: clock })).toBe(2)
    // Running lineUp a second time on the same day queues nothing extra.
    expect(await lineUp(box, send, { now: clock + 60_000 })).toBe(0)
    // Bill vn2 is paid via a payment record (state still 'sent') before send.look runs -> dropped!
    box.put('payment', { id: 'p-vn2', dir: 'in', way: 'transfer', for: 'rest', amount: 25000, currency: 'USD', bill: 'vn2', by: 'ann', at: clock })
    expect(await send.look(() => clock)).toBe(1)
    expect(sent).toHaveLength(1)
    expect(sent[0]).toContain('vn1@river.test')

    // Later the SAME local day (2026-12-10 15:00 Asia/Ho_Chi_Minh = 2026-12-10T08:00:00Z, now UTC day 10!): still NEVER sends a second time for that day!
    clock = Date.parse('2026-12-10T08:00:00Z')
    expect(await lineUp(box, send, { now: clock })).toBe(0)
    expect(await send.look(() => clock)).toBe(0)
    expect(sent).toHaveLength(1)
    await keep.close()
  })

  it('speaks of what is owed at the moment it goes: a part paid in between takes the old sum back and sends the new one', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'chase-part-')); dirs.push(dir)
    const keep = sqliteKeep(dir), box = await openBox({ house: [{ ...HOUSE, chase: { ...defaultChase('en'), ...{ on: true, yes: RULES.yes } } }], person: [ANN], bill: [bill('p1', '2026-12-10', { email: 'pay@river.test' })],
      letter: [{ id: 'let', key: 'key-of-the-letter', on: { of: 'bill', id: 'p1' }, sheet: {} as never, hash: '', who: 'River Co', by: 'ann', at: 1 }] })
    const sent: string[] = [], now = Date.parse('2026-12-10T10:00:00Z'), link = (key: string) => `https://oak.test/o/${key}`
    const send = await openSend({
      keep, box, vault: { list: async () => [], get: async (id: string) => (id === 'email' ? { key: 're_test', from: 'billing@oak.test' } : null) },
      fetch: (async (_url: string, init?: RequestInit) => { sent.push(String(init?.body ?? '')); return new Response(JSON.stringify({ id: `m-${sent.length}` }), { status: 200, headers: { 'content-type': 'application/json' } }) }) as typeof fetch,
      wanted: (one) => stillWanted(box, one, now), went: (one) => hasGone(box, one, now),
    })
    await send.setRules({ ...USUAL, on: { email: true }, quiet: { from: '03:00', until: '04:00' } }, now)
    expect(await lineUp(box, send, { now, link })).toBe(1)
    const owed = chaseDue(box, '2026-12-10')[0]!.owes
    box.put('payment', { id: 'part', dir: 'in', way: 'transfer', for: 'rest', amount: 10_000, currency: 'USD', bill: 'p1', by: 'ann', at: now })
    expect(await send.look(() => now)).toBe(0); expect(sent).toHaveLength(0)
    expect(await lineUp(box, send, { now, link })).toBe(1); expect(await send.look(() => now)).toBe(1)
    expect(sent).toHaveLength(1); expect(sent[0]).toContain('10 December 2026'); expect(sent[0]).not.toContain('2026-12-10'); expect(sent[0]).toContain('https://oak.test/o/key-of-the-letter')
    expect(sent[0]).toContain(minor(owed - 10_000, 'USD', undefined, true)); expect(sent[0]).not.toContain(minor(owed, 'USD', undefined, true))
    expect(box.one('bill', 'p1')?.chase?.sent?.map((one) => one.step)).toEqual(['on-day'])
    await keep.close()
  })
})
