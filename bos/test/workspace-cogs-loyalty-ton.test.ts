import { describe, expect, it } from 'vitest'
import { batchName, type StockWords } from '../workspace/src/stock/stock-words.ts'
import { earnedOf } from '../workspace/src/profit/earned.ts'
import { plainly } from '../workspace/src/orders/server.ts'
import { cut } from '../workspace/src/roles/rights.ts'
import { plainPlan, pointsOf } from '../workspace/src/customers/points.ts'
import type { Order, Person, Role, Row, House } from '../workspace/src/base/model.ts'

describe('ton/ batch label, COGS cost privacy & loyalty history', () => {
  it('labels ton/ batches as having no receipt yet in Vietnamese and English', () => {
    const base = { id: 'b1', row: 'r1', came: '2026-12-01', by: 'u1', at: 1 }
    const t = { before: 'before', cameOn: 'came' } as unknown as StockWords
    expect(batchName({ ...base, code: 'ton/SP-1' }, t, 'vi')).toBe('ton/SP-1 (chưa có phiếu nhập)')
    expect(batchName({ ...base, code: 'ton/SP-1' }, t, 'en')).toBe('ton/SP-1 (no receipt yet)')
    expect(batchName({ ...base, code: 'LO-123' }, t, 'vi')).toBe('LO-123')
  })

  it('uses OrderLine.cost when no trips exist, keeps null-cost lines blind, and deducts return cost', () => {
    const house: House = { id: 'house', currency: 'VND', name: 'Shop', me: 'u1', at: 1 } as unknown as House
    const orders: Order[] = [
      {
        id: 'o1', number: 'HD-1', who: 'A', currency: 'VND', state: 'over',
        steps: [{ id: 's1', to: 'over', by: 'u1', at: Date.parse('2026-12-10T00:00:00+07:00') }],
        day: '2026-12-10', by: 'u1', at: Date.parse('2026-12-10T00:00:00+07:00'),
        lines: [
          { id: 'l1', words: 'Known', count: 2, price: 500000, cost: 300000, tax: '0', stock: 'p1' },
          { id: 'l2', words: 'Unknown', count: 1, price: 200000, tax: '0', stock: 'p2' },
        ],
        back: [{ id: 'b1', by: 'u1', at: Date.parse('2026-12-12T00:00:00+07:00'), lines: [{ line: 'l1', count: 1 }] }],
      },
    ]
    const rows: Row[] = [
      { id: 'p1', table: 't1', order: 1, values: { name: 'Known' }, by: 'u1', at: 1, made: 1 },
      { id: 'p2', table: 't1', order: 2, values: { name: 'Unknown' }, by: 'u1', at: 1, made: 1 },
    ]
    const table = { id: 't1', fields: [{ id: 'qty', type: 'number' }, { id: 'cost', type: 'number' }], stock: { field: 'qty', cost: 'cost' } }
    const here = {
      all: (k: string) => (k === 'order' ? orders : k === 'row' ? rows : k === 'house' ? [house] : k === 'table' ? [table] : []),
      one: (k: string, id?: string) => (k === 'house' ? house : k === 'row' ? rows.find((r) => r.id === id) : k === 'table' && id === 't1' ? table : undefined),
    } as any
    const earned = earnedOf(here, { costs: true })
    const l1 = earned.facts.find((f) => f.line === 'l1' && f.n > 0)
    const l1Back = earned.facts.find((f) => f.line === 'l1' && f.n < 0)
    const l2 = earned.facts.find((f) => f.line === 'l2')
    expect(l1?.cost).toBe(600000)
    expect(l1Back?.cost).toBe(-300000)
    expect(l2?.blind).toBe(true)
  })

  it('strips OrderLine.cost for cost-blind roles in both plainly.order and rights.cut', () => {
    const house = { id: 'house', currency: 'VND', me: 'owner' } as unknown as House
    const owner: Person = { id: 'owner', name: 'Owner', access: 'owner', roles: [] } as unknown as Person
    const sellerRole: Role = { id: 'r-seller', name: 'Seller', tables: { t1: { sees: 'all', money: 'hidden' } }, noSupplierPrices: true } as unknown as Role
    const seller: Person = { id: 's1', name: 'Seller', access: 'member', roles: ['r-seller'] } as unknown as Person
    const table = { id: 't1', fields: [{ id: 'qty', type: 'number' }, { id: 'cost', type: 'number' }], stock: { field: 'qty', cost: 'cost' } }
    const order: Order = {
      id: 'o1', number: 'HD-1', who: 'A', currency: 'VND', state: 'over', steps: [], by: 's1', at: 1,
      lines: [{ id: 'l1', words: 'P', count: 1, price: 500000, cost: 300000, tax: '0', stock: 'p1' }],
    }
    const people = [owner, seller]
    const here = {
      all: (k: string) => (k === 'role' ? [sellerRole] : k === 'person' ? people : k === 'house' ? [house] : k === 'table' ? [table] : []),
      one: (k: string, id?: string) => (k === 'role' && id === 'r-seller' ? sellerRole : k === 'person' ? people.find((p) => p.id === id) : k === 'house' ? house : k === 'table' && id === 't1' ? table : undefined),
    } as any
    const strippedServer = plainly.order!(order, order, { here, who: 's1' } as any) as Order
    expect(strippedServer.lines[0]!.cost).toBeUndefined()
    const keptOwner = plainly.order!(order, order, { here, who: 'owner' } as any) as Order
    expect(keptOwner.lines[0]!.cost).toBe(300000)
    const strippedCut = cut(here, [{ roles: [sellerRole], hidden: [], noPrices: true } as any], 'order', order, order, () => true) as Order
    expect(strippedCut.lines[0]!.cost).toBeUndefined()
  })

  it('replays buyer.pointsHistory, matches returns, floors net negative balances, skips pre-since orders, and keeps since in plainPlan', () => {
    const since = Date.parse('2027-01-01T00:00:00+07:00')
    const house = { id: 'house', currency: 'VND', points: { per: 10000, gifts: [], since } } as unknown as House
    expect(plainPlan(house.points!).since).toBe(since)
    const negBuyer = {
      id: 'c8', code: 'C8', by: 'u1', at: 1,
      pointsHistory: [
        { id: 'loyal:1', why: 'order' as const, points: 84, at: Date.parse('2026-08-03T00:00:00+07:00'), number: 'HD-12', of: 'o12' },
        { id: 'loyal:2', why: 'back' as const, points: -84, at: Date.parse('2026-08-20T00:00:00+07:00'), number: 'HD-12', of: 'o12' },
        { id: 'loyal:3', why: 'back' as const, points: -84, at: Date.parse('2026-08-25T00:00:00+07:00'), number: 'HD-12', of: 'o12' },
      ],
    }
    const oldOrder: Order = {
      id: 'o12', number: 'HD-12', row: 'c8', who: 'A', currency: 'VND', state: 'over',
      steps: [{ id: 's1', to: 'over', by: 'u1', at: Date.parse('2026-08-03T00:00:00+07:00') }],
      by: 'u1', at: Date.parse('2026-08-03T00:00:00+07:00'),
      lines: [{ id: 'l1', words: 'P', count: 1, price: 840000, tax: '0' }],
    }
    const here = {
      all: (k: string) => (k === 'order' ? [oldOrder] : k === 'house' ? [house] : []),
      one: (k: string, id?: string) => (k === 'house' ? house : k === 'buyer' && id === 'c8' ? negBuyer : undefined),
    } as any
    const pts = pointsOf(here, 'c8', house.points!, Date.parse('2027-01-02T00:00:00+07:00'))
    expect(pts.has).toBe(0)
    expect(pts.lines.reduce((s, l) => s + l.points, 0)).toBe(-84)
    expect(pts.lines).toHaveLength(3)

    // Customer 10 case: duplicate return on hd 18 exceeds hd 18's earned points and must deduct the extra 84 from hd 16 (131 - 84 = 47).
    const c10Buyer = {
      id: 'c10', code: 'C10', by: 'u1', at: 1,
      pointsHistory: [
        { id: 'loyal:10', why: 'order' as const, points: 131, at: Date.parse('2026-08-05T00:00:00+07:00'), number: 'HD-16', of: 'o16' },
        { id: 'loyal:11', why: 'order' as const, points: 188, at: Date.parse('2026-08-07T00:00:00+07:00'), number: 'HD-18', of: 'o18' },
        { id: 'loyal:12', why: 'back' as const, points: -84, at: Date.parse('2026-08-08T00:00:00+07:00'), number: 'HD-18', of: 'o18' },
        { id: 'loyal:13', why: 'back' as const, points: -188, at: Date.parse('2026-08-20T00:00:00+07:00'), number: 'HD-18', of: 'o18' },
      ],
    }
    const here10 = {
      all: (k: string) => (k === 'order' ? [] : k === 'house' ? [house] : []),
      one: (k: string, id?: string) => (k === 'house' ? house : k === 'buyer' && id === 'c10' ? c10Buyer : undefined),
    } as any
    const pts10 = pointsOf(here10, 'c10', house.points!, Date.parse('2027-01-02T00:00:00+07:00'))
    expect(pts10.has).toBe(47)
    expect(pts10.lines.reduce((s, l) => s + l.points, 0)).toBe(47)
  })
})
