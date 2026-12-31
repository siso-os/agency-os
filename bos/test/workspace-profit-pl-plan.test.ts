// P&L plan against actual: revenue (company or channels) + COGS % + expense budgets, to-date proration,
// exact additive variance parts, proposal/approval gate, unknown-cost isolation, and append-only gap reasons.
import { describe, expect, it } from 'vitest'
import type { Box } from '../workspace/src/base/box.ts'
import type { Batch, Bill, Budget, Change, Closing, Held, House, Kind, Order, Person, Row, SalesPlan, Table, Trip } from '../workspace/src/base/model.ts'
import type { World } from '../workspace/src/base/line.ts'
import { wrongBook } from '../workspace/src/profit/gate.ts'
import { periodOf } from '../workspace/src/profit/period.ts'
import { answerPlPlan, draftPlFromPriorYear, plPlanId, plPlanOf, setPlPlan, writePlanReason } from '../workspace/src/profit/pl-plan.ts'
import { piecesOf } from '../workspace/src/profit/statement.ts'

const at = (day: string, hour = 12) => new Date(`${day}T${String(hour).padStart(2, '0')}:00`).getTime()
const by = { by: 'ann', at: 1 }
const house = { id: 'house', currency: 'USD', lang: 'en' } as House
const TABLE = {
  ...by, id: 'goods', name: 'Goods', one: 'thing', icon: 'Box', order: 1, views: [],
  stock: { field: 'left', cost: 'cost', moves: [] },
  fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'left', name: 'Left', type: 'number' }, { id: 'cost', name: 'Cost', type: 'money' }],
} as unknown as Table
const row = (id: string, lots = true) => ({
  ...by, id, table: 'goods', order: 1, made: 1, values: { name: id },
  ...(lots ? { lots: { by: 'first', at: 0, on: '2025-01-01' } } : {}),
}) as unknown as Row
const batch = (id: string, of: string, cents: number | undefined, came = '2025-01-01'): Batch => ({
  ...by, id, row: of, code: '', came, ...(cents === undefined ? {} : { cents }),
})
const trip = (id: string, of: string, from: string, what: Trip['do'], n: number, day: string, more: Partial<Trip> = {}): Trip => ({
  id, row: of, batch: from, do: what, n, on: day, at: at(day), by: 'ann', ...more,
})
const order = (id: string, lines: [stock: string | undefined, count: number, price: number][], day: string, more: Partial<Order> = {}): Order => ({
  id, number: id.toUpperCase(), who: 'Alder',
  lines: lines.map(([stock, count, price], n) => ({ id: `l${n + 1}`, words: stock ?? 'Work', count, price, tax: '0', ...(stock ? { stock } : {}) })),
  currency: 'USD', state: 'over', steps: [{ id: 's', to: 'over', by: 'ann', at: at(day) }], by: 'ann', at: at(day), ...more,
})
const paid = (id: string, heap: string, cents: number, day: string): Bill => ({
  id, way: 'out', number: id, who: 'Landlord', heap,
  lines: [{ id: 'l', words: heap, count: 1, price: cents }], tax: '0', currency: 'USD',
  sent: day, due: day, paid: day, state: 'paid', by: 'ann', at: at(day),
})
const budget = (month: string, cost: string, cents: number): Budget => ({
  id: `${month} ${cost}`, month, cost, cents, steps: [], by: 'ann', at: 1,
})

function open(more: Held, me = 'ann') {
  const kept: Held = {
    house: [house],
    table: [TABLE],
    person: [{ id: 'ann', name: 'Ann', access: 'owner' }, { id: 'bo', name: 'Bo', access: 'member' }] as Person[],
    ...more,
  }
  const stops: string[] = []
  let step: Change[] | undefined
  const w: World = {
    all: (of: Kind) => (kept[of] ?? []) as never,
    one: (of: Kind, id: string | null | undefined) => (kept[of] as { id: string }[] | undefined)?.find((one) => one.id === id) as never,
  }
  const send = (all: Change[]) => {
    const stop = wrongBook(w, all, '2026-12-10')
    if (stop) { stops.push(stop); return }
    for (const one of all) {
      kept[one.of] = [...(w.all(one.of) as { id: string }[]).filter((e) => e.id !== one.item), ...(one.now ? [one.now] : [])] as never
    }
  }
  const edit = (of: Kind, id: string, now: unknown) => {
    const one = { id: 'c', of, item: id, was: w.one(of, id) ?? null, now, by: box.me, at: 1 } as unknown as Change
    if (step) step.push(one); else send([one])
  }
  const together = <T,>(run: () => T): T => { step = []; const res = run(), all = step; step = undefined; send(all); return res }
  const box = {
    kept, stops, ...w, me, together, quietly: together,
    put: (of: Kind, item: { id: string }) => { edit(of, item.id, item); return item },
    drop: (of: Kind, id: string) => edit(of, id, null),
  } as unknown as Box & { kept: Held; stops: string[]; me: string }
  return box
}

describe('P&L plan vs actual', () => {
  it('splits COGS variance exactly into revenue effect and rate effect', () => {
    // Planned net rev $10,000, cogs 60% -> planned COGS $6,000
    // Actual net rev $12,000, actual COGS $7,800 (65%) -> diff +$1,800 = +$1,200 rev effect + $600 rate effect
    const box = open({
      row: [row('pan')],
      batch: [batch('bp', 'pan', 65_00)],
      trip: [trip('i', 'pan', 'bp', 'in', 200, '2026-01-01'), trip('o', 'pan', 'bp', 'out', 120, '2026-11-10', { order: 'o1' })],
      order: [order('o1', [['pan', 120, 100_00]], '2026-11-10')],
      plan: [{ id: plPlanId('2026-11'), month: '2026-11', cents: 10000_00, cogsBps: 6000, by: 'ann', at: 1 }],
      budget: [budget('2026-11', 'rent', 1000_00)],
      bill: [paid('b1', 'Rent', 1100_00, '2026-11-05')],
    })
    const res = plPlanOf(box, piecesOf(box), periodOf('2026-11')!, '2026-12-10')
    expect(res.exact).toBe(true)
    const cost = res.lines.find((l) => l.id === 'cost')!
    expect(cost.plan).toBe(6000_00)
    expect(cost.actual).toBe(7800_00)
    expect(cost.diff).toBe(1800_00)
    expect(cost.good).toBe(false)
    expect(cost.why.find((p) => p.kind === 'cogs_rev')?.delta).toBe(1200_00)
    expect(cost.why.find((p) => p.kind === 'cogs_rate')).toMatchObject({ delta: 600_00, bps: { plan: 6000, actual: 6500 } })

    const profit = res.lines.find((l) => l.id === 'profit')!
    // Plan profit = 10000 - 6000 - 1000 = 3000; Actual profit = 12000 - 7800 - 1100 = 3100 -> diff +100
    expect(profit.plan).toBe(3000_00)
    expect(profit.actual).toBe(3100_00)
    expect(profit.diff).toBe(100_00)
    expect(profit.good).toBe(true)
    expect(profit.why.reduce((s, p) => s + p.delta, 0)).toBe(100_00)
  })

  it('prorates the running month to-date and excludes future months from comparison', () => {
    // Q4 = Oct (past), Nov (past), Dec (31 days, today = Dec 10), plus Q1 2027 (future)
    const box = open({
      plan: [
        { id: plPlanId('2026-12'), month: '2026-12', cents: 31000_00, cogsBps: 5000, by: 'ann', at: 1 },
        { id: plPlanId('2027-01'), month: '2027-01', cents: 20000_00, cogsBps: 5000, by: 'ann', at: 1 },
      ],
    })
    const dec = plPlanOf(box, piecesOf(box), periodOf('2026-12')!, '2026-12-10')
    expect(dec.lines.find((l) => l.id === 'sold')).toMatchObject({ plan: 31000_00, planToDate: 10000_00 })
    expect(dec.lines.find((l) => l.id === 'cost')).toMatchObject({ plan: 15500_00, planToDate: 5000_00 })

    const jan = plPlanOf(box, piecesOf(box), periodOf('2027-01')!, '2026-12-10')
    expect(jan.lines.find((l) => l.id === 'sold')).toMatchObject({ plan: 20000_00, planToDate: null, diff: null })
  })

  it('uses channel plans when no company plan exists and splits revenue gap by channel', () => {
    const box = open({
      order: [
        order('w1', [[undefined, 1, 7000_00]], '2026-11-05', { from: 'web' }),
        order('s1', [[undefined, 1, 3500_00]], '2026-11-06', { drawer: 'd1' }),
        order('m1', [[undefined, 1, 500_00]], '2026-11-07', { from: 'market' }),
      ],
      plan: [
        { id: plPlanId('2026-11', 'web'), month: '2026-11', channel: 'web', cents: 6000_00, by: 'ann', at: 1 },
        { id: plPlanId('2026-11', 'shop'), month: '2026-11', channel: 'shop', cents: 4000_00, by: 'ann', at: 1 },
      ],
    })
    const res = plPlanOf(box, piecesOf(box), periodOf('2026-11')!, '2026-12-10')
    expect(res.exact).toBe(true)
    const sold = res.lines.find((l) => l.id === 'sold')!
    expect(sold.plan).toBe(10000_00)
    expect(sold.actual).toBe(11000_00)
    expect(sold.diff).toBe(1000_00)
    expect(sold.why.map((p) => [p.ref, p.delta])).toEqual([['web', 1000_00], ['market', 500_00], ['shop', -500_00]])
  })

  it('stores append-only gap reasons, permits writing reasons on closed months, and blocks mutating past reasons', () => {
    const closedNov: Closing = { id: '2026-11', state: 'closed', print: '', sums: {}, by: 'ann', at: 1, steps: [] }
    const box = open({
      closing: [closedNov],
      plan: [{ id: plPlanId('2026-11'), month: '2026-11', cents: 10000_00, cogsBps: 5000, by: 'ann', at: 1 }],
    })
    // Changing cents on closed month is blocked
    setPlPlan(box, '2026-11', { cents: 12000_00 })
    expect(box.stops).toEqual(['closed'])

    // Writing a gap reason on closed month succeeds and is append-only
    writePlanReason(box, '2026-11', 'sold', 'Storm closed main street for 3 days')
    writePlanReason(box, '2026-11', 'sold', 'Storm + carrier delay in week 2')
    expect(box.stops).toEqual(['closed'])

    const res = plPlanOf(box, piecesOf(box), periodOf('2026-11')!, '2026-12-10')
    const sold = res.lines.find((l) => l.id === 'sold')!
    expect(sold.reason?.body).toBe('Storm + carrier delay in week 2')
    expect(sold.reasonHistory).toHaveLength(2)

    // Trying to erase past reason history is rejected by gate
    const rec = box.one('plan', plPlanId('2026-11'))!
    box.put('plan', { ...rec, reasons: { sold: [rec.reasons!.sold![1]!] } } satisfies SalesPlan)
    expect(box.stops.at(-1)).toBe('turn')
  })

  it('enforces proposer/approver separation and drafts from prior year as pending proposals', () => {
    const box = open({
      order: [order('old', [[undefined, 1, 5000_00]], '2025-11-10')],
    }, 'bo')
    // Non-owner sets a proposal, cannot approve own proposal
    const asked = setPlPlan(box, '2026-11', { cents: 8000_00, cogsBps: 5500, why: 'Target' })
    expect(typeof asked).not.toBe('string')
    expect((asked as SalesPlan).asks).toMatchObject({ cents: 8000_00, cogsBps: 5500, by: 'bo' })
    expect(answerPlPlan(box, plPlanId('2026-11'), true)).toBe('own')

    // Owner rejects without reason -> error; approves -> takes effect
    box.me = 'ann'
    expect(answerPlPlan(box, plPlanId('2026-11'), false, '')).toBe('why')
    const approved = answerPlPlan(box, plPlanId('2026-11'), true)
    expect(typeof approved).not.toBe('string')
    expect((approved as SalesPlan)).toMatchObject({ cents: 8000_00, cogsBps: 5500 })

    // Draft from prior year skips already-planned Nov 2026
    expect(draftPlFromPriorYear(box, piecesOf(box), periodOf('2026-11')!)).toBe(0)
  })

  it('excludes unknown-cost sales from gross profit and names them separately', () => {
    const box = open({
      row: [row('vase', false)],
      order: [order('o1', [['vase', 1, 500_00]], '2026-11-10')],
      plan: [{ id: plPlanId('2026-11'), month: '2026-11', cents: 500_00, cogsBps: 5000, by: 'ann', at: 1 }],
    })
    const res = plPlanOf(box, piecesOf(box), periodOf('2026-11')!, '2026-12-10')
    expect(res.exact).toBe(true)
    expect(res.unknown.count).toBe(1)
    expect(res.unknown.cents).toBe(500_00)
    expect(res.lines.find((l) => l.id === 'gross')?.actual).toBe(0)
  })
})
