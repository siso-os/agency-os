// @vitest-environment jsdom
// Accounts: opens as an empty page in both languages, is registered in the workspace, and enforces its server rules.
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it } from 'vitest'
import { modulesFor } from '../workspace/src/all.tsx'
import { HOUSE } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { KINDS, type Person } from '../workspace/src/base/model.ts'
import { judge, sees } from '../workspace/src/server/sight.ts'
import { lines, totals } from '../workspace/src/accounts/summary.ts'
import { nextRenewal, rightPrice, type Price } from '../workspace/src/accounts/price.ts'
import { agency } from '../workspace/src/sample/agency/open.ts'
import { sampleCosts } from '../workspace/src/sample/agency/accounts.ts'
import Accounts from '../workspace/src/accounts/accounts.tsx'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

let cleanup = async () => {}
afterEach(async () => { await cleanup(); cleanup = async () => {} })

const person = (id: string, access: Person['access'] = 'member'): Person => ({
  id, name: id, role: '', team: '', email: `${id}@example.com`, access,
})

const makeBox = (lang: 'en' | 'vi') => new Box(memorySource(), {
  house: [{ ...HOUSE, lang, me: 'ann' }],
  person: [person('ann', 'owner'), person('bob', 'member'), person('gus', 'guest')],
})

it('registers accounts and accounts in the workspace', () => {
  expect(KINDS).toContain('accounts')
  expect(modulesFor('en').find((one) => one.id === 'accounts')?.label).toBe("Accounts")
  expect(modulesFor('vi').find((one) => one.id === 'accounts')?.label).toBe('Tài khoản')
})

it('opens as an empty page in English and Vietnamese', async () => {
  for (const [lang, title, empty] of [['en', 'Accounts', 'No accounts yet'], ['vi', 'Tài khoản', 'Chưa có tài khoản']] as const) {
    const box = makeBox(lang), host = document.body.appendChild(document.createElement('div')), root = createRoot(host)
    cleanup = async () => { await act(async () => root.unmount()); host.remove() }
    await act(async () => { root.render(h(BoxContext, { value: box }, h(Accounts, { path: [] }))) })
    expect(host.textContent).toContain(title)
    expect(host.textContent).toContain(empty)
    await cleanup(); cleanup = async () => {}
  }
})

it('follows login membership and rejects invented usage, prices and requests', () => {
  const box = makeBox('en'), item = { id: 'one', client: 'First', by: 'ann', at: 1 }
  box.put('login', { id: 'one', name: 'Studio', kind: 'other', by: 'ann', at: 1, who: ['bob'] })
  expect(sees(box, 'bob', 'accounts', item)).toBe(true)
  expect(sees(box, 'gus', 'accounts', item)).toBe(false)
  expect(judge(box, 'bob', { of: 'accounts', was: null, now: item })).toBe('owner')
  expect(judge(box, 'ann', { of: 'accounts', was: null, now: item })).toBe(true)
  expect(judge(box, 'ann', { of: 'accounts', was: null, now: { ...item, last: 2 } })).toBe('server')
  box.patch('login', 'one', { who: [] })
  expect(sees(box, 'bob', 'accounts', item)).toBe(false)
})

it('links each Spend cost once and counts a seat for every Paper Moon employee', () => {
  const held = agency({ lang: 'en' }), records = held.accounts!, costs = sampleCosts(records, Date.now())
  const all = lines(held.login!, records, costs, Date.now())
  expect(all.seats.length).toBe(held.person!.filter(one => !one.agent && !one.left && one.access !== 'guest').length)
  expect(all.idle).toHaveLength(2)
  expect(all.next?.id).toBe('studio')
  expect(totals([...all.rows, ...all.rows]).get('GBP')).toBe(44800)
  expect(totals(all.idle).get('GBP')).toBe(3600)
})

it('shows a plan note in the keeper’s account details only', async () => {
  const box = makeBox('en')
  box.put('login', { id: 'plan', name: 'Plan', kind: 'other', by: 'ann', who: ['bob'], note: 'Usage summary', at: 1 })
  for (const id of ['ann', 'bob']) {
    box.me = id
    box.patch('house', 'house', { me: id })
    const host = document.body.appendChild(document.createElement('div')), root = createRoot(host)
    cleanup = async () => { await act(async () => root.unmount()); host.remove() }
    await act(async () => { root.render(h(BoxContext, { value: box }, h(Accounts, { path: ['plan'] }))) })
    expect(document.body.textContent?.includes('Usage summary')).toBe(id === 'ann')
    await cleanup()
    cleanup = async () => {}
  }
})

it('says what an account costs and when it renews where no Spend is joined: an owner writes it on the account', async () => {
  const box = makeBox('en'), year: Price = { cents: 12_000, currency: 'EUR', every: 'year', renews: '2024-02-29' }
  for (const id of ['canva', 'zoom']) box.put('login', { id, name: id, kind: 'other', by: 'ann', who: ['bob'], at: 1 })
  box.put('accounts', { id: 'canva', client: 'Us', by: 'ann', at: 1, price: year })
  const all = lines(box.all('login'), box.all('accounts'), [], Date.UTC(2026, 11, 30))
  expect(all.rows.map((one) => one.cost)).toEqual([{ id: 'own:canva', currency: 'EUR', monthly: 1000, renew: '2027-02-28' }, undefined]); expect(all.next?.id).toBe('canva')
  // Spend goes first where it knows the account.
  box.patch('accounts', 'canva', { commitment: 'c1' })
  expect(lines(box.all('login'), box.all('accounts'), [{ id: 'c1', currency: 'EUR', monthly: 900, renew: null }], Date.now()).rows[0]!.cost!.monthly).toBe(900)

  for (const [renews, every, today, next] of [['2026-01-31', 'month', '2026-02-10', '2026-02-28'], ['2026-01-31', 'month', '2026-03-01', '2026-03-31'], ['2026-01-31', 'month', '2026-01-31', '2026-01-31'], ['2027-05-01', 'year', '2026-01-01', '2027-05-01'], ['2025-12-30', 'year', '2026-12-31', '2027-12-30']] as const) expect(nextRenewal({ renews, every }, today), `${renews} ${today}`).toBe(next)
  const row = { id: 'zoom', client: '', by: 'ann', at: 1 }
  expect(judge(box, 'ann', { of: 'accounts', was: null, now: { ...row, price: year } })).toBe(true)
  for (const wrong of [null, 100, 'x']) expect(rightPrice(wrong as never)).toBe(false)
  for (const wrong of [{ cents: 0 }, { cents: 1.5 }, { cents: -5 }, { currency: 'eur' }, { every: 'week' }, { renews: '2026-02-30' }, { more: 1 }]) { expect(rightPrice({ ...year, ...wrong } as Price)).toBe(false); expect(judge(box, 'ann', { of: 'accounts', was: null, now: { ...row, price: { ...year, ...wrong } } } as never)).toBe('unfilled') }
})

it('is written in the form of the account, and taken away by leaving the amount out', async () => {
  const box = makeBox('en'); box.put('login', { id: 'canva', name: 'Canva', kind: 'other', by: 'ann', who: ['bob'], at: 1 })
  const page = document.createElement('div'); document.body.append(page); const root = createRoot(page)
  cleanup = async () => { await act(async () => root.unmount()); page.remove() }
  await act(async () => root.render(h(BoxContext.Provider, { value: box }, h(Accounts, { path: ['canva'] }))))
  const field = <T extends HTMLElement>(name: string) => page.querySelector<T & { value: string }>(`form [name=${name}]`)!, send = () => act(async () => { page.querySelector('form.ws-field-form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })) })
  const pays = (amount: string) => act(async () => { const one = page.querySelector<HTMLInputElement>('form .ws-buy-money input')!; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(one, amount); one.dispatchEvent(new Event('input', { bubbles: true })) })
  await pays('12.50'); field('every').value = 'month'; field('renews').value = '2026-01-15'; await send()
  expect(box.one('accounts', 'canva')).toMatchObject({ price: { cents: 1250, currency: HOUSE.currency, every: 'month', renews: '2026-01-15' } })
  await pays(''); await send(); expect(box.one('accounts', 'canva')!.price).toBeUndefined()
})
