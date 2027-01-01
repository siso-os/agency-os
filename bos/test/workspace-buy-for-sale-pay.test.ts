// Real-server tests for "Mua để bán" deposit/full payment + invoice creation, double-tap idempotency,
// and server-side ordinary-sale rights enforcement (both legacy and manual buy-to-sell modes).
import { afterEach, describe, expect, it } from 'vitest'
import { buyForSaleRoles, mayBuyForSale, mayMakeBill } from '../workspace/src/orders/buy-for-sale.ts'
import { bare } from '../workspace/src/bare.ts'
import { newId, type Role } from '../workspace/src/base/model.ts'
import { came, open, shutAll } from './workspace-ways-kit.ts'

afterEach(async () => { await shutAll() })

function seedBase(os: Awaited<ReturnType<typeof open>>, opts: { currency?: string } = {}) {
  const tableId = os.box.all('table')[0]!.id
  const currency = opts.currency ?? os.box.one('house', 'house')!.currency
  const now = Date.now()
  const table = os.box.one('table', tableId)!
  os.box.put('table', {
    ...table,
    fields: [
      { id: 'name', name: 'Tên', type: 'text' },
      { id: 'price', name: 'Giá bán', type: 'money', currency },
      { id: 'code', name: 'Mã hàng', type: 'text' },
    ],
    sell: { price: 'price', code: 'code' },
  })
  os.box.put('table', {
    ...table,
    id: 'cust-tbl', name: 'Khách hàng', order: 2, use: 'customers', sell: undefined,
    fields: [
      { id: 'name', name: 'Tên', type: 'text' },
      { id: 'phone', name: 'Điện thoại', type: 'phone' },
      { id: 'mst', name: 'Mã số thuế', type: 'text' },
      { id: 'addr', name: 'Địa chỉ', type: 'text' },
    ],
  })
  os.box.put('row', { id: 'sku1', table: tableId, order: 1, by: 'ann', at: 1, made: 1, values: { name: 'Đèn bàn LED', code: 'LED-001', price: 1_000_000 } })
  os.box.put('row', { id: 'sup1', table: tableId, order: 2, by: 'ann', at: 1, made: 1, values: { name: 'Xưởng Bắc' } })
  os.box.put('row', {
    id: 'cust1', table: 'cust-tbl', order: 1, by: 'ann', at: 1, made: 1,
    values: { name: 'Anh Minh', phone: '0901234567', mst: '0312345678', addr: '12 Lê Lợi, Q1' },
  })
  os.box.put('supply', {
    id: 'list1', seller: 'sup1', name: 'Daily', way: 'file', currency, read: now, reads: [], changes: [],
    lines: [{ code: 'XB-LED1', name: 'Đèn bàn LED', left: 10, price: 600_000, seenAt: now }],
    by: 'ann', at: 1,
  })
  os.box.put('pair', {
    id: 'pair1', seller: 'sup1', code: 'XB-LED1',
    steps: [{ id: 'ps1', to: 'held', row: 'sku1', by: 'ann', at: 1 }],
    by: 'ann', at: 1,
  })
  return { currency, now }
}

describe('buy-for-sale deposit, bill, idempotency and rights', () => {
  it('creates order, customer bill (with phone/MST/SKU), and deposit payment together; prevents double-tap charging', async () => {
    const os = await open()
    const bob = await came(os, 'bob')
    const { currency } = seedBase(os)
    await os.box.settled()

    const url = '/api/modules/orders/buy-for-sale'
    const requestKey = 'bfs-key-' + newId()
    const orderId = newId()
    const payload = {
      action: 'place',
      newOrderId: orderId,
      requestKey,
      makeBill: true,
      who: 'Anh Minh',
      row: 'cust1',
      currency,
      lines: [{ stock: 'sku1', supplierRow: 'sup1', count: 2, sellPrice: 1_000_000 }],
      payments: [{ way: 'transfer', amount: 600_000 }],
    }

    // Fire two concurrent taps with the exact same requestKey.
    const [r1, r2] = await Promise.all([
      bob.say<{ ok: boolean; order: string; bill: string; payments: string[]; duplicate?: boolean }>('POST', url, payload),
      bob.say<{ ok: boolean; order: string; bill: string; payments: string[]; duplicate?: boolean }>('POST', url, payload),
    ])
    expect(r1.status).toBe(200)
    expect(r2.status).toBe(200)
    expect(r1.order).toBe(orderId)
    expect(r2.order).toBe(orderId)
    expect(r2.bill).toBe(r1.bill)
    expect(r2.payments).toEqual(r1.payments)

    expect(os.box.all('order').filter((o) => o.id === orderId)).toHaveLength(1)
    const bills = os.box.all('bill').filter((b) => b.order === orderId)
    expect(bills).toHaveLength(1)
    expect(bills[0]).toMatchObject({ way: 'in', state: 'sent', phone: '0901234567', taxCode: '0312345678', address: '12 Lê Lợi, Q1' })
    expect(bills[0]!.lines[0]!.sku).toBe('LED-001')

    const pays = os.box.all('payment').filter((p) => p.order === orderId)
    expect(pays).toHaveLength(1)
    expect(pays[0]).toMatchObject({ dir: 'in', way: 'transfer', for: 'deposit', amount: 600_000, bill: bills[0]!.id })

    // Replaying same requestKey with a NEW orderId and different payment amount is refused (409).
    const conflict = await bob.say('POST', url, { ...payload, newOrderId: newId(), payments: [{ way: 'transfer', amount: 900_000 }] })
    expect(conflict.status).toBe(409)
    expect(os.box.all('payment').filter((p) => p.order === orderId)).toHaveLength(1)

    // Full split payment on a new sale marks the bill paid immediately.
    const fullKey = 'bfs-full-' + newId()
    const fullRes = await bob.say<{ order: string; bill: string; payments: string[] }>('POST', url, {
      action: 'place',
      requestKey: fullKey,
      makeBill: true,
      who: 'Anh Minh',
      row: 'cust1',
      currency,
      lines: [{ stock: 'sku1', supplierRow: 'sup1', count: 1, sellPrice: 1_000_000 }],
      payments: [{ way: 'cash', amount: 400_000 }, { way: 'transfer', amount: 600_000 }],
    })
    expect(fullRes.status).toBe(200)
    expect(os.box.one('bill', fullRes.bill)?.state).toBe('paid')
    expect(os.box.all('payment').filter((p) => p.order === fullRes.order)).toHaveLength(2)

    // Overpayment is refused with 400.
    const overRes = await bob.say('POST', url, {
      action: 'place',
      requestKey: 'bfs-over-' + newId(),
      makeBill: true,
      who: 'Anh Minh',
      currency,
      lines: [{ stock: 'sku1', supplierRow: 'sup1', count: 1, sellPrice: 1_000_000 }],
      payments: [{ way: 'cash', amount: 1_100_000 }],
    })
    expect(overRes.status).toBe(400)
  })

  it('refuses a user without ordinary sale rights (orders.add) on the server', async () => {
    const os = await open()
    const { currency } = seedBase(os)
    const viewerRole: Role = {
      id: 'viewer-only', name: 'Viewer', icon: 'Eye:info', order: 1, opens: [], by: 'ann', at: 1,
      tables: {}, rest: { sees: 'all' },
      parts: { orders: { sees: 'all' }, bills: { sees: 'all' } },
    }
    os.box.put('role', viewerRole)
    const bob = os.box.one('person', 'bob')!
    os.box.put('person', { ...bob, access: 'member', roles: ['viewer-only'] })
    await os.box.settled()

    const clerk = await came(os, 'bob')
    const denied = await clerk.say('POST', '/api/modules/orders/buy-for-sale', {
      action: 'place',
      requestKey: 'bfs-deny-' + newId(),
      makeBill: true,
      who: 'Anh Minh',
      currency,
      lines: [{ stock: 'sku1', supplierRow: 'sup1', count: 1, sellPrice: 1_000_000 }],
      payments: [{ way: 'cash', amount: 500_000 }],
    })
    expect(denied.status).toBe(403)
    expect(os.box.all('order')).toHaveLength(0)
    expect(os.box.all('bill')).toHaveLength(0)
    expect(os.box.all('payment')).toHaveLength(0)
  })

  it('supports deposit + bill + double-tap idempotency in manual buy-to-sell mode too', async () => {
    const os = await open(undefined, {
      first: () => ({
        ...bare({
          currency: 'VND', lang: 'vi', sellingPolicy: { manualBuying: true },
          payto: { holder: 'CỬA HÀNG MẪU', bank: '970436', number: '0071001234567' },
          settings: {
            version: 1, business: { name: 'Cửa hàng mẫu', kind: 'shop', currency: 'VND' },
            packs: { vietnam: true, shop: true }, roles: [], tables: [],
            rules: { buyToSell: [], caps: {}, band: 0, agreedPrices: 'downToCost' },
          },
        }),
      }),
    })
    const { currency } = seedBase(os, { currency: 'VND' })
    await os.box.settled()
    const clerk = await came(os, 'me')
    const url = '/api/modules/orders/buy-for-sale'
    const { offers } = await clerk.say<{ offers: { id: string }[] }>('POST', url, { action: 'options', rows: ['sku1'] })
    expect(offers.length).toBeGreaterThan(0)
    const requestKey = 'bfs-manual-' + newId()
    const body = {
      action: 'place',
      requestKey,
      makeBill: true,
      who: 'Anh Minh',
      row: 'cust1',
      currency,
      lines: [{ choice: offers[0]!.id, name: 'Đèn bàn LED', count: 2, sellPrice: 1_000_000 }],
      payments: [{ way: 'transfer', amount: 700_000 }],
    }
    const r1 = await clerk.say<{ order: string; bill: string; payments: string[]; why?: string }>('POST', url, body)
    const r2 = await clerk.say<{ order: string; bill: string; payments: string[]; duplicate?: boolean }>('POST', url, body)
    expect(r1.status, JSON.stringify(r1)).toBe(200)
    expect(r2.status).toBe(200)
    expect(r2.order).toBe(r1.order)
    expect(r2.bill).toBe(r1.bill)
    expect(os.box.all('payment').filter((p) => p.order === r1.order)).toHaveLength(1)
    expect(os.box.all('bill').filter((b) => b.order === r1.order)).toHaveLength(1)
    expect(os.box.one('bill', r1.bill)?.state).toBe('sent')
  })

  it('edits waiting web-order lines (qty, price, discount, add/remove line) as seller staff and refuses unauthorized role', async () => {
    const os = await open(undefined, {
      first: () => ({
        ...bare({
          currency: 'VND', lang: 'vi', sellingPolicy: { manualBuying: true },
          till: { agreedPrices: 'downToCost' },
          payto: { holder: 'CỬA HÀNG MẪU', bank: '970436', number: '0071001234567' },
          settings: {
            version: 1, business: { name: 'Cửa hàng mẫu', kind: 'shop', currency: 'VND' },
            packs: { vietnam: true, shop: true }, roles: [], tables: [],
            rules: { buyToSell: ['seller'], caps: {}, band: 0, agreedPrices: 'downToCost' },
          },
        }),
      }),
    })
    const { currency, now } = seedBase(os, { currency: 'VND' })
    const sellerRole: Role = {
      id: 'seller', name: 'Bán hàng', icon: 'ShoppingBag:info', order: 1, opens: [], by: 'ann', at: 1,
      tables: {}, rest: { sees: 'all' },
      parts: { orders: { sees: 'all', add: true, change: true }, bills: { sees: 'all', add: true, change: true } },
    }
    const viewerRole: Role = {
      id: 'viewer-only', name: 'Chỉ xem', icon: 'Eye:info', order: 2, opens: [], by: 'ann', at: 1,
      tables: {}, rest: { sees: 'all' },
      parts: { orders: { sees: 'all' }, bills: { sees: 'all' } },
    }
    os.box.put('role', sellerRole)
    os.box.put('role', viewerRole)
    const bob = os.box.one('person', 'bob')
    os.box.put('person', { id: 'bob', name: 'Bob', role: '', team: '', email: 'bob@team.test', ...bob, access: 'member', roles: ['seller'] })
    const cy = os.box.one('person', 'cy')
    os.box.put('person', { id: 'cy', name: 'Cy', role: '', team: '', email: 'cy@team.test', ...cy, access: 'member', roles: ['viewer-only'] })
    const holdUntil = now + 14 * 86_400_000
    os.box.put('order', {
      id: 'ord-web-1', number: 'DH-WEB1', state: 'draft', currency, who: 'Chị Lan Web', row: 'cust1',
      place: '12 Lê Lợi, Q1', to: { name: 'Chị Lan Web', phone: '0901234567' },
      placed: { way: 'delivery', phone: '0901234567', pay: 'delivery', lang: 'vi', thread: 't1', holds: { until: holdUntil } },
      day: '2026-12-31', by: 'me', at: now, taxIn: true, steps: [],
      lines: [
        { id: 'wl-1', stock: 'sku1', words: 'Đèn bàn LED', count: 1, price: 1_000_000, tax: '0' },
        { id: 'wl-keep', words: 'Phụ kiện có sẵn', count: 1, price: 200_000, tax: '0' },
        { id: 'wl-drop', words: 'Dây nối thừa', count: 1, price: 50_000, tax: '0' },
      ],
    })
    await os.box.settled()
    const url = '/api/modules/orders/buy-for-sale'
    const viewer = await came(os, 'cy')
    const denied = await viewer.say('POST', url, { action: 'options', rows: ['sku1'] })
    expect(denied.status).toBe(403)

    const seller = await came(os, 'bob')
    const { offers } = await seller.say<{ offers: { id: string }[] }>('POST', url, { action: 'options', rows: ['sku1'] })
    expect(offers.length).toBeGreaterThan(0)
    const lossRes = await seller.say('POST', url, {
      action: 'place', orderId: 'ord-web-1', editLines: true, makeBill: true, requestKey: 'bfs-loss-' + newId(),
      who: 'Chị Lan Web', row: 'cust1', currency,
      lines: [{ line: 'wl-1', choice: offers[0]!.id, name: 'Đèn bàn LED', count: 1, sellPrice: 500_000 }],
    })
    expect(lossRes.status).toBe(403)
    const res = await seller.say<{ order: string; bill: string; payments: string[] }>('POST', url, {
      action: 'place', orderId: 'ord-web-1', editLines: true, removedLines: ['wl-drop'], makeBill: true, requestKey: 'bfs-web-' + newId(),
      who: 'Chị Lan Web', row: 'cust1', currency,
      lines: [
        { line: 'wl-1', choice: offers[0]!.id, name: 'Đèn bàn LED', count: 3, sellPrice: 950_000, off: { percent: '10' } },
        { choice: offers[0]!.id, name: 'Đèn bàn LED', count: 1, sellPrice: 900_000 },
      ],
      payments: [{ way: 'transfer', amount: 1_000_000 }],
    })
    expect(res.status, JSON.stringify(res)).toBe(200)
    const updated = os.box.one('order', 'ord-web-1')!
    expect(updated.state).toBe('confirmed')
    expect(updated.placed?.holds?.until).toBe(holdUntil)
    expect(updated.lines).toHaveLength(3)
    expect(updated.lines.find((l) => l.id === 'wl-drop')).toBeUndefined()
    expect(updated.lines.find((l) => l.id === 'wl-1')).toMatchObject({ count: 3, price: 950_000, off: { percent: '10' } })
    expect(updated.lines.find((l) => l.id === 'wl-keep')).toMatchObject({ count: 1, price: 200_000 })
    expect(updated.lines.some((l) => l.id !== 'wl-1' && l.id !== 'wl-keep' && l.count === 1 && l.price === 900_000)).toBe(true)
    expect(os.box.all('buy').filter((b) => b.order === 'ord-web-1' && b.state === 'draft')).toHaveLength(1)
    expect(os.box.one('bill', res.bill)?.state).toBe('sent')
    expect(os.box.all('payment').filter((p) => p.order === 'ord-web-1')).toHaveLength(1)
  })

  it('checks buyToSell role names and bills.add before showing invoice option or letting denied roles call options', async () => {
    const os = await open(undefined, {
      first: () => ({
        ...bare({
          currency: 'VND', lang: 'vi', sellingPolicy: { manualBuying: true },
          payto: { holder: 'CỬA HÀNG MẪU', bank: '970436', number: '0071001234567' },
          settings: {
            version: 1, business: { name: 'Cửa hàng mẫu', kind: 'shop', currency: 'VND' },
            packs: { vietnam: true, shop: true }, roles: [], tables: [],
            rules: { buyToSell: ['r_deputy'], caps: {}, band: 0, agreedPrices: 'downToCost' },
          },
        }),
      }),
    })
    const { currency } = seedBase(os, { currency: 'VND' })
    const rDeputy: Role = {
      id: 'r_deputy', name: 'Phó quản lý', icon: 'Shield:ok', order: 1, opens: ['orders'], by: 'me', at: 1,
      tables: {}, rest: { sees: 'all' },
      parts: { orders: { sees: 'all', add: true, change: true }, bills: { sees: 'all', add: true, change: true } },
    }
    const rDeputyNoBill: Role = {
      id: 'r_deputy_nobill', name: 'Phụ bán', icon: 'User:info', order: 2, opens: ['orders'], by: 'me', at: 1,
      tables: {}, rest: { sees: 'all' },
      parts: { orders: { sees: 'all', add: true, change: true } },
    }
    const rSeller: Role = {
      id: 'r_seller', name: 'Bán sỉ', icon: 'Store:info', order: 3, opens: ['orders'], by: 'me', at: 1,
      tables: {}, rest: { sees: 'all' },
      parts: { orders: { sees: 'all', add: true } },
    }
    os.box.put('role', rDeputy)
    os.box.put('role', rDeputyNoBill)
    os.box.put('role', rSeller)
    os.box.put('person', { id: 'dep1', name: 'Bình', role: 'Phó quản lý', team: '', email: 'b@shop.test', access: 'member', roles: ['r_deputy'], presence: 'here' })
    os.box.put('person', { id: 'dep2', name: 'Cúc', role: 'Phụ bán', team: '', email: 'c@shop.test', access: 'member', roles: ['r_deputy_nobill'], presence: 'here' })
    os.box.put('person', { id: 'sel1', name: 'Dũng', role: 'Bán sỉ', team: '', email: 'd@shop.test', access: 'member', roles: ['r_seller'], presence: 'here' })
    await os.box.settled()

    expect(buyForSaleRoles(os.box)).toEqual(['Phó quản lý'])
    expect(mayBuyForSale(os.box, os.box.one('person', 'dep1'))).toBe(true)
    expect(mayMakeBill(os.box, os.box.one('person', 'dep1'))).toBe(true)
    expect(mayMakeBill(os.box, os.box.one('person', 'dep2'))).toBe(false)
    expect(mayBuyForSale(os.box, os.box.one('person', 'sel1'))).toBe(false)

    // Deputy with bills.add completes order + PO + bill + deposit end to end
    const dep = await came(os, 'dep1')
    const url = '/api/modules/orders/buy-for-sale'
    const { offers } = await dep.say<{ offers: { id: string }[] }>('POST', url, { action: 'options', rows: ['sku1'] })
    expect(offers.length).toBeGreaterThan(0)
    const placed = await dep.say<{ order: string; bill: string; payments: string[] }>('POST', url, {
      action: 'place', requestKey: 'bfs-dep-' + newId(), makeBill: true,
      who: 'Anh Minh', row: 'cust1', currency,
      lines: [{ choice: offers[0]!.id, name: 'Đèn bàn LED', count: 1, sellPrice: 1_000_000 }],
      payments: [{ way: 'transfer', amount: 300_000 }],
    })
    expect(placed.status, JSON.stringify(placed)).toBe(200)
    expect(os.box.one('bill', placed.bill)?.state).toBe('sent')
    expect(os.box.all('payment').filter((p) => p.order === placed.order)).toHaveLength(1)
    expect(os.box.all('buy').filter((b) => b.order === placed.order)).toHaveLength(1)

    // Denied seller gets 403 on server too
    const sel = await came(os, 'sel1')
    const denied = await sel.say('POST', url, { action: 'options', query: '' })
    expect(denied.status).toBe(403)
  })
})
