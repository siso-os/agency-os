import { describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import type { Bill, Held } from '../workspace/src/base/model.ts'
import { mayWrite } from '../workspace/src/server/sight.ts'
import { lineUp, stillWanted } from '../workspace/src/server/due.ts'
import { paperOf } from '../workspace/src/print/papers.ts'
import { billNow, billsOf, changeRepeat, endRepeat, goRound, lateOf, repeatBill, restRepeat, skipRepeat, toMail, wakeRepeat, writeRepeat, type NewRepeat } from '../workspace/src/repeats/acts.ts'
import { billMail } from '../workspace/src/repeats/mail.ts'
import { spanWords } from '../workspace/src/repeats/span.ts'
import { differs, monthly, movement, nextAfter, nextFrom, nth, spanOf } from '../workspace/src/repeats/terms.ts'

const DAY = 86_400_000, noon = (day: string) => Date.parse(`${day}T12:00:00Z`)
function house(more: Partial<Held> = {}): Box {
  const held = { ...bare({ name: 'Test House', currency: 'USD', zone: 'UTC' }, { id: 'ann', name: 'Ann' }), ...more } as Held
  const box = new Box({ rules: true, read: async () => held, write: async () => {} }, held)
  box.me = 'ann'
  return box
}
const care: NewRepeat = { who: 'Fable Lets', email: 'pay@fable.example', lines: [{ id: 'l', words: 'Care plan', count: 1, price: 45_000 }], tax: '20', every: 'month', begins: '2026-11-01', due: 14, send: true }
const line = (price: number) => [{ id: 'l', words: 'Care plan', count: 1, price }]

describe('the days of a bill that repeats', () => {
  it('counts from its first day, so the 31st comes back after a short month', () => {
    expect([0, 1, 2, 3, 13].map((n) => nth('2027-01-31', 'month', n))).toEqual(['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30', '2028-02-29'])
    expect([1, 2, 3].map((n) => nth('2026-11-30', 'quarter', n))).toEqual(['2027-02-28', '2027-05-30', '2027-08-30'])
    expect(nth('2028-02-29', 'year', 1)).toBe('2029-02-28'); expect(nth('2028-02-29', 'year', 4)).toBe('2032-02-29')
    expect(nth('2026-12-28', 'week', 2)).toBe('2027-01-11'); expect(nth('2026-01-15', 'month', -1)).toBe('2025-12-15')
  })
  it('finds the next one from any day, on it, before it and long after it', () => {
    expect(nextAfter('2027-01-31', 'month', '2027-02-28')).toBe('2027-03-31'); expect(nextAfter('2027-01-31', 'month', '2027-02-27')).toBe('2027-02-28')
    expect(nextFrom('2027-01-31', 'month', '2027-02-28')).toBe('2027-02-28'); expect(nextFrom('2027-01-15', 'month', '2026-11-20')).toBe('2026-12-15')
    // Every day of three years, each rhythm: the next is later, and there is none between.
    for (const every of ['week', 'month', 'quarter', 'year'] as const) for (let n = 0; n < 1100; n += 1) {
      const day = new Date(noon('2026-01-01') + n * DAY).toISOString().slice(0, 10), next = nextAfter('2026-01-31', every, day), on = nextFrom('2026-01-31', every, day)
      expect(next > day && on >= day && (on === day || on === next), `${every} ${day} ${on} ${next}`).toBe(true)
    }
  })
  it('says which days a bill is for, ahead or behind', () => {
    const one = { from: '2026-12-01', every: 'month' as const }
    expect(spanOf(one, '2027-01-01')).toEqual({ from: '2027-01-01', until: '2027-01-31' })
    expect(spanOf({ ...one, behind: true }, '2027-01-01')).toEqual({ from: '2026-12-01', until: '2026-12-31' })
    expect(spanWords({ from: '2027-01-01', until: '2027-01-31' }, 'en')).toBe('January 2027'); expect(spanWords({ from: '2027-01-01', until: '2027-12-31' }, 'vi')).toBe('2027')
    expect(spanWords({ from: '2027-01-17', until: '2027-02-16' }, 'en')).toMatch(/17 January.*16 February 2027/)
  })
})

describe('what they are worth a month', () => {
  it('is before tax and by twelve', () => {
    const one = { lines: line(120_000), tax: '20' }
    expect(monthly({ ...one, every: 'month' })).toBe(120_000); expect(monthly({ ...one, every: 'quarter' })).toBe(40_000); expect(monthly({ ...one, every: 'year' })).toBe(10_000); expect(monthly({ ...one, every: 'week' })).toBe(520_000)
    expect(monthly({ ...one, every: 'month', taxIn: true })).toBe(100_000)
  })
  it('adds up month after month: what began, grew, shrank and left is what the end moved by', () => {
    const at = (day: string) => noon(day), step = (to: 'on' | 'changed' | 'rest' | 'end', day: string, month: number) => ({ to, by: 'ann', at: at(day), month })
    const all = [{ steps: [step('on', '2026-10-05', 500), step('changed', '2026-11-10', 700)] }, { steps: [step('on', '2026-10-20', 300), step('end', '2026-12-02', 0)] }, { steps: [step('on', '2026-11-02', 100), step('rest', '2026-11-20', 0), step('on', '2026-12-05', 80)] }]
    const months = ['2026-10', '2026-11', '2026-12'].map((month, n) => ({ month, from: Date.parse(`${month}-01T00:00:00Z`), until: Date.parse(['2026-11-01', '2026-12-01', '2027-01-01'][n]!) }))
    const said = movement(all, months)
    expect(said).toEqual([{ month: '2026-10', began: 800, more: 0, less: 0, left: 0, end: 800, many: 2 }, { month: '2026-11', began: 0, more: 200, less: 0, left: 0, end: 1000, many: 2 }, { month: '2026-12', began: 80, more: 0, less: 0, left: 300, end: 780, many: 2 }])
    said.reduce((was, one) => { expect(was + one.began + one.more - one.less - one.left).toBe(one.end); return one.end }, 0)
  })
})

describe('the bills it writes', () => {
  it('writes each one once, however often it looks and however long it slept', () => {
    const box = house(), one = writeRepeat(box, care)
    expect(goRound(box, { now: noon('2026-10-31'), mails: true })).toBe(0)
    expect(goRound(box, { now: noon('2026-11-01'), mails: true })).toBe(1); expect(goRound(box, { now: noon('2026-11-01'), mails: true })).toBe(0)
    expect(goRound(box, { now: noon('2027-02-03'), mails: true })).toBe(3)
    const bills = billsOf(box, one.id)
    expect(bills.map((bill) => bill.span!.from)).toEqual(['2027-02-01', '2027-01-01', '2026-12-01', '2026-11-01'])
    expect(new Set(bills.map((bill) => bill.number)).size).toBe(4)
    expect(bills[3]).toMatchObject({ state: 'sent', sent: '2026-11-01', due: '2026-11-15', who: 'Fable Lets', tax: '20' })
    expect(box.all('letter')).toHaveLength(4); expect(box.one('repeat', one.id)!.next).toBe('2027-03-01')
    // The same day again, after a copy was put back: the bill is there already.
    box.patch('repeat', one.id, { next: '2027-02-01' }); goRound(box, { now: noon('2027-02-03'), mails: true })
    expect(billsOf(box, one.id)).toHaveLength(4)
  })
  it('lies ready as a draft and tells somebody when nothing can leave by itself', () => {
    const box = house(); writeRepeat(box, { ...care, email: undefined }); writeRepeat(box, { ...care, who: 'Saffron', send: false })
    goRound(box, { now: noon('2026-11-01'), mails: true })
    expect(box.all('bill').map((bill) => bill.state)).toEqual(['draft', 'draft']); expect(box.all('letter')).toHaveLength(0)
    expect(box.all('notice').map((one) => one.words).sort()).toEqual(['The bill for Fable Lets is ready, but there is no address to send it to', 'The bill for Saffron is ready to send'])
    const off = house(); writeRepeat(off, care); goRound(off, { now: noon('2026-11-01'), mails: false }); expect(off.all('bill')[0]!.state).toBe('draft')
  })
  it('asks for a part of the first month, to the cent, and for whole ones after it', () => {
    const box = house(), one = writeRepeat(box, { ...care, begins: '2026-11-17', from: '2026-12-01', part: true, once: [{ id: 's', words: 'Set-up', count: 1, price: 10_000 }] })
    goRound(box, { now: noon('2026-12-01'), mails: true })
    const [whole, first] = billsOf(box, one.id)
    expect(first!.span).toEqual({ from: '2026-11-17', until: '2026-11-30' }); expect(first!.lines.map((each) => [each.words, each.price])).toEqual([['Care plan', 21_000], ['Set-up', 10_000]])
    expect(whole!.lines.map((each) => each.price)).toEqual([45_000]); expect(whole!.span).toEqual({ from: '2026-12-01', until: '2026-12-31' })
  })
  it('for time that has passed, waits until some has, and asks for the first days as a part', () => {
    const box = house(), late = writeRepeat(box, { ...care, begins: '2026-12-17', from: '2027-01-01', part: true, behind: true }), whole = writeRepeat(box, { ...care, begins: '2026-12-01', behind: true })
    expect([late.next, whole.next]).toEqual(['2027-01-01', '2027-01-01']); expect(goRound(box, { now: noon('2026-12-20'), mails: true })).toBe(0)
    goRound(box, { now: noon('2027-02-01'), mails: true })
    expect(billsOf(box, late.id).map((one) => [one.span, one.lines[0]!.price]).reverse()).toEqual([[{ from: '2026-12-17', until: '2026-12-31' }, Math.round((45_000 * 15) / 31)], [{ from: '2027-01-01', until: '2027-01-31' }, 45_000]])
    expect(billsOf(box, whole.id).map((one) => one.span!.from).reverse()).toEqual(['2026-12-01', '2027-01-01'])
  })
  it('ends after its last day, rests when too much is late, and goes on without asking for the rest', () => {
    const box = house(), short = writeRepeat(box, { ...care, until: '2026-12-15' }), slow = writeRepeat(box, { ...care, who: 'Slow Ltd', stopAt: 2 })
    goRound(box, { now: noon('2027-01-01'), mails: true })
    expect(box.one('repeat', short.id)).toMatchObject({ state: 'end' }); expect(billsOf(box, short.id)).toHaveLength(2)
    // Written on 1 January, all of them: none is late yet.
    expect(billsOf(box, slow.id)).toHaveLength(3); expect(lateOf(box, slow.id, '2027-01-20')).toHaveLength(3)
    goRound(box, { now: noon('2027-02-01'), mails: true })
    expect(box.one('repeat', slow.id)).toMatchObject({ state: 'rest', next: '2027-02-01' }); expect(box.one('repeat', slow.id)!.steps.at(-1)).toMatchObject({ month: 0, why: '3 bills are not paid' })
    expect(goRound(box, { now: noon('2027-04-02'), mails: true })).toBe(0)
    wakeRepeat(box, slow.id, noon('2027-04-02')); expect(box.one('repeat', slow.id)).toMatchObject({ state: 'on', next: '2027-05-01' })
  })
  it('a change counts from the next bill; asked for now, the rest of the month is one line on it, more or less', () => {
    const box = house(), one = writeRepeat(box, { ...care, begins: '2026-12-01' }); goRound(box, { now: noon('2026-12-01'), mails: true })
    // 10 December: 22 of 31 days are left.
    expect(differs(box.one('repeat', one.id)!, line(76_000), '2026-12-10')).toBe(22_000); expect(differs(box.one('repeat', one.id)!, line(14_000), '2026-12-10')).toBe(-22_000)
    changeRepeat(box, one.id, { lines: line(76_000) }, { now: true, words: 'The rest of December' }, noon('2026-12-10'))
    expect(box.one('repeat', one.id)!.steps.map((each) => [each.to, each.month])).toEqual([['on', 45_000], ['changed', 76_000]])
    goRound(box, { now: noon('2027-01-01'), mails: true }); goRound(box, { now: noon('2027-02-01'), mails: true })
    expect(billsOf(box, one.id).map((bill) => bill.lines.map((each) => each.price))).toEqual([[76_000], [76_000, 22_000], [45_000]])
    changeRepeat(box, one.id, { every: 'year' }, {}, noon('2027-02-02')); expect(box.one('repeat', one.id)).toMatchObject({ every: 'year', from: '2027-03-01', next: '2027-03-01' })
  })
  it('skips one, bills one early, stops, and begins from a bill that is there', () => {
    const box = house(), one = writeRepeat(box, { ...care, begins: '2027-01-01' })
    skipRepeat(box, one.id); expect(box.one('repeat', one.id)!.next).toBe('2027-02-01')
    expect(billNow(box, one.id, true, noon('2027-01-20'))).toMatchObject({ state: 'sent', sent: '2027-01-20', span: { from: '2027-02-01', until: '2027-02-28' } }); expect(box.one('repeat', one.id)!.next).toBe('2027-03-01')
    restRepeat(box, one.id); expect(goRound(box, { now: noon('2027-03-01'), mails: true })).toBe(0); endRepeat(box, one.id, 'They moved'); expect(billNow(box, one.id, true)).toBeUndefined()
    const bill: Bill = { id: 'b', way: 'in', number: 'INV-7', who: 'Fable Inn', email: 'x@y.example', lines: line(9_900), tax: '20', currency: 'USD', sent: '2026-12-31', due: '2027-01-10', state: 'sent', by: 'ann', at: 1 }
    box.put('bill', bill); const again = repeatBill(box, bill, 'month', noon('2027-01-05'))
    expect(again).toMatchObject({ from: '2026-12-31', next: '2027-01-31', due: 10, send: true }); expect(box.one('bill', 'b')!.repeat).toBe(again.id); expect(billsOf(box, again.id)).toHaveLength(1)
    const draft = repeatBill(box, box.put('bill', { ...bill, id: 'd', state: 'draft', email: undefined, sent: '2027-01-05', due: '2027-01-05' }), 'month', noon('2027-01-05')); expect(draft).toMatchObject({ next: '2027-02-05', send: false, due: 0 })
  })
})

describe('how it leaves the house', () => {
  it('goes by mail once, with its period and the address of its paper, and not after it was paid', async () => {
    const now = noon('2026-12-01'), box = house(), one = writeRepeat(box, { ...care, begins: '2026-12-01' }); goRound(box, { now, mails: true })
    const bill = billsOf(box, one.id)[0]!, sent: { once: string; to: string; head?: string; words: string }[] = []
    const send = { rules: async () => ({ on: { email: true } }), since: () => 0, add: async (post: (typeof sent)[number]) => { if (sent.some((each) => each.once === post.once)) return { why: 'twice' }; sent.push(post); return { id: post.once } } }
    for (let n = 0; n < 2; n += 1) await lineUp(box, send as never, { now: now + n * 60_000, link: (key) => `https://house.example/o/${key}` })
    expect(sent).toHaveLength(1); expect(sent[0]).toMatchObject({ to: 'pay@fable.example', head: 'Test House: Invoice INV-0001, December 2026' })
    expect(sent[0]!.words).toContain('$540, to be paid by 15 December 2026'); expect(sent[0]!.words).toContain(`https://house.example/o/${box.all('letter')[0]!.key}`)
    const leaving = { kind: 'repeat', about: bill.id, once: sent[0]!.once } as never
    expect(stillWanted(box, leaving, now)).toBe(true); box.patch('bill', bill.id, { state: 'paid', paid: '2026-12-01' }); expect(stillWanted(box, leaving, now)).toBe(false); expect(toMail(box, (key) => key, now)).toEqual([])
    expect(billMail({ name: 'Nhà', lang: 'vi', currency: 'VND' }, { bill, to: '', link: 'x' }).head).toBe('Nhà: Hoá đơn INV-0001, tháng 12 năm 2026')
    expect(JSON.stringify(paperOf(box, { of: 'bill', id: bill.id })!.blocks)).toContain('December 2026')
  })
  it('refuses a rhythm that cannot be counted, and a history that was rewritten', () => {
    const box = house(), one = writeRepeat(box, care), as = (now: typeof one | null, was: typeof one | null = one) => mayWrite(box, 'ann', { of: 'repeat', id: one.id, was, now } as never)
    expect(as(one, null)).toBe(true)
    for (const wrong of [{ next: '2026-02-30x' }, { due: -1 }, { every: 'moon' }, { lines: [] }, { lines: line(10.5) }, { stopAt: 0 }, { who: ' ' }]) expect(as({ ...one, ...wrong } as never), JSON.stringify(wrong)).not.toBe(true)
    expect(as({ ...one, steps: [{ ...one.steps[0]!, month: 1 }] })).not.toBe(true); expect(as({ ...one, state: 'rest' })).not.toBe(true); expect(as({ ...one, note: 'Thank you' })).toBe(true)
  })
})
