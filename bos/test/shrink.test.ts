// origin: siso build. Tests for delta-debugging shrinker on random money histories.
import { describe, expect, it } from 'vitest'
import { prefixTo, shrink } from './shrink.ts'

describe('shrink', () => {
  it('cuts a long failing history down to the minimal steps that trigger the fault', () => {
    type Op = { kind: 'deposit' | 'withdraw' | 'noop'; cents: number }
    const ops: Op[] = [
      ...Array.from({ length: 20 }, () => ({ kind: 'noop' as const, cents: 0 })),
      { kind: 'deposit', cents: 100 },
      ...Array.from({ length: 15 }, () => ({ kind: 'noop' as const, cents: 0 })),
      { kind: 'withdraw', cents: 150 },
      ...Array.from({ length: 10 }, () => ({ kind: 'noop' as const, cents: 0 })),
    ]
    const fails = (trace: readonly Op[]) => {
      let bal = 0
      for (const op of trace) {
        if (op.kind === 'deposit') bal += op.cents
        if (op.kind === 'withdraw') bal -= op.cents
        if (bal < 0) return true
      }
      return false
    }
    const shrunk = shrink(prefixTo(ops, 36), fails)
    expect(shrunk.ops).toEqual([{ kind: 'withdraw', cents: 150 }])
    expect(shrunk.from).toBe(37)
    expect(shrunk.tries).toBeGreaterThan(1)
  })

  it('refuses a trace that does not fail', () => {
    expect(() => shrink([1, 2, 3], () => false)).toThrow('does not fail')
  })
})
