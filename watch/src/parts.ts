// origin: siso build
// Pure uptime state machine and 90-day interval aggregator using compact outage and gap spans.
import { againAt } from '../../bos/workspace/src/watch/late.ts'

export const MINUTE = 60_000
export const HOUR = 60 * MINUTE
export const DAY = 24 * HOUR
export const DAYS = 90
/** Number of consecutive failed rounds required before declaring an endpoint down. */
export const NEED = 2
/** Periodic checkpoint interval while healthy, and maximum silence before recording a blind gap. */
export const SAVES = 5 * MINUTE
export const GAP = 11 * MINUTE

export interface Seen {
  id: string
  /** `null` indicates indeterminate observation and preserves existing health state. */
  ok: boolean | null
}

export interface Part {
  state: 'waiting' | 'up' | 'down'
  since: number
  born: number
  misses: number
  first?: number
  blind?: number
  told?: number
  times?: number
}

/** Open or closed time span; empty `part` marks a global worker outage across all targets. */
export interface Spell {
  part: string
  from: number
  to?: number
}

export interface Past {
  downs: Spell[]
  gaps: Spell[]
}

export interface Flip {
  how: 'down' | 'still' | 'back'
  id: string
  since: number
}

/** Apply one round of probe observations in place and emit state-change notifications. */
export function observe(
  parts: Record<string, Part>,
  past: Past,
  seen: readonly Seen[],
  now: number,
): { flips: Flip[]; news: boolean; past: boolean } {
  const flips: Flip[] = []
  let stateDirty = false
  let historyDirty = false
  const activeIds = new Set<string>()

  for (const sample of seen) {
    activeIds.add(sample.id)
    let record = parts[sample.id]
    if (!record) {
      record = { state: 'waiting', since: now, born: now, misses: 0 }
      parts[sample.id] = record
      stateDirty = true
    }

    if (sample.ok === null) {
      if (record.blind === undefined) {
        record.blind = now
        stateDirty = true
      }
      continue
    }

    if (record.blind !== undefined) {
      past.gaps.push({ part: sample.id, from: record.blind, to: now })
      delete record.blind
      stateDirty = true
      historyDirty = true
    }

    if (sample.ok) {
      if (record.misses > 0) {
        record.misses = 0
        stateDirty = true
      }
      delete record.first

      if (record.state === 'down') {
        for (let idx = past.downs.length - 1; idx >= 0; idx -= 1) {
          const span = past.downs[idx]!
          if (span.part === sample.id && span.to === undefined) {
            span.to = now
            break
          }
        }
        flips.push({ how: 'back', id: sample.id, since: record.since })
        historyDirty = true
      }

      if (record.state !== 'up') {
        record.state = 'up'
        record.since = now
        delete record.told
        delete record.times
        stateDirty = true
      }
      continue
    }

    if (record.state === 'down') {
      const priorCount = record.times ?? 1
      if (record.told !== undefined && now >= againAt(record.told, priorCount)) {
        flips.push({ how: 'still', id: sample.id, since: record.since })
        record.told = now
        record.times = priorCount + 1
        stateDirty = true
      }
      continue
    }

    record.misses += 1
    if (record.first === undefined) record.first = now
    stateDirty = true

    if (record.misses >= NEED) {
      const startedAt = record.first
      record.state = 'down'
      record.since = startedAt
      record.told = now
      record.times = 1
      past.downs.push({ part: sample.id, from: startedAt })
      flips.push({ how: 'down', id: sample.id, since: startedAt })
      historyDirty = true
    }
  }

  for (const existingId of Object.keys(parts)) {
    if (!activeIds.has(existingId)) {
      delete parts[existingId]
      past.downs = past.downs.filter((span) => span.part !== existingId)
      past.gaps = past.gaps.filter((span) => span.part !== existingId)
      stateDirty = true
      historyDirty = true
    }
  }

  return { flips, news: stateDirty, past: historyDirty }
}

/** Prune closed spans older than the 90-day retention window plus one day buffer. */
export function trim(past: Past, now: number): void {
  const oldestKept = now - (DAYS + 1) * DAY
  past.downs = past.downs.filter((span) => (span.to ?? now) > oldestKept)
  past.gaps = past.gaps.filter((span) => (span.to ?? now) > oldestKept)
}

type Span = readonly [start: number, end: number]

/** Compute total union milliseconds of spans clipped to `[winStart, winEnd]`. */
function unionClippedMs(spans: readonly Span[], winStart: number, winEnd: number): number {
  const clipped: [number, number][] = []
  for (const [start, end] of spans) {
    const lo = Math.max(start, winStart)
    const hi = Math.min(end, winEnd)
    if (hi > lo) clipped.push([lo, hi])
  }
  if (!clipped.length) return 0
  clipped.sort((a, b) => a[0] - b[0])

  let total = 0
  let curLo = clipped[0]![0]
  let curHi = clipped[0]![1]
  for (let i = 1; i < clipped.length; i += 1) {
    const [lo, hi] = clipped[i]!
    if (lo <= curHi) {
      if (hi > curHi) curHi = hi
    } else {
      total += curHi - curLo
      curLo = lo
      curHi = hi
    }
  }
  return total + (curHi - curLo)
}

function classifyDay(downMs: number, openMs: number): string {
  if (downMs <= 0) return openMs > 0 ? '0' : ' '
  if (downMs < 15 * MINUTE) return '1'
  if (downMs < HOUR) return '2'
  return '3'
}

/** Build the 90-day UTC status string (oldest first) and conservative uptime percentage. */
export function daysOf(
  id: string,
  part: Part,
  past: Past,
  now: number,
): { bars: string; share?: number } {
  const currentDay = Math.floor(now / DAY)
  const relevantSpans = (list: readonly Spell[]): Span[] =>
    list
      .filter((span) => span.part === id || span.part === '')
      .map((span) => [span.from, span.to ?? now] as const)

  const downSpans = relevantSpans(past.downs)
  const gapSpans: Span[] = relevantSpans(past.gaps)
  if (part.blind !== undefined) gapSpans.push([part.blind, now])

  const dayChars: string[] = []
  let monitoredMs = 0
  let totalDownMs = 0

  for (let d = currentDay - DAYS + 1; d <= currentDay; d += 1) {
    const winStart = Math.max(d * DAY, part.born)
    const winEnd = Math.min((d + 1) * DAY, now)
    const spanMs = Math.max(0, winEnd - winStart)
    const gapMs = spanMs > 0 ? unionClippedMs(gapSpans, winStart, winEnd) : 0
    const downMs = spanMs > 0 ? unionClippedMs(downSpans, winStart, winEnd) : 0
    const openMs = Math.max(0, spanMs - gapMs)

    monitoredMs += Math.max(openMs, downMs)
    totalDownMs += downMs
    dayChars.push(classifyDay(downMs, openMs))
  }

  const bars = dayChars.join('')
  if (monitoredMs <= 0) return { bars }

  const share =
    totalDownMs === 0
      ? 100
      : Math.min(99.99, Math.floor((1 - totalDownMs / monitoredMs) * 10_000) / 100)
  return { bars, share }
}
