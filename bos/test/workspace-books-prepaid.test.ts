// Costs paid ahead spread over their months: exact cumulative-rounded monthly spread, GL-vs-book reconciliation,
// dual-control early write-off (company expense or staff reimbursement receivable), and profit/cash bridge parity.
import { describe, expect, it } from 'vitest'
import type { Box } from '../workspace/src/base/box.ts'
import type { Bill, Change, Closing, Held, House, Kind, Person, Prepaid } from '../workspace/src/base/model.ts'
import type { World } from '../workspace/src/base/line.ts'
import { accountsOf } from '../workspace/src/books/accounts.ts'
import { balancesAt, entriesOf } from '../workspace/src/books/journal.ts'
import {
  allocationsOf,
  answerPrepaidWriteOff,
  prepaidGlCheck,
  proposePrepaidWriteOff,
  remainingOf,
  setPrepaid,
} from '../workspace/src/books/prepaid.ts'
import { wrongBook } from '../workspace/src/profit/gate.ts'
import { bridgeOf, piecesOf, totalsOf } from '../workspace/src/profit/statement.ts'

const at = (day: string, hour = 12) => new Date(`${day}T${String(hour).padStart(2, '0')}:00`).getTime()
const house = (more: Partial<House> = {}): House => ({
  id: 'house', currency: 'USD', lang: 'en',
  book: { on: '2025-12-31', cash: 0, bank: 5000_00 },
  ledger: { on: true },
  ...more,
} as House)
const paidBill = (id: string, heap: string, cents: number, day: string): Bill => ({
  id, way: 'out', number: id, who: 'Insurer Co', heap,
  lines: [{ id: 'l1', words: heap, count: 1, price: cents }], tax: '0', currency: 'USD',
  sent: day, due: day, paid: day, state: 'paid', by: 'ann', at: at(day),
})

function open(more: Held, me = 'ann') {
  const kept: Held = {
    house: [house()],
    person: [
      { id: 'ann', name: 'Ann', access: 'owner' },
      { id: 'bo', name: 'Bo', access: 'member' },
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
      const stop = wrongBook(w, [change], '2026-12-31')
      if (stop) { stops.push(stop); return item }
      kept[of] = [...(w.all(of) as { id: string }[]).filter((e) => e.id !== item.id), item] as never
      return item
    },
    drop: (of: Kind, id: string) => {
      kept[of] = (w.all(of) as { id: string }[]).filter((e) => e.id !== id) as never
    },
  } as unknown as Box & { kept: Held; stops: string[]; me: string }
  return box
}

describe('costs paid ahead spread over their months', () => {
  it('spreads $1,200 insurance over 12 months ($100/mo exact), keeps GL and profit bridge exact to the cent', () => {
    const box = open({ bill: [paidBill('b1', 'Insurance', 1200_00, '2026-01-01')] })
    const item = setPrepaid(box, { name: 'Annual insurance', day: '2026-01-01', cents: 1200_00, months: 12, cost: 'insurance', bill: 'b1' }) as Prepaid
    expect(typeof item).not.toBe('string')

    // After 12 months: each month gets exactly $100, total $1,200, remaining $0
    const all12 = allocationsOf(item, '2026-12-31', box.one('house', 'house')!.book)
    expect(all12).toHaveLength(12)
    expect(all12.every((c) => c.cents === 100_00)).toBe(true)
    expect(all12.reduce((s, c) => s + c.cents, 0)).toBe(1200_00)
    expect(remainingOf(item, '2026-12-31', box.one('house', 'house')!.book)).toBe(0)

    // Mid-year (Mar 31): $300 spread, $900 remaining; GL prepaid balance === $900; profit === -$300; bridge.off === 0
    const entriesMar = entriesOf(box, '2026-03-31')
    expect(prepaidGlCheck(box, entriesMar, '2026-03-31')).toEqual({ bookRemaining: 900_00, glBalance: 900_00, diff: 0 })
    const piecesMar = piecesOf(box, undefined, undefined, undefined, '2026-03-31')
    expect(totalsOf(piecesMar.pieces).profit).toBe(-300_00)
    expect(bridgeOf(box, piecesMar, '2026-03-31')!.off).toBe(0)
  })

  it('handles uneven minor-unit totals with cumulative rounding so parts add up to the exact unit', () => {
    const box = open({})
    const item = setPrepaid(box, { name: 'Software license', day: '2026-01-01', cents: 100_00, months: 3, cost: 'software' }) as Prepaid
    const charges = allocationsOf(item, '2026-03-31', box.one('house', 'house')!.book)
    expect(charges.map((c) => c.cents)).toEqual([33_33, 33_34, 33_33])
    expect(charges.reduce((s, c) => s + c.cents, 0)).toBe(100_00)
    expect(remainingOf(item, '2026-03-31', box.one('house', 'house')!.book)).toBe(0)
  })

  it.each([false, true])('checks sole owner write-offs at the desk and on the server (second person required %s)', (separate) => {
    const box = open({ bill: [paidBill('b-tool', 'Office', 500_00, '2026-01-01')] })
    const item = setPrepaid(box, { name: 'Scanner', day: '2026-01-01', cents: 500_00, months: 5, cost: 'office', bill: 'b-tool' }) as Prepaid
    const proposal = proposePrepaidWriteOff(box, item.id, { day: '2026-03-10', borneBy: 'company', reason: 'Broken' }, '2026-03-10') as Prepaid
    const approved = answerPrepaidWriteOff(box, item.id, true, '', '2026-03-10') as Prepaid
    expect(approved.writtenOff).toMatchObject({ proposedBy: 'ann', approvedBy: 'ann', remaining: 300_00 })
    expect(box.stops).toEqual([])
    box.kept.prepaid = [proposal]
    if (separate) box.kept.house = [house({ ledger: { on: true, separateWriteOffApproval: true } })]
    const result = answerPrepaidWriteOff(box, item.id, true, '', '2026-03-10')
    if (separate) {
      expect(result).toBe('own')
      box.put('prepaid', approved)
      expect(box.stops).toEqual(['own'])
      expect(box.one('prepaid', item.id)?.writtenOff).toBeUndefined()
    } else {
      expect(result).toMatchObject({ writtenOff: { approvedBy: 'ann' } })
      expect(box.stops).toEqual([])
    }
  })

  it('writes off remaining value early to staff receivable (or company expense) with dual-control approval and exact GL/bridge', () => {
    // Tool $500 for 5 months starting Jan 1 ($100/mo). After Feb 28: $200 allocated, $300 left.
    // Broken on Mar 10 -> accountant Bo proposes write-off borne by reimbursement -> cannot self-approve -> owner Ann approves!
    const box = open({ bill: [paidBill('b-tool', 'Office', 500_00, '2026-01-01')] }, 'bo')
    const item = setPrepaid(box, { name: 'Barcode scanner', day: '2026-01-01', cents: 500_00, months: 5, cost: 'office', bill: 'b-tool' }) as Prepaid

    // Rejects future date or empty reason
    expect(proposePrepaidWriteOff(box, item.id, { day: '2026-03-15', borneBy: 'reimbursement', reason: 'Dropped' }, '2026-03-10')).toBe('day')
    expect(proposePrepaidWriteOff(box, item.id, { day: '2026-03-10', borneBy: 'reimbursement', reason: '  ' }, '2026-03-10')).toBe('why')

    // Propose on Mar 10 -> remaining is $300
    const proposed = proposePrepaidWriteOff(box, item.id, { day: '2026-03-10', borneBy: 'reimbursement', reason: 'Dropped on floor' }, '2026-03-10') as Prepaid
    expect(proposed.asks).toMatchObject({ remaining: 300_00, borneBy: 'reimbursement', by: 'bo' })

    // Proposer cannot self-approve
    expect(answerPrepaidWriteOff(box, item.id, true, '', '2026-03-10')).toBe('own')

    // Owner approves -> Dr receivable $300 / Cr prepaid $300; leaves future monthly runs; bridge.off === 0!
    box.me = 'ann'
    const approved = answerPrepaidWriteOff(box, item.id, true, '', '2026-03-10') as Prepaid
    expect(approved.writtenOff).toMatchObject({ day: '2026-03-10', borneBy: 'reimbursement', remaining: 300_00, proposedBy: 'bo', approvedBy: 'ann' })

    const entries = entriesOf(box, '2026-06-30')
    const bal = balancesAt(entries, '2026-06-30')
    expect(bal.get('prepaid') ?? 0).toBe(0)
    expect(bal.get('receivable')).toBe(300_00)
    expect(bal.get('c:office')).toBe(200_00)
    expect(prepaidGlCheck(box, entries, '2026-06-30')).toEqual({ bookRemaining: 0, glBalance: 0, diff: 0 })

    const pieces = piecesOf(box, undefined, undefined, undefined, '2026-06-30')
    expect(totalsOf(pieces.pieces).profit).toBe(-200_00)
    expect(bridgeOf(box, pieces, '2026-06-30')!.off).toBe(0)
  })

  it('uses generic accounts by default and Vietnam 242/1388 when vn chart is active, and respects closed months', () => {
    const gen = accountsOf(open({}))
    expect([gen.of('prepaid').no, gen.of('receivable').no]).toEqual(['1450', '1250'])
    const vn = accountsOf(open({ house: [house({ ledger: { on: true, list: 'vn' } })] }))
    expect([vn.of('prepaid').no, vn.of('receivable').no]).toEqual(['242', '1388'])

    const closedJan: Closing = { id: '2026-01', state: 'closed', print: '', sums: {}, by: 'ann', at: 1, steps: [] }
    const box = open({ closing: [closedJan] })
    expect(setPrepaid(box, { name: 'Rent', day: '2026-01-15', cents: 600_00, months: 6, cost: 'rent' })).toBe('closed')
  })
})
