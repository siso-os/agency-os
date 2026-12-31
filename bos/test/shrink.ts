// origin: siso build. Delta debugging (ddmin) over an operation history: shrinks any failing sequence down to a 1-minimal
// repro where removing any single operation makes it pass. Deterministic for the same input and predicate.

export interface Shrunk<T> {
  readonly ops: readonly T[]
  readonly tries: number
  readonly from: number
}

/** Shrink a failing operation list to a 1-minimal subsequence. `fails` must be deterministic and true for `ops`. */
export function shrink<T>(ops: readonly T[], fails: (ops: readonly T[]) => boolean, budget = 20_000): Shrunk<T> {
  let tries = 1
  if (!fails(ops)) throw new RangeError('shrink: the trace handed in does not fail')
  let cur: readonly T[] = ops
  let n = 2
  while (cur.length >= 2 && tries < budget) {
    const size = Math.ceil(cur.length / n)
    let cut = false
    for (let start = 0; start < cur.length && tries < budget; start += size) {
      const rest = [...cur.slice(0, start), ...cur.slice(start + size)]
      tries++
      if (rest.length > 0 && fails(rest)) {
        cur = rest
        n = Math.max(n - 1, 2)
        cut = true
        break
      }
    }
    if (cut) continue
    if (n >= cur.length) break
    n = Math.min(n * 2, cur.length)
  }
  return { ops: cur, tries, from: ops.length }
}

/** Keep only up to and including the first failing step before shrinking. */
export function prefixTo<T>(ops: readonly T[], failAt: number): readonly T[] {
  return ops.slice(0, Math.max(0, Math.min(ops.length, failAt + 1)))
}
