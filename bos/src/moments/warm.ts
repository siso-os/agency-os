// origin: siso build
// Sliding-window burst momentum for radial goal rings (0 = steady, 1..3 = rising glow).

export const WARM_MS = 60_000
export type Warmth = 0 | 1 | 2 | 3

const TIER_THRESHOLDS = [3, 5, 8] as const

/** Drop timestamps outside the trailing window or ahead of the clock, then append the current instant. */
export function lately(events: readonly number[], now: number): readonly number[] {
  const cutoff = now - WARM_MS
  const fresh: number[] = []
  for (const stamp of events) {
    if (stamp > cutoff && stamp <= now) fresh.push(stamp)
  }
  fresh.push(now)
  return fresh
}

/** Map recent event density inside a minute to a quiet 0..3 glow intensity. */
export function warmth(count: number): Warmth {
  let level: Warmth = 0
  for (const threshold of TIER_THRESHOLDS) {
    if (count >= threshold) level = (level + 1) as Warmth
  }
  return level
}
