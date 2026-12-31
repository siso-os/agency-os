// origin: siso build (kit2-running)
// Pure rules for alert ownership/paging, offline reconnect backoff, and mid-turn spend caps.

export type AlertOwner = 'self' | 'machine' | 'assistant' | 'person'

export interface ControlAlert {
  id: string
  title: string
  detail?: string
  owner: AlertOwner
  /** One action label. */
  actionLabel?: string
  /** Times this fault has returned after clearing. */
  occurrences?: number
  /** Whether the fault came back after previously resolving. */
  returned?: boolean
  /** ISO timestamp when last seen. */
  lastSeenAt?: string
  /** ISO timestamp when first seen. */
  firstSeenAt?: string
  /** Optional muted/snoozed state. */
  muted?: boolean
}

/** Never page a human for self-healing faults. */
export function shouldPageHuman(owner: AlertOwner): boolean {
  return owner !== 'self'
}

const ALERT_RANK: Record<AlertOwner, number> = { person: 0, assistant: 1, machine: 2, self: 3 }

/** Returned faults and person-owned faults float to the top. */
export function sortAlerts(alerts: readonly ControlAlert[]): ControlAlert[] {
  return [...alerts].sort((a, b) => {
    const ar = a.returned ? 0 : 1
    const br = b.returned ? 0 : 1
    if (ar !== br) return ar - br
    return ALERT_RANK[a.owner] - ALERT_RANK[b.owner]
  })
}

export interface BackoffOptions {
  attempt: number
  baseMs?: number
  maxMs?: number
}

/** Capped exponential backoff delay for offline reconnects. */
export function nextReconnectDelayMs({ attempt, baseMs = 1_000, maxMs = 30_000 }: BackoffOptions): number {
  const safe = Math.max(0, Math.trunc(attempt))
  return Math.min(maxMs, baseMs * (2 ** safe))
}

/** Grace period guard: ignore brief Wi-Fi/cellular blips before resetting live sessions. */
export function shouldStartReconnect(disconnectedForMs: number, graceMs: number, stopped: boolean): boolean {
  if (stopped) return false
  return disconnectedForMs >= graceMs
}

export interface SpendCapCheckInput {
  /** Measured spend so far (integer minor units or credits). */
  spent: number
  /** Configured cap (integer minor units or credits). 0 blocks immediately. */
  cap: number
  /** Estimated cost of the upcoming call/turn. */
  estimate?: number
}

export type SpendCapDecision =
  | { allowed: true; remaining: number; ratio: number }
  | { allowed: false; reason: 'cap_zero' | 'cap_reached'; remaining: number; ratio: number }

/** Re-check measured spend against cap BEFORE every model turn or metered action; cap 0 blocks immediately. */
export function checkSpendCap({ spent, cap, estimate = 0 }: SpendCapCheckInput): SpendCapDecision {
  const safeSpent = Math.max(0, spent)
  const safeCap = Math.max(0, cap)
  const safeEstimate = Math.max(0, estimate)
  if (safeCap === 0) {
    return { allowed: false, reason: 'cap_zero', remaining: 0, ratio: 1 }
  }
  const remaining = Math.max(0, safeCap - safeSpent)
  const ratio = Math.min(1, safeSpent / safeCap)
  if (safeSpent + safeEstimate > safeCap) {
    return { allowed: false, reason: 'cap_reached', remaining, ratio }
  }
  return { allowed: true, remaining, ratio }
}
