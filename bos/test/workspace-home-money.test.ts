// Shop owner Home money strip: shows today's sales, this month's sales, cash & bank, and overdue debts
// only for whoever may see money, and omits (never shows 0 for) unknown figures.
import { describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Bill, Held, Order, Role } from '../workspace/src/base/model.ts'
import { draftOf } from '../workspace/src/roles/ready.ts'
import { closedTo } from '../workspace/src/roles/sees.ts'
import { shopMoneyOf } from '../workspace/src/home/today.ts'
import { dayKey } from '../workspace/src/fields/values.ts'

const NOW = Date.parse('2026-12-27T12:00:00Z')
const TODAY = dayKey(NOW)

function baseHeld(extra: Partial<Held> = {}): Held {
  return {
    house: [{ id: 'house', name: 'Tiệm', mark: 'Store', look: 'moss', mode: 'light', currency: 'VND', zone: 'UTC', lang: 'vi', ground: '', places: [], me: 'owner' }],
    person: [
      { id: 'owner', name: 'Trần Minh Đức', role: 'Chủ', team: '', email: '', access: 'owner', presence: 'here' },
      { id: 'clerk', name: 'Lê An', role: 'Bán hàng', team: '', email: '', access: 'member', roles: ['no-money'], presence: 'here' },
    ],
    role: [{
      id: 'no-money',
      name: 'Bán hàng',
      icon: 'User',
      order: 1,
      opens: [],
      by: 'owner',
      at: NOW,
      parts: { bills: { sees: 'none' }, orders: { sees: 'none' } },
      tables: {},
    } satisfies Role],
    ...extra,
  }
}

const order = (id: string, price: number, at: number): Order => ({
  id, number: id, state: 'over', currency: 'VND', who: 'Khách', by: 'owner', at,
  lines: [{ id: 'l1', words: 'Ghế', count: 1, price, tax: '0' }],
  steps: [{ id: 's1', to: 'over', by: 'owner', at }],
})

const lateBill = (id: string, price: number): Bill => ({
  id, way: 'in', number: id, who: 'Khách nợ', currency: 'VND', sent: '2026-12-01', due: '2026-12-10',
  state: 'sent', by: 'owner', at: NOW - 20 * 86_400_000, tax: '0',
  lines: [{ id: 'l1', words: 'Hàng', count: 1, price }],
})

describe('shopMoneyOf', () => {
  it('returns today sales, month sales, cash+bank, and overdue debts for owner when known', () => {
    const held = baseHeld({
      house: [{ ...baseHeld().house![0]!, book: { on: '2026-12-01', cash: 10_000_000, bank: 40_000_000 } }],
      order: [order('o-today', 5_000_000, NOW - 3_600_000), order('o-month', 12_000_000, Date.parse('2026-12-10T10:00:00Z'))],
      bill: [lateBill('b1', 3_000_000)],
    })
    const box = new Box(memorySource(), held)
    const tiles = shopMoneyOf(box, NOW)
    expect(tiles.map((one) => one.id)).toEqual(['today', 'month', 'cash', 'owed'])
    expect(tiles.find((one) => one.id === 'today')).toMatchObject({ cents: 5_000_000, href: '#/orders' })
    expect(tiles.find((one) => one.id === 'month')).toMatchObject({ cents: 20_000_000, href: '#/orders' }) // 17 of orders, and the invoice of the first, which nobody made from an order
    expect(tiles.find((one) => one.id === 'cash')).toMatchObject({ cents: 50_000_000, href: '#/cash' })
    // That invoice, and the order that was handed over at the start of the month and never paid.
    expect(tiles.find((one) => one.id === 'owed')).toMatchObject({ cents: 15_000_000, href: '#/debts' })
  })

  it('omits cash and bank rather than showing 0 when opening balance is missing', () => {
    const held = baseHeld({
      order: [order('o-today', 2_000_000, NOW - 1000)],
      bill: [lateBill('b1', 500_000)],
    })
    const box = new Box(memorySource(), held)
    const tiles = shopMoneyOf(box, NOW)
    expect(tiles.find((one) => one.id === 'cash')).toBeUndefined()
    expect(tiles.find((one) => one.id === 'today')?.cents).toBe(2_000_000)
    expect(tiles.find((one) => one.id === 'owed')?.cents).toBe(500_000)
  })

  it('shows nothing when the viewer may not see money', () => {
    const held = baseHeld({
      house: [{ ...baseHeld().house![0]!, me: 'clerk', book: { on: '2026-12-01', cash: 10_000_000, bank: 40_000_000 } }],
      order: [order('o-today', 5_000_000, NOW - 1000)],
      bill: [lateBill('b1', 3_000_000)],
    })
    const box = new Box(memorySource(), held)
    box.me = 'clerk'
    expect(shopMoneyOf(box, NOW)).toEqual([])
  })

  it('hides tiles when data has not been read (unknown is never shown as 0)', () => {
    const held = baseHeld({
      house: [{ ...baseHeld().house![0]!, book: { on: TODAY, cash: 0, bank: 0 } }],
    })
    const box = new Box(memorySource(), held)
    const tiles = shopMoneyOf(box, NOW, { readable: false })
    expect(tiles).toEqual([])
  })

  it('tells what the business sold to whoever reads its orders and its invoices, and to nobody who has only one of the two', () => {
    const none = { all: () => [] } as unknown as Pick<Box, 'all'>, job = (id: 'warehouse' | 'desk' | 'accounts'): Role => ({ ...draftOf(none, id, true), id, order: 1, by: 'owner', at: NOW })
    const held = baseHeld({ order: [order('o1', 5_000_00, NOW)] }), says = (id: 'warehouse' | 'desk' | 'accounts', sellers?: 'own') => {
      const box = new Box(memorySource(), { ...held, house: held.house!.map((one) => ({ ...one, sellers })), role: [job(id)], person: held.person!.map((one) => (one.id === 'clerk' ? { ...one, roles: [id] } : one)) }); box.me = 'clerk'
      return { tiles: shopMoneyOf(box, NOW).map((one) => one.id), order: closedTo(box, 'clerk', ['order']), many: closedTo(box, 'clerk', ['order'], true), takings: closedTo(box, 'clerk', ['order'], 'money') }
    }
    // The counter reads every order and no invoice: a sum of both would tell what the invoices come to.
    expect(says('desk')).toMatchObject({ tiles: [], order: null, many: null, takings: null })
    expect(says('accounts').tiles).toEqual(expect.arrayContaining(['today', 'month']))
    // The storekeeper packs every order, so each of them stays open to him, and so does how many wait. What they are worth together is asked of the owner.
    expect(says('warehouse')).toMatchObject({ tiles: [], order: null, many: null, takings: { is: 'closed', with: 'Đức' } })
    // The house says that a seller sees their own sales and never what somebody else sold. What the shop takes would tell them. Whoever keeps the books is told it still.
    expect(says('desk', 'own')).toMatchObject({ tiles: [], order: null, many: null, takings: { is: 'closed', with: 'Đức' } })
    expect(says('accounts', 'own').tiles).toEqual(expect.arrayContaining(['today', 'month']))
  })
})
