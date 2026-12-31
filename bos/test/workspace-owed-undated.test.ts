// @vitest-environment jsdom
// A debt nobody ever agreed a day for: money a carrier still holds, what a supplier owes back, an old balance. It is owed, it stands under its own
// name, and it is never late. The first page, the debts, the morning text and the money card say the same. Every name and sum is made up.
import { act, createElement as h } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { ToastProvider, setLocale } from '@siso-blocks/ui'
import { afterEach, describe, expect, it } from 'vitest'
import { owes } from '../workspace/src/ask/answers/owes.ts'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Bill, Held } from '../workspace/src/base/model.ts'
import { morningOf } from '../workspace/src/daily/morning.ts'
import type { OpeningDebt } from '../workspace/src/debts/kinds.ts'
import { List } from '../workspace/src/debts/list.tsx'
import { comingOf, debtors, dueWhen, toCall } from '../workspace/src/debts/owed.ts'
import { shopMoneyOf } from '../workspace/src/home/today.ts'
import { ModulesContext } from '../workspace/src/modules.tsx'
import { owedLate } from '../workspace/src/today/board.ts'

const NOW = Date.parse('2026-12-27T12:00:00Z'), TODAY = '2026-12-27'
const bill = (id: string, price: number, due: string): Bill => ({ id, way: 'in', number: id, who: 'Invented Buyer', currency: 'VND', sent: '2026-12-01', due, state: 'sent', by: 'me', at: NOW - 2e9, tax: '0', lines: [{ id: 'l1', words: 'Goods', count: 1, price }] })
const old = (id: string, who: string, cents: number, due?: string): OpeningDebt => ({ id, number: id, who, cents, currency: 'VND', on: '2026-11-01', ...(due ? { due } : {}), words: 'Carried forward', by: 'me', at: NOW - 3e9 })
/** Late: one invoice, and one old debt with a day. Not yet: another invoice. Never late: three without a day. */
const UNDATED = [old('CARRIER', 'Invented Carrier (cash not handed over)', 900_000), old('SUPPLIER', 'Invented Supply (owes us)', 750_000), old('BALANCE', 'Invented Regular', 8_209)]
const DATED = { bill: [bill('B-1', 3_000_000, '2026-12-10'), bill('B-2', 400_000, '2027-02-01')], openingDebt: [old('OLD-1', 'Invented Late', 310_000, '2026-12-20')] }
const boxOf = (openingDebt: OpeningDebt[]) => { const held = { ...bare({ name: 'Made-up shop', currency: 'VND', lang: 'en' }, { id: 'me', name: 'Owner' }), bill: DATED.bill, openingDebt } as Held; const box = new Box(memorySource(), held); box.me = 'me'; return box }
const lateSaid = (box: Box) => {
  return { home: shopMoneyOf(box, NOW).find((one) => one.id === 'owed')?.cents, debts: dueWhen(debtors(box, TODAY), 'VND', TODAY).late, morning: morningOf(box, NOW).find((one) => one.is === 'late')?.cents, card: owedLate(box, 'VND', TODAY).cents, paper: comingOf(box, 'VND', TODAY).late }
}
const all = (cents: number) => ({ home: cents, debts: cents, morning: cents, card: cents, paper: cents })

describe('a debt without an agreed day', () => {
  it('leaves the late figure alone on every page that shows it', () => {
    expect(lateSaid(boxOf(DATED.openingDebt))).toEqual(all(3_310_000))
    for (const one of UNDATED) expect(lateSaid(boxOf([...DATED.openingDebt, one])), one.id).toEqual(all(3_310_000))
    expect(lateSaid(boxOf([...DATED.openingDebt, ...UNDATED]))).toEqual(all(3_310_000))
  })
  it('is owed all the same, in a sum of its own', () => {
    const box = boxOf([...DATED.openingDebt, ...UNDATED]), who = debtors(box, TODAY)
    expect(dueWhen(who, 'VND', TODAY)).toEqual({ late: 3_310_000, week: 0, later: 400_000, undated: 1_658_209 })
    expect(comingOf(box, 'VND', TODAY, TODAY)).toMatchObject({ late: 3_310_000, soon: 0, later: 400_000, undated: 1_658_209, sent: 0, total: 3_310_000 + 400_000 + 1_658_209 })
    for (const { who: name, cents } of UNDATED) expect(who.find((one) => one.name === name)).toMatchObject({ owes: cents, over: 0, late: 0 })
    expect(who.filter((one) => toCall(one, TODAY)).map((one) => one.name).sort()).toEqual(['Invented Buyer', 'Invented Late'])
  })
  it('is in the answer to “who owes us”, whose parts come to its whole', () => {
    const { parts } = owes.answer({ box: boxOf(UNDATED), lang: 'en', today: TODAY, now: NOW, plain: 'who owes us money' } as never) as { parts: { is: string; value: string; split: { label: string; value: string }[] }[] }
    const { value, split } = parts.find((one) => one.is === 'figure')!, digits = (text: string) => Number(text.replace(/\D/g, ''))
    expect(split.reduce((n, one) => n + digits(one.value), 0)).toBe(digits(value)); expect(split.map((one) => one.label)).toContain('No day agreed')
  })
})

let root: Root | null = null, host: HTMLElement | null = null
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null })
describe('the page “Who owes”', () => {
  it('says how much has no day, and a press shows who that is', async () => {
    setLocale('en'); const box = boxOf([...DATED.openingDebt, ...UNDATED]); host = document.createElement('div'); document.body.append(host); root = createRoot(host)
    await act(async () => { root!.render(h(ToastProvider, null, h(BoxContext.Provider, { value: box }, h(ModulesContext.Provider, { value: [] }, h(List, { all: debtors(box, TODAY), today: TODAY, week: 0, away: 0, open: null, onOpen: () => {} }))))) })
    const names = () => UNDATED.filter((one) => host!.querySelector('table')?.textContent?.includes(one.who)).length
    expect(names()).toBe(0)
    const go = [...host.querySelectorAll<HTMLButtonElement>('.ws-top button')].find((one) => one.textContent?.includes('no day agreed'))!
    expect(go.textContent).toContain('1,658,209'); await act(async () => go.click())
    expect(names()).toBe(3); expect(host.querySelector('table')!.textContent).not.toContain('Invented Late')
  })
})
