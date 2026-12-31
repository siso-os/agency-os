// origin: siso build. Self-healing recovery ladder: 11 failure modes, deadlines, settle windows,
// endless 60/120/300 s slow rounds, and one-shot tell-agent escalation.

export const FAILURE_MODES = [
  'no-input',
  'black-frame',
  'frozen-frame',
  'silent-audio',
  'relay-refused',
  'relay-hung',
  'bitrate-drop',
  'packet-loss',
  'slate-cap',
  'disk-full',
  'auth-rejected',
] as const

export type FailureMode = (typeof FAILURE_MODES)[number]

export const SLOW_ROUND_DELAYS_MS = [60_000, 120_000, 300_000] as const

export type LadderAction = 'wait' | 'retry-fast' | 'retry-slow' | 'tell-agent' | 'settled'

export interface LadderEntry {
  key: string
  mode: FailureMode
  attempt: number
  openedAt: number
  nextActionAt: number
  deadlineMs: number
  settleMs: number
  escalated: boolean
  recoveredAt?: number
}

export interface LadderPolicy {
  fastRetries?: number
  fastDelayMs?: number
  deadlineMs?: number
  settleMs?: number
}

const DEFAULT_FAST_RETRIES = 3
const DEFAULT_FAST_DELAY_MS = 5_000
const DEFAULT_DEADLINE_MS = 90_000
const DEFAULT_SETTLE_MS = 10_000

const IMMEDIATE_ESCALATE: ReadonlySet<FailureMode> = new Set(['disk-full', 'auth-rejected', 'slate-cap'])

export function openLadder(key: string, mode: FailureMode, now: number, policy: LadderPolicy = {}): LadderEntry {
  return {
    key,
    mode,
    attempt: 0,
    openedAt: now,
    nextActionAt: now,
    deadlineMs: policy.deadlineMs ?? DEFAULT_DEADLINE_MS,
    settleMs: policy.settleMs ?? DEFAULT_SETTLE_MS,
    escalated: false,
  }
}

export function slowDelayForAttempt(attempt: number): number {
  const idx = Math.max(0, Math.min(SLOW_ROUND_DELAYS_MS.length - 1, attempt - DEFAULT_FAST_RETRIES))
  return SLOW_ROUND_DELAYS_MS[idx]!
}

/** Decide the next action for a ladder entry without mutating the input record. */
export function stepLadder(
  entry: LadderEntry,
  now: number,
  healthy: boolean,
  policy: LadderPolicy = {},
): { entry: LadderEntry; action: LadderAction } {
  const fastRetries = policy.fastRetries ?? DEFAULT_FAST_RETRIES
  const fastDelayMs = policy.fastDelayMs ?? DEFAULT_FAST_DELAY_MS

  if (healthy) {
    const recoveredAt = entry.recoveredAt ?? now
    if (now - recoveredAt >= entry.settleMs) {
      return { entry: { ...entry, recoveredAt }, action: 'settled' }
    }
    return { entry: { ...entry, recoveredAt }, action: 'wait' }
  }

  const base: LadderEntry = entry.recoveredAt !== undefined ? { ...entry, recoveredAt: undefined } : entry

  if (!base.escalated && (IMMEDIATE_ESCALATE.has(base.mode) || now - base.openedAt >= base.deadlineMs)) {
    const attempt = base.attempt + 1
    return {
      entry: {
        ...base,
        attempt,
        escalated: true,
        nextActionAt: now + slowDelayForAttempt(attempt),
      },
      action: 'tell-agent',
    }
  }

  if (now < base.nextActionAt) {
    return { entry: base, action: 'wait' }
  }

  const attempt = base.attempt + 1
  if (attempt <= fastRetries) {
    return {
      entry: { ...base, attempt, nextActionAt: now + fastDelayMs },
      action: 'retry-fast',
    }
  }

  return {
    entry: { ...base, attempt, nextActionAt: now + slowDelayForAttempt(attempt) },
    action: 'retry-slow',
  }
}
