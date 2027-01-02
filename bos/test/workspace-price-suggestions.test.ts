// Server integration tests for the owner-only unified price-suggestion queue:
// 1) Strict owner-only cost/margin wall: seller, staff, viewer, deputy (including cost-closed), guest, and agent receive 403/404 and zero cost/margin data.
// 2) Owner lists suggestions generated from real products + margin floors + rival quotes, approves one (updating live sell price + PriceRun audit trail), and dismisses one with reason.
import { afterEach, describe, expect, it } from 'vitest'
import type { Kinds, Rival, Role, Row, Table } from '../workspace/src/base/model.ts'
import { AT, open, shutAll } from './workspace-ways-kit.ts'

afterEach(async () => { await shutAll() })

const READ = { sees: 'all' } as const
const WORK = { sees: 'all', add: true, change: true } as const
const FULL = { sees: 'all', add: true, change: true, drop: true } as const

const makeRole = (id: string, more: Partial<Role> = {}): Role => ({
  id,
  name: id,
  icon: 'User',
  order: 1,
  by: 'ann',
  at: 1,
  opens: ['goods', 'till'],
  parts: {},
  tables: { t_goods: WORK },
  rest: READ,
  ...more,
}) as Role

const GOODS_TABLE = {
  id: 't_goods',
  name: 'Goods',
  one: 'Product',
  icon: 'Box',
  order: 1,
  views: [],
  by: 'ann',
  at: 1,
  fields: [
    { id: 'name', name: 'Name', type: 'text' },
    { id: 'code', name: 'Code', type: 'text' },
    { id: 'group', name: 'Category', type: 'choice', options: [{ id: 'core', label: 'Core' }, { id: 'premium', label: 'Premium' }] },
    { id: 'here', name: 'In stock', type: 'number' },
    { id: 'price', name: 'Price', type: 'money', currency: 'VND' },
    { id: 'cost', name: 'Cost', type: 'money', currency: 'VND' },
  ],
  stock: { field: 'here', cost: 'cost', moves: [] },
  sell: { price: 'price', code: 'code', group: 'group' },
} as unknown as Table

const row = (id: string, values: Row['values'], extra: Partial<Row> = {}): Row => ({
  id,
  table: 't_goods',
  order: 1,
  values,
  by: 'ann',
  at: 1,
  made: 1,
  ...extra,
})

async function setupShop() {
  const os = await open(undefined, { who: (req) => req.headers.get('user') })
  const now = Date.now()

  // Configure house: VND currency (0 minor digits -> exact integer VND), 20% default floor, 30% premium floor, costClosed + rivalsClosed enabled.
  os.box.patch('house', 'house', {
    currency: 'VND',
    costClosed: true,
    rivalsClosed: true,
    marginFloors: {
      defaultPct: 20,
      byCategory: { premium: 30 },
      overdueDays: 3,
    },
  })
  os.box.put('table', GOODS_TABLE as unknown as Kinds['table'])

  // 1. Below margin floor: cost 100_000, floor 20% -> 120_000, current price 110_000
  os.box.put('row', row('p_low', { name: 'Cast Iron Pan', code: 'PAN-1', group: 'core', here: 10, cost: 100_000, price: 110_000 }))
  // 2. Overpriced vs rival: cost 100_000, floor 20% -> 120_000, current price 180_000, rival min 140_000 (>5% above)
  os.box.put('row', row('p_over', { name: 'Steel Kettle', code: 'KET-2', group: 'core', here: 8, cost: 100_000, price: 180_000 }))
  // 3. Rival below floor: cost 100_000, premium floor 30% -> 130_000, current price 150_000, rival min 115_000 (<130_000)
  os.box.put('row', row('p_hold', { name: 'Chef Knife', code: 'KNF-3', group: 'premium', here: 5, cost: 100_000, price: 150_000 }))
  // 4. Missing cost: cost unset, price 200_000, rival 190_000
  os.box.put('row', row('p_nocost', { name: 'Glass Carafe', code: 'CRF-4', group: 'core', here: 6, price: 200_000 }))
  // 5. Underpriced vs rival: cost 100_000, floor 120_000, current price 130_000, rival min 180_000
  os.box.put('row', row('p_under', { name: 'Tea Strainer', code: 'STR-5', group: 'core', here: 12, cost: 100_000, price: 130_000 }))
  // 6. Healthy aligned SKU: cost 100_000, floor 120_000, current price 142_000, rival 140_000 (+1.4%)
  os.box.put('row', row('p_ok', { name: 'Oak Board', code: 'BRD-6', group: 'core', here: 9, cost: 100_000, price: 142_000 }))

  const rival = (id: string, rowId: string, shop: string, cents: number, extra: Partial<Rival> = {}): Rival => ({
    id,
    row: rowId,
    shop,
    url: `https://${shop}/p/${rowId}`,
    said: { same: true, by: 'ann', at: now },
    seen: [{ cents, currency: 'VND', at: now - 1000, by: 'ann' }],
    by: 'ann',
    at: now - 1000,
    ...extra,
  })

  os.box.put('rival', rival('rv_over_1', 'p_over', 'rival-a.example', 140_000))
  os.box.put('rival', rival('rv_over_2', 'p_over', 'rival-b.example', 150_000))
  // Excluded rivals on p_over: marked different (`same: false`) & unreviewed (`needsReview: true`) must never affect min
  os.box.put('rival', rival('rv_over_diff', 'p_over', 'wrong-item.example', 50_000, { said: { same: false, by: 'ann', at: now } }))
  os.box.put('rival', rival('rv_over_review', 'p_over', 'unconfirmed.example', 60_000, { said: undefined, needsReview: true }))

  os.box.put('rival', rival('rv_hold_1', 'p_hold', 'cheap-shop.example', 115_000))
  os.box.put('rival', rival('rv_nocost_1', 'p_nocost', 'rival-a.example', 190_000))
  os.box.put('rival', rival('rv_under_1', 'p_under', 'rival-a.example', 180_000))
  os.box.put('rival', rival('rv_ok_1', 'p_ok', 'rival-a.example', 140_000))

  // Non-owner roles: seller, staff, viewer, and deputy
  const roles = [
    makeRole('seller', { rivals: 'see', tables: { t_goods: { ...WORK, money: 'read', columns: { cost: 'hidden' } } } }),
    makeRole('staff', { rivals: 'edit', tables: { t_goods: WORK } }),
    makeRole('viewer', { tables: { t_goods: READ } }),
    makeRole('deputy', { deputy: true, rivals: 'keep', tables: { t_goods: FULL }, rest: FULL }),
  ]
  for (const r of roles) os.box.put('role', r)
  os.box.patch('person', 'bob', { roles: ['seller'] })
  await os.box.settled()

  const get = (who: string, qs = '') => os.fetch(new Request(`${AT}/api/modules/goods/price-suggestions${qs ? `?${qs}` : ''}`, {
    method: 'GET',
    headers: { user: who, origin: AT },
  }))
  const approve = (who: string, body: object) => os.fetch(new Request(`${AT}/api/modules/goods/price-suggestions/approve`, {
    method: 'POST',
    headers: { user: who, origin: AT, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  }))
  const dismiss = (who: string, body: object) => os.fetch(new Request(`${AT}/api/modules/goods/price-suggestions/dismiss`, {
    method: 'POST',
    headers: { user: who, origin: AT, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  }))

  return { os, get, approve, dismiss }
}

describe('strict owner-only cost/margin wall on price suggestions', () => {
  it('blocks seller, staff, viewer, and deputy with 403 and zero cost/margin/suggestion data', async () => {
    const { os, get, approve, dismiss } = await setupShop()

    for (const roleId of ['seller', 'staff', 'viewer', 'deputy'] as const) {
      os.box.patch('person', 'bob', { roles: [roleId] })
      await os.box.settled()

      const resGet = await get('bob')
      expect(resGet.status, `${roleId} GET`).toBe(403)
      const textGet = await resGet.text()
      expect(textGet).toBe(JSON.stringify({ error: 'forbidden' }))
      expect(textGet).not.toContain('100000')
      expect(textGet).not.toContain('120000')
      expect(textGet).not.toContain('p_low')
      expect(textGet).not.toContain('margin')

      const resApprove = await approve('bob', { row: 'p_low', price: 120_000 })
      expect(resApprove.status, `${roleId} approve`).toBe(403)
      expect(os.box.one('row', 'p_low')!.values.price).toBe(110_000)

      const resDismiss = await dismiss('bob', { row: 'p_low', reason: 'not allowed' })
      expect(resDismiss.status, `${roleId} dismiss`).toBe(403)
    }

    // Guest and agent are also blocked with zero data
    expect((await get('gus')).status).toBe(404)
    expect((await get('scout')).status).toBe(404)
    expect((await approve('gus', { row: 'p_low', price: 120_000 })).status).toBe(404)
    expect((await approve('scout', { row: 'p_low', price: 120_000 })).status).toBe(404)
  })
})

describe('owner price suggestion queue workflow & audit trail', () => {
  it('lists all 5 signals accurately, ignores excluded rivals, and supports reason + floorBps filters', async () => {
    const { get } = await setupShop()

    const res = await get('ann')
    expect(res.status).toBe(200)
    const data = await res.json() as {
      summary: { total: number; pending: number; applied: number; dismissed: number; byReason: Record<string, number> }
      items: Array<Record<string, unknown>>
    }

    expect(data.summary).toEqual({
      total: 5,
      pending: 5,
      applied: 0,
      dismissed: 0,
      byReason: {
        below_margin_floor: 1,
        rival_below_floor: 1,
        overpriced_vs_rival: 1,
        missing_cost: 1,
        underpriced_vs_rival: 1,
      },
    })

    const byRow = new Map(data.items.map((item) => [item.row as string, item]))
    expect(byRow.has('p_ok')).toBe(false)
    expect(byRow.get('p_low')).toMatchObject({
      reason: 'below_margin_floor',
      currentPrice: 110_000,
      cost: 100_000,
      floorPrice: 120_000,
      suggestedPrice: 120_000,
      deltaMinor: 10_000,
    })
    // Excluded rivals (50_000 diff, 60_000 needsReview) must NOT pollute p_over!
    expect(byRow.get('p_over')).toMatchObject({
      reason: 'overpriced_vs_rival',
      rivalMin: 140_000,
      rivalMedian: 145_000,
      rivalCount: 2,
      suggestedPrice: 140_000,
      deltaMinor: -40_000,
    })
    expect(byRow.get('p_hold')).toMatchObject({
      reason: 'rival_below_floor',
      action: 'hold_floor',
      floorPrice: 130_000,
      rivalMin: 115_000,
      suggestedPrice: 130_000, // held at floor, NEVER 115_000
      rivalBelowFloor: true,
    })
    expect(byRow.get('p_nocost')).toMatchObject({
      reason: 'missing_cost',
      cost: null,
      marginFloor: null,
      suggestedPrice: null,
      rivalMin: 190_000,
    })
    expect(byRow.get('p_under')).toMatchObject({
      reason: 'underpriced_vs_rival',
      suggestedPrice: 180_000,
      deltaMinor: 50_000,
    })

    // Reason filter
    const onlyOver = await (await get('ann', 'reason=overpriced_vs_rival')).json() as { items: Array<{ row: string }> }
    expect(onlyOver.items.map((i) => i.row)).toEqual(['p_over'])
  })

  it('applies approved suggestion through audited PriceRun, enforces invalid/below-cost guards, and handles dismissal with reason', async () => {
    const { os, get, approve, dismiss } = await setupShop()

    // Invalid prices refused without touching live product prices
    expect((await approve('ann', { row: 'p_low', price: 0 })).status).toBe(422)
    expect((await approve('ann', { row: 'p_low', price: -500 })).status).toBe(422)
    expect((await approve('ann', { row: 'p_low', price: 120_000.5 })).status).toBe(422)
    expect((await approve('ann', { row: 'p_low', price: 90_000 })).status).toBe(422) // below cost 100_000
    expect((await approve('ann', { row: 'p_low', price: 115_000 })).status).toBe(422) // below 120_000 floor without override+reason
    expect(os.box.one('row', 'p_low')!.values.price).toBe(110_000)

    // Approve p_over using suggested price (140_000) with explicit audit reason
    const appliedRes = await approve('ann', { row: 'p_over', reason: 'Match lowest daily rival' })
    expect(appliedRes.status).toBe(200)
    const applied = await appliedRes.json() as {
      ok: boolean
      status: string
      row: string
      priorPrice: number
      appliedPrice: number
      runId: string
      actor: string
      reason: string
    }
    expect(applied).toMatchObject({
      ok: true,
      status: 'applied',
      row: 'p_over',
      priorPrice: 180_000,
      appliedPrice: 140_000,
      actor: 'ann',
      reason: 'Match lowest daily rival',
    })
    expect(applied.runId).toMatch(/^PB-/)

    // Live product sell price updated AND PriceRun audit record written (reason stays on owner-only PriceRun, never leaked on public row.priceSign)
    const updatedRow = os.box.one('row', 'p_over')!
    expect(updatedRow.values.price).toBe(140_000)
    expect(updatedRow.priceSign).toMatchObject({ id: applied.runId, field: 'price' })
    expect(updatedRow.priceSign?.reason).toBeUndefined()
    const run = os.box.one('priceRun', applied.runId)!
    expect(run).toBeDefined()
    expect(run.by).toBe('ann')
    expect(run.reason).toBe('Match lowest daily rival')
    expect(run.lines).toEqual([expect.objectContaining({
      row: 'p_over',
      field: 'price',
      currency: 'VND',
      previous: 180_000,
      next: 140_000,
    })])

    // Custom override price on p_low (125_000 >= 120_000 floor)
    const customRes = await approve('ann', { row: 'p_low', price: 125_000, reason: 'Rounded above floor' })
    expect(customRes.status).toBe(200)
    expect(os.box.one('row', 'p_low')!.values.price).toBe(125_000)

    // Dismissing requires a non-empty reason
    expect((await dismiss('ann', { row: 'p_hold', reason: '   ' })).status).toBe(422)

    // Dismiss p_hold with a recorded reason -> price untouched, disappears from pending queue
    const disRes = await dismiss('ann', { row: 'p_hold', reason: 'Keep premium positioning' })
    expect(disRes.status).toBe(200)
    expect(await disRes.json()).toMatchObject({
      ok: true,
      status: 'dismissed',
      row: 'p_hold',
      suggestionReason: 'rival_below_floor',
      actor: 'ann',
      reason: 'Keep premium positioning',
    })
    expect(os.box.one('row', 'p_hold')!.values.price).toBe(150_000)

    // Pending queue now excludes applied (p_over, p_low) and dismissed (p_hold)
    const pendingAfter = await (await get('ann', 'status=pending')).json() as {
      summary: { pending: number; applied: number; dismissed: number }
      items: Array<{ row: string }>
    }
    expect(pendingAfter.summary).toMatchObject({ pending: 2, applied: 2, dismissed: 1 })
    expect(pendingAfter.items.map((i) => i.row).sort()).toEqual(['p_nocost', 'p_under'])

    // Dismissed and applied tabs expose full audit metadata to the owner
    const dismissedList = await (await get('ann', 'status=dismissed')).json() as {
      items: Array<{ row: string; status: string; decision?: { actor: string; reason: string } }>
    }
    expect(dismissedList.items).toHaveLength(1)
    expect(dismissedList.items[0]).toMatchObject({
      row: 'p_hold',
      status: 'dismissed',
      decision: { actor: 'ann', reason: 'Keep premium positioning' },
    })

    const appliedList = await (await get('ann', 'status=applied')).json() as {
      items: Array<{ row: string; status: string; decision?: { priorPrice: number; appliedPrice: number; runId: string } }>
    }
    expect(appliedList.items).toHaveLength(2)
    expect(appliedList.items.find((i) => i.row === 'p_over')?.decision).toMatchObject({
      priorPrice: 180_000,
      appliedPrice: 140_000,
      runId: applied.runId,
    })

    // Non-owner /api/all snapshot STILL contains zero cost or suggestion decision leak
    const bobAll = await os.fetch(new Request(`${AT}/api/all`, { headers: { user: 'bob', origin: AT } }))
    const bobText = await bobAll.text()
    expect(bobText).not.toContain('Keep premium positioning')
    expect(bobText).not.toContain('Match lowest daily rival')
  })
})
