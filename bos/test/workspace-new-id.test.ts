import { describe, expect, it } from 'vitest'
import { newId } from '../workspace/src/base/model-source.ts'

// 1 January 2027: 1 in 100 first starts ended with "UNIQUE constraint failed: log.id", because thousands of numbers were made in one millisecond.
describe('a new number', () => {
  it('has a clock part nobody else got, however many are made at once', () => {
    const made = Array.from({ length: 50_000 }, newId)
    expect(new Set(made.map((one) => one.slice(0, 6))).size).toBe(made.length)
    expect(made.every((one) => /^[0-9a-z]{12}$/.test(one))).toBe(true)
  })
})
