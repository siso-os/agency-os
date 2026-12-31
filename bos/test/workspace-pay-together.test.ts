// @vitest-environment jsdom
// A month that was agreed twice: what stands beside the sum before anybody presses, one press that pays all of it, and one that takes all of it back.
import { act, createElement as h, Fragment, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@siso-blocks/bos'
import { setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { PayRun, Person } from '../workspace/src/base/model.ts'
import { inDays } from '../workspace/src/money/sums.ts'
import { agree, askPay, correctRunPayment, payAll, payRunPart, setPaid, unpayAll } from '../workspace/src/pay/acts.ts'
import { Month, type Does } from '../workspace/src/pay/month.tsx'
import { agreedIn, countMonth, paidLast, runBalance, standsOf, wrongRun } from '../workspace/src/pay/run.ts'

const base = { by: 'ann', at: 1 }, person = (id: string, part: Partial<Person> = {}): Person => ({ id, name: id, role: '', team: '', email: '', access: 'member', ...part })
const today = inDays(0), end = new Date(`${today.slice(0, 7)}-01T12:00:00Z`); end.setUTCDate(0)
const month = end.toISOString().slice(0, 7), EXTRA = [200_00, 50_00]
/** Eve asks and Ann agrees: the month, and as many corrections of it. */
function agreed(corrections: number, lang: 'en' | 'vi' = 'en') {
  setLocale(lang); const first = bare({ name: 'Shop', currency: 'EUR', lang }, { id: 'ann', name: 'Ann' })
  const all = { ...first, person: [...first.person!, person('bob', { boss: 'ann' }), person('eve', { access: 'owner' })], terms: [{ ...base, id: 'bob terms', who: 'bob', from: '2020-01-01', is: 'month' as const, cents: 3000_00 }] }, box = new Box(memorySource(all), all)
  for (let n = 0; n <= corrections; n++) {
    const once = n ? [{ id: `extra ${n}`, who: 'bob', words: 'Bonus', cents: EXTRA[n - 1]! }] : []
    box.me = 'eve'; expect(askPay(box, countMonth(box, month, once), once, 'It was left out')).toBeUndefined()
    box.me = 'ann'; expect(agree(box, `${month}.${n + 1}`)).toBeUndefined()
  }
  return box
}
const runs = (box: Box) => agreedIn(box, month), ids = (box: Box) => runs(box).map((one) => one.id), due = (box: Box) => standsOf({ agreed: runs(box), count: { lines: [] } }).due
/** What the server says to every change between the two: it judges each of them again. */
const judged = (box: Box, was: readonly PayRun[]) => runs(box).map((one, n) => wrongRun(box, was[n]!, one, box.me))

describe('the page of a month', () => {
  let host: HTMLElement, root: ReturnType<typeof createRoot>
  const settle = () => act(async () => { await vi.dynamicImportSettled(); await new Promise((then) => { setTimeout(then, 60) }) })
  const Page = () => { const [does, setDoes] = useState<Does>(null); return h(Fragment, null, does, h(Month, { month, today, open: null, onDoes: setDoes })) }
  const show = async (box: Box) => { await act(async () => { root.render(h(ToastProvider, null, h(BoxContext, { value: box }, h(Page)))) }); await settle() }
  const says = (one: Element) => one.getAttribute('aria-label') || one.textContent!, press = async (one: HTMLElement | undefined) => { expect(one).toBeTruthy(); await act(async () => { one!.click() }); await settle() }
  const button = (name: RegExp) => [...host.querySelectorAll('button')].find((one) => name.test(says(one))), more = async () => { await press(host.querySelector<HTMLElement>('[data-more-menu]') ?? undefined); return [...document.querySelectorAll<HTMLElement>('[role^="menuitem"]')] }
  const figure = () => host.querySelector('.ws-top strong')!.textContent, beside = () => [...host.querySelectorAll('.ws-top .py-whole')].map((one) => one.textContent), state = () => host.querySelector<HTMLElement>('.py-state')!.dataset.is
  beforeEach(() => { Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true }); vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} })); host = document.body.appendChild(document.createElement('div')); root = createRoot(host) })
  afterEach(async () => { await act(async () => { root.unmount() }); host.remove(); vi.unstubAllGlobals() })

  it('names each agreed list with its sum before the press, pays all of them with it, and one press takes all of them back', async () => {
    const box = agreed(1); await show(box)
    expect(figure()).toBe('€3,200.00'); expect(beside()).toEqual(['This pays 2 agreed lists: €3,000.00 for the month and €200.00 for correction 1'])
    await press(button(/^Mark both as paid$/)); expect(runs(box).map((one) => !!one.paid)).toEqual([true, true]); expect([figure(), beside(), state()]).toEqual(['€3,200.00', [], 'paid'])
    const undo = (await more()).filter((one) => /not paid/.test(one.textContent!)); expect(undo.map((one) => one.textContent)).toEqual(['It is not paid yet'])
    await press(undo[0]); expect(runs(box).map((one) => one.paid)).toEqual([undefined, undefined]); expect(due(box)).toBe(3200_00); expect([figure(), state()]).toEqual(['€3,200.00', 'yes']); expect(beside()).toHaveLength(1); expect(button(/^Mark both as paid$/)).toBeTruthy()
  })
  it('says how many where there are more than two, and nothing of it where there is one', async () => {
    await show(agreed(2)); expect(beside()).toEqual(['This pays 3 agreed lists: €3,000.00 for the month, €200.00 for correction 1 and €50.00 for correction 2']); expect(button(/^Mark all 3 as paid$/)).toBeTruthy()
    await act(async () => { root.unmount() }); root = createRoot(host); await show(agreed(0)); expect(beside()).toEqual([]); expect(button(/^Mark as paid$/)).toBeTruthy()
  })
  it('says which part an undo takes back where the rest was paid another day, and calls the month unpaid as long as one of them is', async () => {
    const box = agreed(1), [first, second] = ids(box); expect(setPaid(box, first!, today, 10)).toBeUndefined(); expect(setPaid(box, second!, today, 20)).toBeUndefined(); await show(box)
    const undo = (await more()).filter((one) => /not paid/.test(one.textContent!)); expect(undo.map((one) => one.textContent)).toEqual(['€200.00 is not paid yet'])
    await press(undo[0]); expect(runs(box).map((one) => !!one.paid)).toEqual([true, false]); expect([figure(), state()]).toEqual(['€200.00', 'yes'])
    await act(async () => { setPaid(box, first!, undefined); setPaid(box, second!, today, 30) }); await settle(); expect(runs(box).map((one) => !!one.paid)).toEqual([false, true]); expect([figure(), state()]).toEqual(['€3,000.00', 'yes'])
  })
  it('says it in Vietnamese', async () => {
    await show(agreed(1, 'vi')); expect(beside()[0]).toMatch(/^Trả cùng lúc 2 bảng đã duyệt: .*3\.000,00.*\(lương tháng\) và .*200,00.*\(điều chỉnh lần 1\)$/); expect(button(/^Đánh dấu cả hai đã trả$/)).toBeTruthy()
  })
})
describe('one press and its undo in the book', () => {
  it('stand under one moment, and the server takes both', () => {
    const box = agreed(1), before = runs(box); expect(payAll(box, ids(box), today, 50)).toBeUndefined()
    const paid = runs(box); expect(paid.map((one) => one.paid)).toEqual([{ on: today, by: 'ann', at: 50 }, { on: today, by: 'ann', at: 50 }]); expect(judged(box, before)).toEqual([undefined, undefined])
    expect(unpayAll(box, ids(box), today, 'It is not paid yet', 60)).toBeUndefined(); expect(runs(box).map((one) => one.paid)).toEqual([undefined, undefined]); expect(judged(box, paid)).toEqual([undefined, undefined])
  })
  it('keep every payment that was written down: a line against it takes it back, and what was paid before the press stays paid', () => {
    const box = agreed(1), [first] = ids(box); expect(payRunPart(box, first!, 'bob', 1000_00, today, { now: 30 })).toBeUndefined()
    const before = runs(box); expect(due(box)).toBe(2200_00); payAll(box, ids(box), today, 50); const paid = runs(box); expect([due(box), judged(box, before)]).toEqual([0, [undefined, undefined]])
    expect(unpayAll(box, ids(box), today, 'It is not paid yet', 60)).toBeUndefined(); expect(judged(box, paid)).toEqual([undefined, undefined])
    const [now] = runs(box); expect(now!.payments!.slice(0, 2)).toEqual(paid[0]!.payments); expect(now!.payments!.at(-1)).toMatchObject({ who: 'bob', kind: 'refund', cents: -2000_00, note: 'It is not paid yet', for: paid[0]!.payments![1]!.id })
    expect(runBalance(now!)).toMatchObject({ paid: 1000_00, left: 2000_00 }); expect(due(box)).toBe(2200_00)
    // And it can be paid again.
    payAll(box, ids(box), today, 70); expect([due(box), paidLast(runs(box)).length]).toEqual([0, 2])
  })
  it('leave alone what was put right by hand after the press, and are for whoever keeps the pay', () => {
    const box = agreed(1), [first] = ids(box); payAll(box, ids(box), today, 50); expect(correctRunPayment(box, first!, 'bob', -100_00, today, 'Too much', { now: 55 })).toBeUndefined()
    expect(unpayAll(box, ids(box), today, 'It is not paid yet', 60)).toBe('fixed'); expect(runs(box)[1]!.paid).toBeTruthy()
    const other = agreed(1); other.me = 'bob'; expect(payAll(other, ids(other), today)).toBe('role'); expect(runs(other).some((one) => one.paid)).toBe(false)
  })
})
