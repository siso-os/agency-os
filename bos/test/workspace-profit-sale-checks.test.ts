// Stepped sale checks (accountant [or bank/COD recon] -> optional chief -> owner), stale-tick fingerprint detection,
// last-step-first undo with mandatory reason, and deterministic fair random owner sample.
import { describe, expect, it } from 'vitest'
import type { Box } from '../workspace/src/base/box.ts'
import type { Change, Entry, Held, House, Kind, Order, Payment, Person, Role, SaleCheck } from '../workspace/src/base/model.ts'
import type { World } from '../workspace/src/base/line.ts'
import { wrongBook } from '../workspace/src/profit/gate.ts'
import { periodOf } from '../workspace/src/profit/period.ts'
import {
  saleCheckId,
  saleChecksOf,
  setSaleCheckSettings,
  sha256Hex,
  tickSaleCheck,
  undoSaleCheck,
} from '../workspace/src/profit/sale-checks.ts'
import { asSeen } from '../workspace/src/server/sight.ts'

const at = (day: string, hour = 12) => new Date(`${day}T${String(hour).padStart(2, '0')}:00`).getTime()
const house = (more: Partial<House> = {}): House => ({ id: 'house', currency: 'USD', lang: 'en', ...more } as House)
const order = (id: string, price: number, day: string, more: Partial<Order> = {}): Order => ({
  id, number: id.toUpperCase(), who: 'Alder',
  lines: [{ id: 'l1', words: 'Goods', count: 1, price, tax: '0' }],
  currency: 'USD', state: 'over', steps: [{ id: 's', to: 'over', by: 'ann', at: at(day) }], by: 'ann', at: at(day), ...more,
})
const payment = (id: string, orderId: string, amount: number, day: string, more: Partial<Payment> = {}): Payment => ({
  id, dir: 'in', way: 'cash', for: 'rest', amount, currency: 'USD', order: orderId, on: day, by: 'acc', at: at(day), ...more,
})

const BOOKKEEPER_ROLE: Role = {
  id: 'r-books', name: 'Bookkeeper', icon: 'BookOpen', order: 1, opens: ['profit', 'bank'],
  parts: { bills: { sees: 'all', add: true, change: true }, orders: { sees: 'all' } }, tables: {},
  by: 'ann', at: 1,
}

function open(more: Held, me = 'ann') {
  const kept: Held = {
    house: [house()],
    role: [BOOKKEEPER_ROLE],
    person: [
      { id: 'ann', name: 'Ann', access: 'owner' },
      { id: 'acc', name: 'Acc', access: 'member', roles: ['r-books'] },
      { id: 'chief', name: 'Chief', access: 'member', roles: ['r-books'] },
      { id: 'sales', name: 'Sales', access: 'member' },
    ] as Person[],
    ...more,
  }
  const stops: string[] = []
  const w: World = {
    all: (of: Kind) => (kept[of] ?? []) as never,
    one: (of: Kind, id: string | null | undefined) => (kept[of] as { id: string }[] | undefined)?.find((one) => one.id === id) as never,
  }
  const box = {
    kept, stops, ...w, me,
    put: (of: Kind, item: { id: string }) => {
      const change = { id: 'c', of, item: item.id, was: w.one(of, item.id) ?? null, now: item, by: box.me, at: 1 } as unknown as Change
      const stop = wrongBook(w, [change], '2026-11-20')
      if (stop) { stops.push(stop); return item }
      kept[of] = [...(w.all(of) as { id: string }[]).filter((e) => e.id !== item.id), item] as never
      return item
    },
    patch: (of: Kind, id: string, patch: Record<string, unknown>) => {
      const had = w.one(of, id) as unknown as Record<string, unknown>
      const next = { ...had, ...patch }
      kept[of] = [...(w.all(of) as { id: string }[]).filter((e) => e.id !== id), next] as never
      return next
    },
  } as unknown as Box & { kept: Held; stops: string[]; me: string }
  return box
}

describe('stepped sale checks & fair random owner sample', () => {
  it('computes exact FIPS 180-4 SHA-256 hashes synchronously', () => {
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
  })

  it('auto-satisfies accountant step for bank-reconciled sales and refuses manual re-tick', () => {
    const entry: Entry = {
      id: 'e1', account: 'bank1', statement: 'st1', n: 0, on: '2026-11-05', cents: 100_00, words: 'INV-101',
      by: 'acc', at: at('2026-11-05'),
      did: { by: 'acc', at: at('2026-11-05'), acts: [{ do: 'payment', id: 'p1', how: 'made' }] },
    }
    const box = open({
      order: [order('inv101', 100_00, '2026-11-05')],
      payment: [payment('p1', 'inv101', 100_00, '2026-11-05', { way: 'transfer' })],
      entry: [entry],
    }, 'acc')

    const summary = saleChecksOf(box, '2026-11', periodOf('2026-11')!, '2026-11-20')
    expect(summary.rows[0]!.chain.steps[0]).toMatchObject({ step: 'accountant', status: 'done', source: 'bank' })
    expect(tickSaleCheck(box, 'order', 'inv101', 'accountant')).toBe('reconciled')
  })

  it('skips chief step when unnamed, enforces chief step when named, and marks ticks stale after edits', () => {
    const box = open({
      order: [order('inv102', 40_00, '2026-11-05')],
      payment: [payment('p1', 'inv102', 40_00, '2026-11-05')],
    }, 'acc')

    // Step 1: accountant ticks cash sale
    expect(typeof tickSaleCheck(box, 'order', 'inv102', 'accountant')).not.toBe('string')
    // Chief is unnamed -> skipped, so owner ticks step 3 directly
    box.me = 'ann'
    expect(typeof tickSaleCheck(box, 'order', 'inv102', 'owner')).not.toBe('string')
    let row = saleChecksOf(box, '2026-11', periodOf('2026-11')!, '2026-11-20').rows[0]!
    expect(row.chain.steps[1].status).toBe('skipped')
    expect(row.chain.done).toBe(true)

    // Mutate payment amount ($40 -> $35): prior ticks turn stale and chain.done becomes false
    box.kept.payment = [payment('p1', 'inv102', 35_00, '2026-11-05')]
    row = saleChecksOf(box, '2026-11', periodOf('2026-11')!, '2026-11-20').rows[0]!
    expect(row.chain.steps[0].status).toBe('stale')
    expect(row.chain.steps[2].status).toBe('stale')
    expect(row.chain.done).toBe(false)
    expect(row.chain.stale).toBe(true)
  })

  it('enforces last-step-first undo with reason, role limits, and cancelled-sale skip', () => {
    const box = open({
      house: [house({ saleChecks: { chief: 'chief' } })],
      order: [
        order('o1', 100_00, '2026-11-05'),
        order('oc', 100_00, '2026-11-05', { state: 'cancelled' }),
      ],
    }, 'acc')

    // Cancelled sale cannot be ticked
    expect(tickSaleCheck(box, 'order', 'oc', 'accountant')).toBe('cancelled')

    // Accountant ticks step 1
    expect(typeof tickSaleCheck(box, 'order', 'o1', 'accountant')).not.toBe('string')
    // Owner cannot jump ahead of named chief
    box.me = 'ann'
    expect(tickSaleCheck(box, 'order', 'o1', 'owner')).toBe('order')
    // Accountant cannot tick chief step
    box.me = 'acc'
    expect(tickSaleCheck(box, 'order', 'o1', 'chief')).toBe('role')
    // Named chief ticks step 2, then owner ticks step 3
    box.me = 'chief'
    expect(typeof tickSaleCheck(box, 'order', 'o1', 'chief')).not.toBe('string')
    box.me = 'ann'
    expect(typeof tickSaleCheck(box, 'order', 'o1', 'owner')).not.toBe('string')

    // Trying to undo step 1 while step 3 is active is refused
    expect(undoSaleCheck(box, 'order', 'o1', 'accountant', 'mistake')).toBe('undo_order')
    // Undo without reason is refused
    expect(undoSaleCheck(box, 'order', 'o1', 'owner', '   ')).toBe('why')
    // Undo step 3 -> step 2 -> step 1 in order works
    expect(typeof undoSaleCheck(box, 'order', 'o1', 'owner', 're-checking')).not.toBe('string')
    expect(typeof undoSaleCheck(box, 'order', 'o1', 'chief', 're-checking')).not.toBe('string')
    expect(typeof undoSaleCheck(box, 'order', 'o1', 'accountant', 're-checking')).not.toBe('string')

    // Gate rejects tampering with past events
    const rec = box.one('saleCheck', saleCheckId('order', 'o1'))!
    box.put('saleCheck', { ...rec, events: rec.events.slice(1) } satisfies SaleCheck)
    expect(box.stops.at(-1)).toBe('turn')
  })

  it('draws a deterministic fair random owner sample of N sales and promotes the next when one is checked', () => {
    const orders: Order[] = []
    const checks: SaleCheck[] = []
    for (let i = 1; i <= 40; i += 1) {
      const id = `inv-${String(i).padStart(3, '0')}`
      orders.push(order(id, 50_00, '2026-11-10'))
    }
    const box = open({ house: [house({ saleChecks: { sampleSize: 25 } })], order: orders }, 'acc')
    // Tick step 1 for all 40 sales
    for (const o of orders) tickSaleCheck(box, 'order', o.id, 'accountant')

    const firstRun = saleChecksOf(box, '2026-11', periodOf('2026-11')!, '2026-11-20')
    const secondRun = saleChecksOf(box, '2026-11', periodOf('2026-11')!, '2026-11-20')
    expect(firstRun.sample.sampleIds).toHaveLength(25)
    expect(firstRun.sample.sampleIds).toEqual(secondRun.sample.sampleIds)
    expect(firstRun.sample.eligibleCount).toBe(40)
    expect(firstRun.sample.doneCount).toBe(0)

    // Owner checks the first sampled sale -> doneCount rises to 1 and a 26th deterministic sale enters the sample
    const picked = firstRun.sample.sampleIds[0]!
    const saleId = picked.slice('order/'.length)
    box.me = 'ann'
    expect(typeof tickSaleCheck(box, 'order', saleId, 'owner', true)).not.toBe('string')

    const after = saleChecksOf(box, '2026-11', periodOf('2026-11')!, '2026-11-20')
    expect(after.sample.doneCount).toBe(1)
    expect(after.sample.sampleIds).toHaveLength(25)
    expect(after.sample.sampleIds).not.toContain(picked)
    // Remaining 24 stay in the exact same order, with 1 new sale promoted at the end
    expect(after.sample.sampleIds.slice(0, 24)).toEqual(firstRun.sample.sampleIds.slice(1))

    // Settings visibility: non-books user never sees house.saleChecks
    expect(setSaleCheckSettings(box, { sampleSize: 15 })).toEqual({ sampleSize: 15 })
    expect(asSeen(box, 'ann', 'house', box.one('house', 'house')!).saleChecks).toEqual({ sampleSize: 15 })
    expect(asSeen(box, 'sales', 'house', box.one('house', 'house')!).saleChecks).toBeUndefined()
    expect(checks).toHaveLength(0)
  })
})
