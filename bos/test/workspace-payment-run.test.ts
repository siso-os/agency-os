// @vitest-environment jsdom
// What a payment run says that it comes to: the question on the first page, the page that explains it, its button and the money that leaves are one number.
import { act, createElement as h, Fragment, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it, vi } from 'vitest'
import { ToastProvider } from '@siso-blocks/bos'
import { setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Bill, Buy, PayLine, PayRun, Person } from '../workspace/src/base/model.ts'
import { askFor } from '../workspace/src/buying/acts.ts'
import { bookOf } from '../workspace/src/cash/book.ts'
import { Run } from '../workspace/src/cash/run.tsx'
import { runsOf, sayPaid, sayYes } from '../workspace/src/cash/runs.ts'
import { First } from '../workspace/src/home/first.tsx'
import { ModulesContext, type Module } from '../workspace/src/modules.tsx'
import { moneyAsks } from '../workspace/src/money/asks.ts'
import { inDays } from '../workspace/src/money/sums.ts'
import { mayPay } from '../workspace/src/order-rules/acts.ts'
import { askPay } from '../workspace/src/pay/acts.ts'
import { payAsks } from '../workspace/src/pay/asks.ts'
import { Month, type Does } from '../workspace/src/pay/month.tsx'
import { countMonth, standsOf, sumDue } from '../workspace/src/pay/run.ts'
import { apart } from '../workspace/src/today/board.ts'

const base = { by: 'ann', at: 1 }, person = (id: string, boss?: string): Person => ({ id, name: id, role: '', team: '', email: '', access: 'member', ...(boss ? { boss } : {}) })
const buy = (id: string, cents: number, part: Partial<Buy> = {}): Buy => ({ ...base, id, number: id.toUpperCase(), who: id, from: id, day: inDays(-30), due: inDays(2), currency: 'EUR', state: 'in', steps: [], lines: [{ id: 'l', stock: 'mug', words: 'Mug', count: 1, price: cents }], ...part }) as unknown as Buy
/** Bob buys, and asks Ann for the money. */
const asked = (buys: Buy[], amounts: number[]) => {
  setLocale('en'); const first = bare({ name: 'Shop', currency: 'EUR' }, { id: 'ann', name: 'Ann' }), all = { ...first, person: [...first.person!, person('bob', 'ann')], buy: buys }, box = new Box(memorySource(all), all)
  box.me = 'bob'; const bills = askFor(box, buys.map((one, n) => ({ id: one.id, amount: amounts[n]! }))); box.me = 'ann'; return { box, bills }
}
const titles = (box: Box) => moneyAsks(box, 'en').map((one) => one.title), left = (box: Box) => bookOf(box).rows.reduce((n, one) => n - one.cents, 0)

describe('a payment run', () => {
  it('is one number everywhere, from the question to the money that left', () => {
    const { box } = asked([buy('kiln', 500_00), buy('quay', 700_00), buy('loom', 300_00)], [500_00, 700_00, 300_00]), [run] = runsOf(box), [ask] = moneyAsks(box, 'en')
    expect(titles(box)).toEqual(['Pay 3 suppliers €1,500']); expect(ask).toMatchObject({ worth: 1500_00, href: `#/cash/pay/${run!.id}` }); expect(ask!.whole).toHaveLength(3); expect(apart(box, ask!)).toMatchObject({ sum: '€1,500' })
    expect(run).toMatchObject({ state: 'waits', sum: 1500_00 }); expect(sayYes(box, run!.id, 'yes')).toBe(true); expect(sayPaid(box, run!.id)).toBe(true); expect(left(box)).toBe(1500_00)
  })
  it('shows the supplier total once on Home and keeps the review link', async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
    const { box } = asked([buy('kiln', 500_00), buy('quay', 700_00), buy('loom', 300_00)], [500_00, 700_00, 300_00])
    const money = { id: 'cash', label: 'Cash', icon: null, page: () => null, asks: () => moneyAsks(box, 'en') } as unknown as Module
    const host = document.body.appendChild(document.createElement('div')), root = createRoot(host)
    try {
      await act(async () => { root.render(h(ToastProvider, null, h(BoxContext, { value: box }, h(ModulesContext, { value: [money] }, h(First))))) })
      expect(host.querySelector('h2')?.textContent).toContain('Pay 3 suppliers')
      expect(host.textContent?.match(/€1,500/g)).toHaveLength(1)
      expect(host.querySelector('a.kit-button')?.textContent).toContain('Review 3 bills')
    } finally { await act(async () => root.unmount()); host.remove(); vi.unstubAllGlobals() }
  })
  it('asks for what is left of a purchase that was paid in part', () => {
    const { box } = asked([buy('kiln', 500_00, { paid: { cents: 200_00, way: 'cash' } } as Partial<Buy>), buy('quay', 700_00)], [300_00, 700_00])
    expect(titles(box)).toEqual(['Pay 2 suppliers €1,000']); expect(runsOf(box)).toMatchObject([{ sum: 1000_00 }])
  })
  it('has no bill in it that is paid in part: a payment of its own cannot be written to one', () => {
    const { box, bills } = asked([buy('kiln', 500_00), buy('quay', 700_00)], [500_00, 700_00])
    expect(mayPay(box, { bill: bills[0]!.id, amount: 200_00, way: 'transfer' })).toBe('gone')
  })
  it('counts only what a yes is still for, where one of it was paid before', () => {
    const { box, bills } = asked([buy('kiln', 500_00), buy('quay', 700_00), buy('loom', 300_00)], [500_00, 700_00, 300_00])
    box.patch('bill', bills[0]!.id, { state: 'paid', paid: inDays(0), yes: { by: 'ann', at: 2 } } as Partial<Bill>)
    expect(titles(box)).toEqual(['Pay 2 suppliers €1,000']); const [run] = runsOf(box); expect(run).toMatchObject({ state: 'waits', sum: 1000_00 }); expect(run!.asks).toHaveLength(2)
  })
  it('is in one currency: what is asked for in two is two questions', () => {
    const { box } = asked([buy('kiln', 500_00), buy('quay', 700_00), buy('loom', 300_00, { currency: 'USD' }), buy('mill', 100_00, { currency: 'USD' })], [500_00, 700_00, 300_00, 100_00])
    expect(titles(box).sort()).toEqual(['Pay 2 suppliers US$400', 'Pay 2 suppliers €1,200'].sort()); expect(runsOf(box).map((one) => one.sum).sort()).toEqual([1200_00, 400_00].sort())
  })
  it('says who is late, and calls nobody late who is not', () => {
    const { box, bills } = asked([buy('kiln', 500_00), buy('quay', 700_00), buy('loom', 300_00)], [500_00, 700_00, 300_00]), says = (days: number[], lang: 'en' | 'vi' = 'en') => { bills.forEach((one, n) => box.patch('bill', one.id, { due: inDays(days[n]!) })); return moneyAsks(box, lang)[0]!.line! }, who = (n: number) => bills[n]!.who
    expect(says([-5, 0, 4])).toMatch(new RegExp(`^${who(0)} is 5 days late, 2 more by \\d`)); expect(says([-1, 0, 4])).toContain('1 day late'); expect(says([-5, 0, 4], 'vi')).toMatch(new RegExp(`^${who(0)} trễ 5 ngày, 2 nơi khác hạn `))
    expect(says([-5, -2, 4])).toMatch(new RegExp(`^2 are late, ${who(0)} by 5 days, 1 more by `)); expect(says([-5, -2, -1])).toBe(`All 3 are late, ${who(0)} by 5 days`)
    for (const days of [[0, 0, 0], [0, 2, 4]]) expect(says(days)).not.toMatch(/late/)
  })
  it('marks the late one on the page that explains it, and names no day that has gone', async () => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true }); vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
    const { box, bills } = asked([buy('kiln', 500_00), buy('quay', 700_00), buy('loom', 300_00)], [500_00, 700_00, 300_00]); bills.forEach((one, n) => box.patch('bill', one.id, { due: inDays([-5, 0, 4][n]!) }))
    const [run] = runsOf(box), host = document.body.appendChild(document.createElement('div')), root = createRoot(host)
    await act(async () => { root.render(h(ToastProvider, null, h(BoxContext, { value: box }, h(Run, { run: run!, onClose: () => {} })))) }); const says = host.textContent!
    expect(says.match(/days late/g)).toHaveLength(1); expect(says).not.toContain('Pay by'); expect(says).toContain('Approve €1,500')
    await act(async () => { root.unmount() }); host.remove(); vi.unstubAllGlobals()
  })
  it('says beside each bill whether what it pays for is here, and nothing of pieces nobody waits for any more', async () => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true }); vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
    const placed = { at: 1, by: 'bob' }, two = [{ id: 'l', stock: 'mug', words: 'Mug', count: 2, price: 100 }], { box } = asked([buy('kiln', 500_00, { placed }), buy('quay', 700_00, { placed }), buy('loom', 300_00, { placed })], [500_00, 700_00, 300_00])
    box.put('buy', buy('quay rest', 0, { placed, rest: 'quay', state: 'draft', lines: two as Buy['lines'] })); box.put('buy', buy('loom rest', 0, { placed, rest: 'loom', state: 'off', lines: two as Buy['lines'] }))
    const [run] = runsOf(box), host = document.body.appendChild(document.createElement('div')), root = createRoot(host), show = async () => { await act(async () => { root.render(h(ToastProvider, null, h(BoxContext, { value: box }, h(Run, { run: runsOf(box)[0]!, onClose: () => {} })))) }); return Object.fromEntries([...host.querySelectorAll('.ws-buy-items > li')].map((one) => [one.querySelector('.ws-duo > span')!.textContent, one.querySelector(':scope > .ws-cash-came')?.textContent])) }
    expect(await show()).toEqual({ kiln: 'Arrived in full', quay: 'Arrived, 2 pieces not here yet', loom: 'Arrived' })
    // Its money has left: there is nothing to weigh any more.
    act(() => { sayYes(box, run!.id, 'yes'); sayPaid(box, run!.id) }); expect(Object.values(await show())).toEqual([undefined, undefined, undefined])
    await act(async () => { root.unmount() }); host.remove(); vi.unstubAllGlobals()
  })
})

describe('a month of wages, one of its weeks paid already', () => {
  it('asks on the first page and on its button for what is still due, not for the whole month', async () => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true }); vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} })); setLocale('en')
    const today = inDays(0), end = new Date(`${today.slice(0, 7)}-01T12:00:00Z`); end.setUTCDate(0); const month = end.toISOString().slice(0, 7)
    const first = bare({ name: 'Shop', currency: 'EUR' }, { id: 'ann', name: 'Ann' }), all = { ...first, person: [...first.person!, person('bob', 'ann'), { ...person('eve'), access: 'owner' as const }], terms: [{ ...base, id: 'bob terms', who: 'bob', from: '2020-01-01', is: 'month' as const, cents: 3000_00 }], week: [{ id: 'bob week', who: 'bob', monday: `${month}-02`, state: 'yes' as const, minutes: 0, at: 1, paid: { on: `${month}-09`, of: { [month]: 1000_00 }, by: 'ann', at: 1 } }] }, box = new Box(memorySource(all), all)
    box.me = 'eve'; const count = countMonth(box, month); expect(count.lines.reduce((n, one) => n + one.sum, 0)).toBe(3000_00); expect(sumDue(count.lines)).toBe(2000_00); expect(askPay(box, count, [])).toBeUndefined()
    box.me = 'ann'; expect(payAsks(box, 'en')[0]!.line).toContain('€2,000')
    const Page = () => { const [does, setDoes] = useState<Does>(null); return h(Fragment, null, does, h(Month, { month, today, open: null, onDoes: setDoes })) }, host = document.body.appendChild(document.createElement('div')), root = createRoot(host)
    await act(async () => { root.render(h(ToastProvider, null, h(BoxContext, { value: box }, h(Page)))) }); await act(() => vi.dynamicImportSettled())
    const says = [...host.querySelectorAll('button')].map((one) => one.getAttribute('aria-label') || one.textContent!).filter((one) => /Approve/.test(one)); expect(says).toHaveLength(1); expect(says[0]).toContain('€2,000')
    // The large figure is that same number, and under it the whole month and what the week took of it. Paid, it is the whole month and the day, and no nought.
    const top = () => { const all = host.querySelector('.ws-top')!; return [all.querySelector('strong')!.textContent, all.querySelector('strong + span')!.textContent] }, press = async (label: RegExp) => { await act(async () => { [...host.querySelectorAll('button')].find((one) => label.test(one.getAttribute('aria-label') || one.textContent!))!.click() }) }
    const name = new Date(`${month}-15T12:00:00Z`).toLocaleDateString('en-GB', { month: 'long', timeZone: 'UTC' })
    expect(top()[0]).toBe('€2,000.00'); expect(top()[1]).toMatch(new RegExp(`^to pay one person for ${name} \\d{4}€3,000\\.00 gross for ${name} · €1,000\\.00 already paid · €2,000\\.00 still to pay$`))
    await press(/Approve/); expect(box.all('payrun')[0]!.state).toBe('yes'); expect(top()[0]).toBe('€2,000.00'); expect(top()[1]).toContain('€1,000.00 already paid')
    await press(/Mark as paid/); expect(top()[0]).toBe('€3,000.00'); expect(top()[1]).toMatch(/^paid on .*\d.*, to one person$/)
    await act(async () => { root.unmount() }); host.remove(); vi.unstubAllGlobals()
  })
  it('counts what is asked for, what is left and what was paid, also where a second run puts the first one right', () => {
    const line = (who: string, sum: number, before = 0, weeks = 0): PayLine => ({ who, parts: [], sum, before, ...(weeks ? { weeks } : {}), due: sum - before - weeks }), run = (n: number, state: PayRun['state'], lines: PayLine[], part: Partial<PayRun> = {}): PayRun => ({ ...base, id: `m.${n}`, month: '2026-11', n, state, once: [], lines, ...part }), paid = { on: '2026-12-05', by: 'ann', at: 2 }
    const one = [line('bob', 3000_00, 0, 1000_00), line('eve', 500_00)], two = [line('bob', 3200_00, 2000_00, 1000_00), line('eve', 500_00, 500_00)], none = { lines: [] }
    expect(standsOf({ agreed: [], open: run(1, 'draft', []), count: { lines: one } })).toEqual({ all: 3500_00, due: 2500_00, paid: 1000_00, many: 2 })
    expect(standsOf({ agreed: [run(1, 'yes', one, { payments: [{ id: 'p', who: 'eve', kind: 'part', cents: 500_00, on: '2026-12-01', by: 'ann', at: 2 }] })], count: none })).toEqual({ all: 3500_00, due: 2000_00, paid: 1500_00, many: 1 })
    expect(standsOf({ agreed: [run(1, 'yes', one, { paid })], count: none })).toEqual({ all: 3500_00, due: 0, paid: 3500_00, many: 0 })
    expect(standsOf({ agreed: [run(1, 'yes', one, { paid })], open: run(2, 'asked', two), count: none })).toEqual({ all: 3700_00, due: 200_00, paid: 3500_00, many: 1 })
    // Asked for while the first still waits for its money: that is not said to be paid. Agreed, both are due.
    expect(standsOf({ agreed: [run(1, 'yes', one)], open: run(2, 'asked', two), count: none })).toEqual({ all: 3700_00, due: 200_00, paid: 1000_00, many: 1 })
    expect(standsOf({ agreed: [run(1, 'yes', one), run(2, 'yes', two)], count: none })).toEqual({ all: 3700_00, due: 2700_00, paid: 1000_00, many: 2 })
  })
})
