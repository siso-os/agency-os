// Exact integer/BigInt markup pricing in goods/suggest.ts (no float64 drift on ceil or thousand-rounding).
import { describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Row, Table } from '../workspace/src/base/model.ts'
import { thingsOf } from '../workspace/src/goods/list.ts'
import { guessesFor } from '../workspace/src/goods/suggest.ts'

function setup(currency: string, rows: Row['values'][]) {
  const table: Table = {
    id: 't',
    name: 'Things',
    one: 'Thing',
    icon: 'Table2',
    order: 1,
    by: 'me',
    at: 1,
    views: [],
    fields: [
      { id: 'name', name: 'Name', type: 'text' },
      { id: 'price', name: 'Price', type: 'money', currency },
      { id: 'cost', name: 'Cost', type: 'money', currency },
      { id: 'kind', name: 'Kind', type: 'choice', options: [{ id: 'k1', label: 'Pans', tone: 'info' }] },
    ],
    sell: { price: 'price', group: 'kind' },
    stock: { field: 'n', cost: 'cost', moves: [] },
  }
  const held = bare({})
  const box = new Box(memorySource(), {
    ...held,
    house: [{ ...held.house![0]!, currency }],
    table: [table],
    row: rows.map((values, n) => ({ id: `r${n + 1}`, table: 't', order: n, values, by: 'me', at: 1, made: 1 })),
  })
  const all = thingsOf(box)
  return { all, last: all.at(-1)! }
}

describe('goods/suggest exact rational price suggestions', () => {
  it('avoids float64 ceil overshoot on exact fractional-currency markups (GBP)', () => {
    // 100 * (110 / 100) is 110.00000000000001 in float64, so Math.ceil wrongly jumps to 111 -> 110.9.
    const { all, last } = setup('GBP', [
      { name: 'Pan A', kind: 'k1', cost: 100, price: 110 },
      { name: 'Pan B', kind: 'k1', cost: 100, price: 110 },
      { name: 'Pan C', kind: 'k1', cost: 100, price: 110 },
      { name: 'Pan D', kind: 'k1', cost: 100 },
    ])
    const guess = guessesFor(all, last).find((g) => g.need === 'price')
    expect(guess).toMatchObject({ field: 'price', why: 'usual', from: '10', says: '109.9' })
    expect(guess?.value).toBe(109.9)
  })

  it('avoids float64 half-up drift when rounding zero-minor currencies to thousands (VND)', () => {
    // Exact 14_500 * (31_000 / 29_000) === 15_500 -> half-up to 16_000; float64 gives 15499.999999999998 -> 15_000.
    const { all, last } = setup('VND', [
      { name: 'Noi A', kind: 'k1', cost: 29_000, price: 31_000 },
      { name: 'Noi B', kind: 'k1', cost: 29_000, price: 31_000 },
      { name: 'Noi C', kind: 'k1', cost: 29_000, price: 31_000 },
      { name: 'Noi D', kind: 'k1', cost: 14_500 },
    ])
    const guess = guessesFor(all, last).find((g) => g.need === 'price')
    expect(guess).toMatchObject({ field: 'price', why: 'usual', from: '7', says: '16000', value: 16_000 })
  })

  it('handles 0-digit (JPY), 3-digit (BHD), and small fractional costs cleanly', () => {
    const jpy = setup('JPY', [
      { name: 'A', kind: 'k1', cost: 1000, price: 1500 },
      { name: 'B', kind: 'k1', cost: 2000, price: 3000 },
      { name: 'C', kind: 'k1', cost: 4000, price: 6000 },
      { name: 'D', kind: 'k1', cost: 1000 },
    ])
    expect(guessesFor(jpy.all, jpy.last).find((g) => g.need === 'price')).toMatchObject({
      says: '2000',
      value: 2000,
      from: '50',
    })

    const bhd = setup('BHD', [
      { name: 'A', kind: 'k1', cost: 10, price: 20 },
      { name: 'B', kind: 'k1', cost: 15, price: 30 },
      { name: 'C', kind: 'k1', cost: 20, price: 40 },
      { name: 'D', kind: 'k1', cost: 10 },
    ])
    expect(guessesFor(bhd.all, bhd.last).find((g) => g.need === 'price')).toMatchObject({
      says: '19.9',
      value: 19.9,
      from: '100',
    })

    const tiny = setup('GBP', [
      { name: 'A', kind: 'k1', cost: 10, price: 10 },
      { name: 'B', kind: 'k1', cost: 20, price: 20 },
      { name: 'C', kind: 'k1', cost: 30, price: 30 },
      { name: 'D', kind: 'k1', cost: 1 },
    ])
    expect(guessesFor(tiny.all, tiny.last).find((g) => g.need === 'price')).toMatchObject({
      says: '0.9',
      value: 0.9,
      from: '0',
    })
  })
})
