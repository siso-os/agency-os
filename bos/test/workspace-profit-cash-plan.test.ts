// Cash plan against actual: learned in-month customer collection share, blended sales cash-in plan,
// exact revenue vs timing variance split, closing-cash projection chaining, and owner cash-floor warning.
import { describe, expect, it } from 'vitest'
import type { Box } from '../workspace/src/base/box.ts'
import type { Bill, Budget, Held, House, Kind, Order, Payment, Person } from '../workspace/src/base/model.ts'
import type { World } from '../workspace/src/base/line.ts'
import { cashPlanOf, learnedCollectShare, setCashPlanSettings } from '../workspace/src/profit/cash-plan.ts'
import { periodOf } from '../workspace/src/profit/period.ts'
import { plPlanId, writePlanReason } from '../workspace/src/profit/pl-plan.ts'
import { piecesOf } from '../workspace/src/profit/statement.ts'
import { asSeen } from '../workspace/src/server/sight.ts'

const at = (day: string, hour = 12) => new Date(`${day}T${String(hour).padStart(2, '0')}:00`).getTime()
const house = (more: Partial<House> = {}): House => ({
  id: 'house', currency: 'USD', lang: 'en',
  book: { on: '2026-06-30', cash: 1000_00, bank: 4000_00 },
  ...more,
} as House)
const order = (id: string, price: number, day: string): Order => ({
  id, number: id.toUpperCase(), who: 'Alder',
  lines: [{ id: 'l1', words: 'Goods', count: 1, price, tax: '0' }],
  currency: 'USD', state: 'over', steps: [{ id: 's', to: 'over', by: 'ann', at: at(day) }], by: 'ann', at: at(day),
})
const payment = (id: string, orderId: string, amount: number, day: string): Payment => ({
  id, dir: 'in', way: 'transfer', for: 'rest', amount, currency: 'USD', order: orderId, on: day, by: 'ann', at: at(day),
})
const budget = (month: string, cost: string, cents: number): Budget => ({
  id: `${month} ${cost}`, month, cost, cents, steps: [], by: 'ann', at: 1,
})

function open(more: Held, me = 'ann') {
  const kept: Held = {
    house: [house()],
    person: [{ id: 'ann', name: 'Ann', access: 'owner' }, { id: 'bo', name: 'Bo', access: 'member' }] as Person[],
    ...more,
  }
  const w: World = {
    all: (of: Kind) => (kept[of] ?? []) as never,
    one: (of: Kind, id: string | null | undefined) => (kept[of] as { id: string }[] | undefined)?.find((one) => one.id === id) as never,
  }
  const box = {
    kept, ...w, me,
    put: (of: Kind, item: { id: string }) => {
      kept[of] = [...(w.all(of) as { id: string }[]).filter((e) => e.id !== item.id), item] as never
      return item
    },
    patch: (of: Kind, id: string, patch: Record<string, unknown>) => {
      const had = w.one(of, id) as unknown as Record<string, unknown>
      const next = { ...had, ...patch }
      kept[of] = [...(w.all(of) as { id: string }[]).filter((e) => e.id !== id), next] as never
      return next
    },
  } as unknown as Box & { kept: Held; me: string }
  return box
}

describe('cash plan against actual', () => {
  it('learns in-month collection share from last 3 full months and caps overpayments per sale', () => {
    // Today is 2026-11-15 -> lookback is Aug, Sep, Oct 2026.
    // Sale 1 (Sep): $1,000 paid $700 in Sep (rest in Oct -> ignored for in-month)
    // Sale 2 (Oct): $500 paid $500 in Oct + $100 overpay in Oct (capped at $500)
    // Learned = ($700 + $500) / ($1,000 + $500) = 8000 bps (80%)
    const box = open({
      order: [order('o1', 1000_00, '2026-09-10'), order('o2', 500_00, '2026-10-12')],
      payment: [
        payment('p1', 'o1', 700_00, '2026-09-18'),
        payment('p1b', 'o1', 300_00, '2026-10-02'),
        payment('p2', 'o2', 600_00, '2026-10-15'),
      ],
    })
    const learned = learnedCollectShare(box, '2026-11-15')
    expect(learned).toMatchObject({ source: 'learned', bps: 8000, share: 0.8, saleCount: 2, sumGross: 1500_00, sumInMonth: 1200_00 })
  })

  it('blends current and prior planned revenue and splits cash-in gap exactly into revenue vs timing', () => {
    // Setting: 70% collected in month.
    // Plan: Oct rev $10,000, Nov rev $20,000 -> Nov planned cash-in = 0.7*20000 + 0.3*10000 = $17,000
    // Actual: Oct rev $10,000, Nov rev $25,000 -> expected cash-in on actual rev = 0.7*25000 + 0.3*10000 = $20,500
    // Actual Nov cash-in = $19,000 -> diff = +$2,000 = revenue +$3,500 + timing -$1,500
    const box = open({
      house: [house({ cashPlan: { collectPct: 70 } })],
      plan: [
        { id: plPlanId('2026-10'), month: '2026-10', cents: 10000_00, by: 'ann', at: 1 },
        { id: plPlanId('2026-11'), month: '2026-11', cents: 20000_00, by: 'ann', at: 1 },
      ],
      order: [order('oct', 10000_00, '2026-10-05'), order('nov', 25000_00, '2026-11-05')],
      payment: [payment('pnov', 'nov', 19000_00, '2026-11-20')],
    })
    const res = cashPlanOf(box, piecesOf(box), periodOf('2026-11')!, '2026-12-10')
    expect(res.exact).toBe(true)
    const cfIn = res.lines.find((l) => l.id === 'cf:in')!
    expect(cfIn.plan).toBe(17000_00)
    expect(cfIn.actual).toBe(19000_00)
    expect(cfIn.diff).toBe(2000_00)
    expect(cfIn.why.find((p) => p.kind === 'revenue')?.delta).toBe(3500_00)
    expect(cfIn.why.find((p) => p.kind === 'timing')?.delta).toBe(-1500_00)
    expect(cfIn.why.reduce((s, p) => s + p.delta, 0)).toBe(2000_00)
  })

  it('chains monthly closing cash and warns before projected cash falls below the owner floor', () => {
    // Today: Nov 15 (30-day month). Opening balance on Jun 30 = $5,000 (cash $1,000 + bank $4,000). No moves since -> cash today = $5,000.
    // Nov planNet = +$6,000 (rev $10,000, spend $4,000) -> Nov projects $5,000 + $6,000 * 15/30 = $8,000
    // Dec planNet = -$7,000 (rev $0, spend $7,000) -> Dec projects $8,000 - $7,000 = $1,000 (< floor $2,000!)
    const box = open({
      house: [house({ cashPlan: { collectPct: 100, floor: 2000_00 } })],
      plan: [
        { id: plPlanId('2026-11'), month: '2026-11', cents: 10000_00, by: 'ann', at: 1 },
      ],
      budget: [
        budget('2026-11', 'rent', 4000_00),
        budget('2026-12', 'rent', 7000_00),
      ],
    })
    const res = cashPlanOf(box, piecesOf(box), periodOf('2026-11')!, '2026-11-15', 3)
    const nov = res.projection.find((m) => m.month === '2026-11')!
    const dec = res.projection.find((m) => m.month === '2026-12')!
    expect(nov).toMatchObject({ kind: 'running', close: 8000_00, belowFloor: false })
    expect(dec).toMatchObject({ kind: 'projected', open: 8000_00, close: 1000_00, belowFloor: true, floorGap: -1000_00 })
    expect(res.warning).toBe(true)
    expect(res.firstBelowFloor?.month).toBe('2026-12')
    expect(res.lowest?.month).toBe('2026-12')
  })

  it('enforces owner-only cash settings, strips cashPlan for non-books users, and supports gap reasons', () => {
    const box = open({}, 'bo')
    expect(setCashPlanSettings(box, { floor: 5000_00 })).toBe('owner')
    box.me = 'ann'
    expect(setCashPlanSettings(box, { collectPct: 120 })).toBe('pct')
    expect(setCashPlanSettings(box, { floor: -1 })).toBe('floor')
    expect(setCashPlanSettings(box, { collectPct: 75, floor: 5000_00 })).toEqual({ collectPct: 75, floor: 5000_00 })

    // Visibility: owner sees cashPlan, regular member does not
    const h = box.one('house', 'house')!
    expect(asSeen(box, 'ann', 'house', h).cashPlan).toEqual({ collectPct: 75, floor: 5000_00 })
    expect(asSeen(box, 'bo', 'house', h).cashPlan).toBeUndefined()

    // Reason attached to cf:in
    writePlanReason(box, '2026-11', 'cf:in', 'Two wholesale invoices slipped to Dec 2')
    const res = cashPlanOf(box, piecesOf(box), periodOf('2026-11')!, '2026-12-10')
    expect(res.lines.find((l) => l.id === 'cf:in')?.reason?.body).toBe('Two wholesale invoices slipped to Dec 2')
  })
})
