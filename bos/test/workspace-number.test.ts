// @vitest-environment jsdom
import { expect, test, vi } from 'vitest'
import { numberAt } from '@siso-blocks/bos/ui'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Bill, Held } from '../workspace/src/base/model.ts'
import { receivable } from '../workspace/src/money/receivable.ts'
import { comingOf } from '../workspace/src/debts/owed.ts'
import { shop } from '../workspace/src/sample/shop/open.ts'

import { act, createElement as h, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { ToastProvider, setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { ModulesContext } from '../workspace/src/modules.tsx'
import { Bills } from '../workspace/src/money/list.tsx'
import { SalesBand } from '../workspace/src/numbers/sales-band.tsx'

const NAMES = { late: 'Late', soon: 'Soon', later: 'Later', undated: 'No day', sent: 'Sent' }

test('Money keeps the original balance and lists exactly the debts contributing to each date and segment', async () => {
  const held = await shop({ now: Date.parse('2026-12-30T09:00Z'), house: { lang: 'en', currency: 'USD' } }) as Held
  const box = new Box(memorySource(), held)
  const owed = comingOf(box, 'USD', '2026-12-30', '2027-01-06')
  const series = receivable(owed, NAMES)
  expect(owed.total).toBeGreaterThan(0)
  expect(series.all.value).toBe(owed.total)
  expect(series.parts.reduce((sum, p) => sum + p.all.value, 0)).toBe(owed.total)
  expect(numberAt(series, { part: 'late' }).value).toBe(owed.late)
  for (const day of series.days) {
    const debts = owed.pieces.filter(p => p.due === day && p.in !== 'sent')
    const chosen = numberAt(series, { day })
    expect(chosen.rows).toEqual(debts)
    expect(chosen.value).toBe(debts.reduce((sum, p) => sum + p.owes, 0))
    const part = day < '2026-12-30' ? 'late' : day <= '2027-01-06' ? 'soon' : 'later'
    expect(numberAt(series, { day, part })).toEqual(chosen)
  }
})

test('an old debt, one nobody agreed a day for and money that is sent stand in the whole, and only what has a day has a bar', () => {
  const box = invoices(), by = { by: 'owner', at: Date.now() }, old = { ...by, who: 'Nia', currency: 'USD', on: '2026-04-01', words: 'From before' }
  box.put('openingDebt', { ...old, id: 'dated', number: 'A1', cents: 700, due: '2026-05-01' }); box.put('openingDebt', { ...old, id: 'free', number: 'A2', cents: 300 })
  box.put('transit', { ...by, id: 't', how: 'transfer', cents: 2000, currency: 'USD', bill: 'outstanding', on: '2026-12-30', before: ['p'] })
  const owed = comingOf(box, 'USD', '2026-12-30', '2027-01-06'), series = receivable(owed, NAMES), of = (part: string) => numberAt(series, { part }).value
  expect(owed).toMatchObject({ total: 6000, late: 700, soon: 3000, later: 0, undated: 300, sent: 2000 })
  expect([series.all.value, of('late'), of('soon'), of('undated'), of('sent')]).toEqual([6000, 700, 3000, 300, 2000])
  expect(series.parts.map(part => part.id)).toEqual(['late', 'soon', 'later', 'undated', 'sent'])
  expect(series.days).toEqual(['2026-05-01', '2027-01-04'])
  expect(numberAt(series, { day: '2027-01-04' }).value).toBe(3000)
})

function invoices(partial = false) {
  const data = bare({ lang: 'en', currency: 'USD', zone: 'UTC' }, { id: 'owner', name: 'Owner' })
  const by = { by: 'owner', at: Date.now(), currency: 'USD' }
  const bill = (id: string, due: string): Bill => ({ ...by, id, order: 'o', number: id, way: 'in', who: 'Customer', sent: '2026-11-01', due, state: 'sent', lines: [{ id, words: 'Lamp', price: 5000, count: 1 }], tax: '0' })
  data.order = [{ ...by, id: 'o', who: 'Customer', number: 'SO-10', state: 'over', lines: [{ id: 'l', words: 'Lamp', count: 2, price: 5000, tax: '0' }], steps: [{ id: 's', to: 'over', at: by.at, by: by.by }] }]
  data.bill = [bill('covered', '2026-12-01'), bill('outstanding', '2027-01-04')]
  data.payment = [{ ...by, id: 'p', dir: 'in', way: 'transfer', for: 'part', amount: 5000, order: 'o', bill: 'covered' }]
  if (partial) {
    data.house![0]!.me = 'clerk'
    data.order[0]!.by = 'clerk'
    data.person!.push({ id: 'clerk', name: 'Clerk', role: 'Clerk', team: '', email: '', access: 'member', roles: ['limited'], presence: 'here' })
    data.role = [{ ...by, id: 'limited', name: 'Limited', icon: 'User', order: 1, opens: [], parts: { bills: { sees: 'all' }, orders: { sees: 'own' } }, tables: {} }]
  }
  return new Box(memorySource(), data)
}

async function inspect(box: Box, node: ReactNode, check: (host: HTMLElement) => void) {
  setLocale('en')
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
  const host = document.body.appendChild(document.createElement('div')), root = createRoot(host)
  try {
    await act(async () => root.render(h(ToastProvider, null, h(BoxContext.Provider, { value: box }, h(ModulesContext.Provider, { value: [] }, h('main', null, node))))))
    // ToastProvider adds its own popover on idle. Only the page belongs to this assertion.
    check(host.querySelector('main')!)
  } finally { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals() }
}

test('a covered sent invoice never puts its order in a late bar while a second invoice still waits', () => {
  const owed = comingOf(invoices(), 'USD', '2026-12-30', '2027-01-06')
  const series = receivable(owed, NAMES)
  expect(series.days).toEqual(['2027-01-04'])
  expect(numberAt(series, { part: 'late' }).value).toBe(0)
  expect(series.all.value).toBe(5000)
  expect(series.all.rows.map(piece => piece.id)).toEqual(['outstanding'])
})

test('partial visibility closes Money even with a date in the URL, including facts and all lists', async () => {
  const hash = location.hash
  location.hash = '#/money?due=2027-01-04'
  try {
    await inspect(invoices(true), h(Bills), host => {
      expect(host.querySelector('.ws-top')?.textContent).toContain('—')
      expect(host.querySelector('.kit-number, .ws-money-fact, details, .kit-dt-row, .dk-tools')).toBeNull()
      expect(host.textContent).not.toContain('Customer')
    })
  } finally { location.hash = hash }
})

test('a personal filter cannot reveal the sales total or its orders to someone with partial order access', async () => {
  await inspect(invoices(), h(SalesBand, { filter: {} }), host => expect(host.querySelector('.kit-number')).not.toBeNull())
  await inspect(invoices(true), h(SalesBand, { filter: { who: 'clerk' } }), host => expect(host.childElementCount).toBe(0))
})
