import { expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Advert, Order, Thread } from '../workspace/src/base/model.ts'
import { FULL } from '../workspace/src/roles/things.ts'
import { ledger, type Query } from '../workspace/src/marketing/adverts/ledger.ts'
import { campaigns } from '../workspace/src/marketing/adverts/campaigns.ts'

const at = Date.parse('2026-05-02T12:00Z'), day = 86400000, by = 'me', phone = '2025550181'
const query: Query = { period: 'day', model: '30', since: '2026-05-01', until: '2026-05-31' }
const ad = (id: string): Advert => ({ id, name: id, ads: [id], currency: 'USD', net: 'facebook', by, at, days: [{ day: '2026-05-02', spent: 1000, shown: 100, pressed: 3, got: 2, earned: 50000 }] })
const order = (id: string, more: Partial<Order> = {}): Order => ({ id, number: id, by, at, currency: 'USD', who: '', state: 'over', steps: [], placed: { phone, way: '', pay: 'delivery', lang: 'en', thread: '' }, lines: [{ id: 'line', count: 1, words: '', price: 30000, tax: '0' }], ...more })
const thread = (id: string, ago: number, ad?: string): Thread => ({ id, wire: 'whatsapp', who: { name: '', phone: '+1' + phone, user: 'referral' }, state: 'done', at, made: at, read: {}, came: { first: { at: at - ago * day, ad, net: 'facebook' } } })
const shop = (orders: Order[], threads: Thread[]) => new Box(memorySource(), { ...bare({ zone: 'UTC' }), order: orders, advert: [ad('a'), ad('b')], thread: threads })
it('keeps organic and future leads outside attributed totals, and never reveals raw phones', () => {
  const result = ledger(shop([order('one')], [thread('1', 1), thread('2', 3), thread('3', -1, 'b')]), by, query)!
  expect(result.rows.at(-1)).toMatchObject({ net: 'unknown', sales: 30000 })
  expect(result.total).toMatchObject({ sales: 0, spent: 2000, claimed: 100000, orders: 0 })
  expect(JSON.stringify(result)).not.toContain(phone)
})
it('takes the newest real referral once within the selected window, after direct credit', () => {
  const here = shop([order('one'), order('two', { came: { first: { at, ad: 'a' } } })], [thread('1', 20, 'a'), thread('2', 8, 'b'), thread('3', 10, 'b'), thread('4', 1)])
  const result = ledger(here, by, query)!
  expect(result.total).toMatchObject({ matched: 1, orders: 2, sales: 60000, roas: 30, profit: 58000, poas: 30 })
  expect(result.credits).toMatchObject([{ id: 'b', orders: 1 }, { id: 'a', orders: 1 }])
  expect(ledger(here, by, { ...query, model: '7' })!.total.orders).toBe(1)
  const old = shop([order('one')], [thread('1', 70, 'a')])
  expect(ledger(old, by, query)!.total.orders).toBe(0)
  expect(ledger(old, by, { ...query, model: 'all' })!.total.orders).toBe(1)
})
it('strikes cancellations and nets later returns against the order day, even across month boundaries', () => {
  const here = shop([order('gone', { state: 'cancelled' }), order('returned', { back: [{ id: 'back', by, at: at + 45 * day, lines: [{ line: 'line', count: 1 }] }] })], [thread('lead', 1, 'a')])
  const result = ledger(here, by, query)!
  expect(result.rows).toMatchObject([{ net: 'facebook', period: '2026-05-02', orders: 0, sales: 0, cancelled: 1, lost: 30000, returns: 30000, roas: 0 }])
  expect(ledger(here, by, { ...query, period: 'month' })!.rows[0]!.partial).toBe(false)
  expect(ledger(here, by, { ...query, period: 'month', since: '2026-05-02' })!.rows[0]!.partial).toBe(true)
})
it('limits sales to channel aggregates and omits owner fields from every marketing row', () => {
  const box = shop([order('one')], [thread('lead', 1, 'a')])
  for (const id of ['orders', 'marketing', 'jobs']) {
    box.put('role', { id, name: id, icon: '', order: 1, opens: ['adverts'], parts: { [id]: FULL }, tables: {}, by, at })
    box.put('person', { ...box.one('person', by)!, id, access: 'member', roles: [id] })
  }
  expect(ledger(box, 'jobs', query)).toBeUndefined()
  expect(ledger(box, 'orders', query)).not.toHaveProperty('credits')
  expect(ledger(box, 'marketing', query)!.credits).toHaveLength(1)
  expect(JSON.stringify(ledger(box, 'marketing', query))).not.toMatch(/margin|profit|poas/)
})
it('credits a shared campaign once by name or ID without guessing an advert or account', () => {
  const here = shop(['Launch', '123'].map(campaign => order(campaign, { came: { first: { at, campaign } } })), [])
  const report = { account: 'one', campaign: '123', title: 'Launch' }
  for (const id of ['a', 'b']) here.patch('advert', id, { report })
  expect(ledger(here, by, query)!.total).toMatchObject({ orders: 2, sales: 60000 })
  expect(campaigns(here, by, 7, '2026-05-02')).toMatchObject([{ name: 'Launch', days: [{ spent: 2000, sales: 60000, orders: 2 }] }])
  here.patch('advert', 'b', { report: { ...report, account: 'two' } })
  expect(ledger(here, by, query)!.total.sales).toBe(0)
})
it('holds late budgets at their last pull but keeps creative comparisons inside the stated period', () => {
  const here = shop([], [])
  expect(campaigns(here, by, 14, '2026-06-30')![0]).toMatchObject({ until: '2026-05-02', days: [{ spent: 1000 }] })
  expect(campaigns(here, by, 28, '2026-06-30', 'fixed')![0]).toMatchObject({ until: '2026-06-30', days: [] })
})
it('keeps custom platforms separate in the ledger when campaign IDs are reused', () => {
  const here = shop([order('tag', { came: { first: { at, ad: 'b' } } })], [])
  for (const id of ['a', 'b']) here.patch('advert', id, { net: 'other', report: { platform: 'Channel ' + id, campaign: '123' } })
  const result = ledger(here, by, query)!
  expect(result.rows).toMatchObject([{ platform: 'Channel a', spent: 1000, sales: 0 }, { platform: 'Channel b', spent: 1000, sales: 30000 }])
  expect(campaigns(here, by, 7, '2026-05-02')).toHaveLength(2)
})
