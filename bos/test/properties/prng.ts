// Deterministic seeded PRNG (xoshiro128** seeded via SplitMix32) and automatic
// counterexample shrinking helpers for reproducible property-based DST suites.
// Zero external dependencies; supports `DST_SEED` environment override.

export const DEFAULT_DST_SEED = 0x5eed2026

function fnv1a32(text: string): number {
  let hash = 0x811c9dc5
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return hash >>> 0
}

/**
 * Resolves the active 32-bit unsigned DST seed from `DST_SEED` (decimal, `0x` hex,
 * or arbitrary string hashed via FNV-1a) with deterministic fallback to `defaultSeed`.
 */
export function resolveDstSeed(defaultSeed = DEFAULT_DST_SEED): number {
  const raw = process.env['DST_SEED']?.trim()
  if (!raw) return defaultSeed >>> 0
  if (/^0x[0-9a-f]+$/i.test(raw)) {
    return Number.parseInt(raw.slice(2), 16) >>> 0
  }
  if (/^\d+$/.test(raw)) {
    return (Number.parseInt(raw, 10) >>> 0)
  }
  return fnv1a32(raw)
}

function splitMix32Next(state: { value: number }): number {
  state.value = (state.value + 0x9e3779b9) >>> 0
  let z = state.value
  z = Math.imul(z ^ (z >>> 16), 0x85ebca6b) >>> 0
  z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35) >>> 0
  return (z ^ (z >>> 16)) >>> 0
}

function rotl32(x: number, k: number): number {
  return ((x << k) | (x >>> (32 - k))) >>> 0
}

export interface SeededRng {
  readonly seed: number
  /** Uniform 32-bit unsigned integer in [0, 2^32 - 1]. */
  nextUint32(): number
  /** Uniform IEEE-754 double in [0, 1). */
  nextFloat(): number
  /** Uniform integer in [min, max] inclusive. */
  int(min: number, max: number): number
  /** Uniform BigInt in [min, max] inclusive. */
  bigint(min: bigint, max: bigint): bigint
  /** Bernoulli draw with probability `p` (default 0.5). */
  bool(probability?: number): boolean
  /** Deterministic pick from a non-empty array. */
  pick<T>(items: readonly T[]): T
  /** Deterministic Fisher-Yates shuffled copy without mutating input. */
  shuffle<T>(items: readonly T[]): T[]
  /** Derives an independent deterministic child PRNG for a sub-trial or component. */
  fork(salt: number | string): SeededRng
}

/**
 * Pure xoshiro128** seeded PRNG initialized via SplitMix32.
 * Identical seeds produce byte-for-byte identical output streams across runs and platforms.
 */
export function createRng(seedInput?: number): SeededRng {
  const seed = (seedInput === undefined ? resolveDstSeed() : seedInput) >>> 0
  const sm = { value: seed }
  let s0 = splitMix32Next(sm)
  let s1 = splitMix32Next(sm)
  let s2 = splitMix32Next(sm)
  let s3 = splitMix32Next(sm)
  if ((s0 | s1 | s2 | s3) === 0) {
    s0 = 0x9e3779b9
  }

  function nextUint32(): number {
    const result = Math.imul(rotl32(Math.imul(s1, 5) >>> 0, 7), 9) >>> 0
    const t = (s1 << 9) >>> 0
    s2 = (s2 ^ s0) >>> 0
    s3 = (s3 ^ s1) >>> 0
    s1 = (s1 ^ s2) >>> 0
    s0 = (s0 ^ s3) >>> 0
    s2 = (s2 ^ t) >>> 0
    s3 = rotl32(s3, 11)
    return result
  }

  function nextFloat(): number {
    return nextUint32() / 0x1_0000_0000
  }

  function int(min: number, max: number): number {
    if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || max < min) {
      throw new RangeError(`Invalid integer range [${min}, ${max}]`)
    }
    if (min === max) return min
    const span = max - min + 1
    if (span <= 0x1_0000_0000) {
      // Rejection sampling removes modulo bias on 32-bit spans.
      const limit = Math.floor(0x1_0000_0000 / span) * span
      let draw = nextUint32()
      while (draw >= limit) {
        draw = nextUint32()
      }
      return min + (draw % span)
    }
    return Number(bigint(BigInt(min), BigInt(max)))
  }

  function bigint(min: bigint, max: bigint): bigint {
    if (max < min) {
      throw new RangeError(`Invalid bigint range [${min}n, ${max}n]`)
    }
    if (min === max) return min
    const span = max - min + 1n
    let bits = 0n
    let tmp = span - 1n
    while (tmp > 0n) {
      bits += 1n
      tmp >>= 1n
    }
    const words = Number((bits + 31n) / 32n)
    const mask = (1n << bits) - 1n
    while (true) {
      let acc = 0n
      for (let i = 0; i < words; i += 1) {
        acc = (acc << 32n) | BigInt(nextUint32())
      }
      const candidate = acc & mask
      if (candidate < span) {
        return min + candidate
      }
    }
  }

  function bool(probability = 0.5): boolean {
    if (probability <= 0) return false
    if (probability >= 1) return true
    return nextFloat() < probability
  }

  function pick<T>(items: readonly T[]): T {
    if (items.length === 0) {
      throw new RangeError('Cannot pick from an empty array')
    }
    return items[int(0, items.length - 1)]!
  }

  function shuffle<T>(items: readonly T[]): T[] {
    const out = [...items]
    for (let i = out.length - 1; i > 0; i -= 1) {
      const j = int(0, i)
      const tmp = out[i]!
      out[i] = out[j]!
      out[j] = tmp
    }
    return out
  }

  function fork(salt: number | string): SeededRng {
    const saltBits = typeof salt === 'number' ? salt >>> 0 : fnv1a32(salt)
    const mixed = Math.imul(seed ^ saltBits ^ 0x85ebca6b, 0x27d4eb2d) >>> 0
    return createRng(mixed)
  }

  return {
    seed,
    nextUint32,
    nextFloat,
    int,
    bigint,
    bool,
    pick,
    shuffle,
    fork,
  }
}

export function deriveTrialSeed(baseSeed: number, trial: number): number {
  const sm = { value: (baseSeed ^ Math.imul(trial + 1, 0x9e3779b1)) >>> 0 }
  return splitMix32Next(sm)
}

/** BigInt-safe counterexample serializer for failure diagnostics. */
export function formatCounterexample(value: unknown, maxChars = 2_400): string {
  const seen = new WeakSet<object>()
  const text = JSON.stringify(
    value,
    (_key, item: unknown) => {
      if (typeof item === 'bigint') return `${item.toString(10)}n`
      if (item instanceof Map) return Object.fromEntries(item.entries())
      if (item instanceof Set) return [...item.values()]
      if (item && typeof item === 'object') {
        if (seen.has(item)) return '[Circular]'
        seen.add(item)
      }
      return item
    },
    2,
  )
  if (!text) return String(value)
  return text.length > maxChars ? `${text.slice(0, maxChars)}\n...<truncated ${text.length - maxChars} chars>` : text
}

/**
 * Delta-debugging sequence shrinker: removes chunks then individual elements while
 * preserving the failing predicate, returning a minimal failing subsequence.
 */
export function shrinkSequence<T>(
  sequence: readonly T[],
  fails: (candidate: readonly T[]) => boolean,
  maxSteps = 256,
): readonly T[] {
  let current = [...sequence]
  let steps = 0

  // Phase 1: binary chunk removal (ddmin-style) for fast reduction of long sequences.
  let chunkSize = Math.floor(current.length / 2)
  while (chunkSize >= 1 && current.length > 1 && steps < maxSteps) {
    let shrunk = false
    for (let start = 0; start < current.length && steps < maxSteps; start += chunkSize) {
      const candidate = [...current.slice(0, start), ...current.slice(start + chunkSize)]
      if (candidate.length === 0) continue
      steps += 1
      if (fails(candidate)) {
        current = candidate
        shrunk = true
        break
      }
    }
    if (!shrunk) {
      chunkSize = Math.floor(chunkSize / 2)
    } else if (chunkSize > Math.floor(current.length / 2)) {
      chunkSize = Math.max(1, Math.floor(current.length / 2))
    }
  }

  // Phase 2: greedy single-element deletion pass until fixed point.
  let improved = true
  while (improved && current.length > 1 && steps < maxSteps) {
    improved = false
    for (let i = 0; i < current.length && steps < maxSteps; i += 1) {
      const candidate = [...current.slice(0, i), ...current.slice(i + 1)]
      steps += 1
      if (fails(candidate)) {
        current = candidate
        improved = true
        break
      }
    }
  }

  return current
}

/** Generic structured case shrinker iterating candidate simplifications until fixed point. */
export function shrinkCase<T>(
  initial: T,
  shrinker: (value: T) => Iterable<T>,
  fails: (candidate: T) => boolean,
  maxSteps = 128,
): T {
  let current = initial
  let steps = 0
  let improved = true
  while (improved && steps < maxSteps) {
    improved = false
    for (const candidate of shrinker(current)) {
      steps += 1
      if (fails(candidate)) {
        current = candidate
        improved = true
        break
      }
      if (steps >= maxSteps) break
    }
  }
  return current
}

export class PropertyFailureError extends Error {
  readonly propertyName: string
  readonly seed: number
  readonly trial: number
  readonly trialSeed: number
  readonly originalCase: unknown
  readonly minimalCase: unknown
  readonly causeMessage: string

  constructor(params: {
    readonly propertyName: string
    readonly seed: number
    readonly trial: number
    readonly trialSeed: number
    readonly originalCase: unknown
    readonly minimalCase: unknown
    readonly causeMessage: string
  }) {
    const message = [
      `Property "${params.propertyName}" failed on trial #${params.trial}`,
      `Replay with: DST_SEED=${params.seed} (trialSeed=${params.trialSeed})`,
      `Reason: ${params.causeMessage}`,
      `Minimal counterexample:\n${formatCounterexample(params.minimalCase)}`,
    ].join('\n')
    super(message)
    this.name = 'PropertyFailureError'
    this.propertyName = params.propertyName
    this.seed = params.seed
    this.trial = params.trial
    this.trialSeed = params.trialSeed
    this.originalCase = params.originalCase
    this.minimalCase = params.minimalCase
    this.causeMessage = params.causeMessage
  }
}

export interface SeededPropertyOptions<T> {
  readonly name: string
  readonly trials: number
  readonly seed?: number
  readonly generate: (rng: SeededRng, trial: number) => T
  readonly verify: (sample: T, trial: number) => void | boolean
  readonly shrink?: (sample: T) => Iterable<T>
  readonly maxShrinkSteps?: number
}

export interface SeededPropertyResult {
  readonly name: string
  readonly seed: number
  readonly trials: number
}

function invokeVerifySync<T>(verify: (sample: T, trial: number) => void | boolean, sample: T, trial: number): string | null {
  try {
    const result = verify(sample, trial)
    if (result === false) {
      return 'Property predicate returned false'
    }
    return null
  } catch (err: unknown) {
    return err instanceof Error ? err.message : String(err)
  }
}

/**
 * Runs a synchronous seeded property over `trials` deterministic inputs.
 * On the first failure, shrinks the failing input and throws `PropertyFailureError`
 * containing the exact `DST_SEED` and minimal counterexample.
 */
export function runSeededProperty<T>(options: SeededPropertyOptions<T>): SeededPropertyResult {
  const baseSeed = (options.seed === undefined ? resolveDstSeed() : options.seed) >>> 0
  for (let trial = 0; trial < options.trials; trial += 1) {
    const trialSeed = deriveTrialSeed(baseSeed, trial)
    const rng = createRng(trialSeed)
    const sample = options.generate(rng, trial)
    const failure = invokeVerifySync(options.verify, sample, trial)
    if (failure !== null) {
      let minimalCase: T = sample
      let minimalReason = failure
      const failsPredicate = (candidate: T): boolean => {
        const msg = invokeVerifySync(options.verify, candidate, trial)
        if (msg !== null) {
          minimalReason = msg
          return true
        }
        return false
      }
      if (options.shrink) {
        minimalCase = shrinkCase(sample, options.shrink, failsPredicate, options.maxShrinkSteps ?? 128)
      } else if (Array.isArray(sample)) {
        minimalCase = shrinkSequence(
          sample as readonly unknown[],
          (cand) => failsPredicate(cand as unknown as T),
          options.maxShrinkSteps ?? 256,
        ) as unknown as T
      }
      throw new PropertyFailureError({
        propertyName: options.name,
        seed: baseSeed,
        trial,
        trialSeed,
        originalCase: sample,
        minimalCase,
        causeMessage: minimalReason,
      })
    }
  }
  return { name: options.name, seed: baseSeed, trials: options.trials }
}

export interface AsyncSeededPropertyOptions<T> {
  readonly name: string
  readonly trials: number
  readonly seed?: number
  readonly generate: (rng: SeededRng, trial: number) => T
  readonly verify: (sample: T, trial: number) => Promise<void | boolean>
}

async function invokeVerifyAsync<T>(
  verify: (sample: T, trial: number) => Promise<void | boolean>,
  sample: T,
  trial: number,
): Promise<string | null> {
  try {
    const result = await verify(sample, trial)
    if (result === false) return 'Async property predicate returned false'
    return null
  } catch (err: unknown) {
    return err instanceof Error ? err.message : String(err)
  }
}

/** Runs an async seeded property over `trials` deterministic inputs with reproducible seed reporting. */
export async function runSeededPropertyAsync<T>(
  options: AsyncSeededPropertyOptions<T>,
): Promise<SeededPropertyResult> {
  const baseSeed = (options.seed === undefined ? resolveDstSeed() : options.seed) >>> 0
  for (let trial = 0; trial < options.trials; trial += 1) {
    const trialSeed = deriveTrialSeed(baseSeed, trial)
    const rng = createRng(trialSeed)
    const sample = options.generate(rng, trial)
    const failure = await invokeVerifyAsync(options.verify, sample, trial)
    if (failure !== null) {
      throw new PropertyFailureError({
        propertyName: options.name,
        seed: baseSeed,
        trial,
        trialSeed,
        originalCase: sample,
        minimalCase: sample,
        causeMessage: failure,
      })
    }
  }
  return { name: options.name, seed: baseSeed, trials: options.trials }
}
