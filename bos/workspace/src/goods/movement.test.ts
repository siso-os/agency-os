import { expect, it } from 'vitest'
import { incoming } from './movement.ts'

it('counts the promised stock once and only assigns dates supplied by the vendor', () => {
  const lines = [{ stock: 'lamp', count: 3 }, { stock: 'chair', count: 7 }]
  const placed = { by: 'staff', at: 1, for: '2027-01-06' }
  expect(incoming('lamp', 10, [
    { state: 'draft', lines, placed }, { state: 'draft', lines, placed },
    { state: 'draft', lines }, { state: 'in', lines, placed },
  ])).toEqual([['', 4], ['2027-01-06', 6]])
  expect(incoming('lamp', 0, [{ state: 'draft', lines, order: 'waiting' }])).toEqual([['', 3]])
  expect(incoming('lamp', 0, [])).toEqual([])
})
