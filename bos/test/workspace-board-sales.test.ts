// origin: siso build. Sales as a board: existing quotes/enquiries in owner columns, worth + certainty, amber rotting, and monthly forecast.
import { describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import type { House, Order, Person, PipeCol, Start } from '../workspace/src/base/model.ts'
import { boardCols, cardWorth, colOf, isStale, monthForecast, moveCard, sureOf, weightedWorth } from '../workspace/src/order-rules/board.ts'

const HOUSE: House = { id: 'house', name: 'Oak Studio', look: 'slate', mode: 'light', currency: 'USD', zone: 'UTC', lang: 'en', ground: 'plain', places: ['orders'], me: 'ann' }
const ANN: Person = { id: 'ann', name: 'Ann', role: 'Owner', team: 'Ops', email: 'ann@oak.test', access: 'owner' }
const openBox = async (start: Start) => Box.open({ read: async () => start, write: async () => {} }, () => start)

const quoteOrder = (id: string, who: string, price: number, extra: Partial<Order['quote']> = {}, state: Order['state'] = 'draft'): Order => ({
  id, number: `Q-${id}`, who, lines: [{ id: 'l1', words: 'Brand package', count: 1, price, tax: '0' }],
  currency: 'USD', state, steps: [], by: 'ann', at: Date.parse('2026-12-01T10:00:00Z'),
  quote: { step: 'new', at: Date.parse('2026-12-01T10:00:00Z'), ...extra },
})

describe('sales as a board (sell-08)', () => {
  it('uses owner columns, maps existing quotes without a second list, and turns stale cards amber', () => {
    const customCols: PipeCol[] = [
      { id: 'new', name: 'Lead', sure: 15, stale: 3, step: 'new' },
      { id: 'demo', name: 'Demo booked', sure: 50, stale: 4 },
      { id: 'sent', name: 'Proposal', sure: 80, stale: 7, step: 'sent' },
      { id: 'yes', name: 'Won', sure: 100, step: 'yes' },
      { id: 'no', name: 'Lost', sure: 0, step: 'no' },
    ]
    const cols = boardCols({ boardCols: customCols, lang: 'en' })
    expect(cols.map((c) => c.id)).toEqual(['new', 'demo', 'sent', 'yes', 'no'])

    const now = Date.parse('2026-12-10T10:00:00Z') // 9 days after Dec 1
    const q1 = quoteOrder('1', 'Maple Co', 100000, { step: 'new', col: 'demo', at: Date.parse('2026-12-05T10:00:00Z') }) // 5 days in demo (>=4 -> amber!)
    const q2 = quoteOrder('2', 'Pine Co', 200000, { step: 'sent', at: Date.parse('2026-12-08T10:00:00Z') }) // 2 days in sent (<7 -> not amber)

    expect(colOf(q1, cols).id).toBe('demo')
    expect(sureOf(q1, colOf(q1, cols))).toBe(50)
    expect(cardWorth(q1)).toBe(100000)
    expect(weightedWorth(q1, colOf(q1, cols))).toBe(50000)
    expect(isStale(q1, colOf(q1, cols), now)).toBe(true)
    expect(isStale(q2, colOf(q2, cols), now)).toBe(false)
  })

  it('computes what the month may bring from weighted open quotes plus won deals', () => {
    const cols = boardCols({ lang: 'en' })
    const now = Date.parse('2026-12-15T10:00:00Z')
    const qOpen = quoteOrder('1', 'Open Co', 100000, { step: 'sent', closeMonth: '2026-12', at: Date.parse('2026-12-01T10:00:00Z') }) // 70% = 70000, stale (14d >= 7)
    const qNextMonth = quoteOrder('2', 'Jan Co', 500000, { step: 'sent', closeMonth: '2027-01', at: Date.parse('2026-12-14T10:00:00Z') }) // not Dec
    const qWon = quoteOrder('3', 'Won Co', 40000, { step: 'yes', at: Date.parse('2026-12-10T10:00:00Z') }, 'confirmed') // 100% = 40000
    const qLost = quoteOrder('4', 'Lost Co', 90000, { step: 'no', why: 'Too high', at: Date.parse('2026-12-10T10:00:00Z') }, 'cancelled') // 0

    const fc = monthForecast([qOpen, qNextMonth, qWon, qLost], cols, 'USD', '2026-12', now)
    expect(fc.won).toBe(40000)
    expect(fc.openWeighted).toBe(70000)
    expect(fc.openRaw).toBe(100000)
    expect(fc.mayBring).toBe(110000)
    expect(fc.amber).toBe(1)
  })

  it('counts what should have closed by now and is still open in this month, not in one that is gone', () => {
    const cols = boardCols({ lang: 'en' }), now = Date.parse('2026-12-15T10:00:00Z'), late = quoteOrder('1', 'Late Co', 100000, { step: 'sent', until: '2026-11-20', at: Date.parse('2026-11-01T10:00:00Z') })
    expect(monthForecast([late], cols, 'USD', '2026-12', now).openWeighted).toBe(70000)
    expect(monthForecast([late], cols, 'USD', '2026-11', now).openWeighted).toBe(0)
    expect(monthForecast([late], cols, 'USD', '2027-01', now).openWeighted).toBe(0)
  })

  it('moves cards across custom columns and promotes to confirmed order on Won without creating a second list', async () => {
    const customCols: PipeCol[] = [
      { id: 'new', name: 'Lead', sure: 20, stale: 3, step: 'new' },
      { id: 'demo', name: 'Demo', sure: 55, stale: 5 },
      { id: 'yes', name: 'Won', sure: 100, step: 'yes' },
      { id: 'no', name: 'Lost', sure: 0, step: 'no' },
    ]
    const q = quoteOrder('1', 'Cedar Co', 80000, { step: 'new' })
    const box = await openBox({ house: [{ ...HOUSE, boardCols: customCols }], person: [ANN], order: [q] })

    expect(moveCard(box, '1', 'demo', customCols)).toBeUndefined()
    expect(box.one('order', '1')?.quote?.col).toBe('demo')
    expect(box.all('order')).toHaveLength(1) // same order, never a second list!

    expect(moveCard(box, '1', 'yes', customCols)).toBeUndefined()
    expect(box.one('order', '1')?.state).toBe('confirmed')
    expect(box.all('order')).toHaveLength(1)
  })
})
