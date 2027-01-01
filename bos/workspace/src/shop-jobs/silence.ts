// origin: siso build. Alertmanager-inspired silence ledger for shop jobs.
// An issue fingerprint is told once to one person; it repeats only if its count
// or severity strictly increases. Resolved fingerprints are dropped after quiet days
// so a later regression alerts again. Pure functions only.
import type { ShopAlertState, ShopJobId, ShopSeverity } from './spec.ts'

export const SILENCE_KEEP_DAYS = 14

export interface AlertCandidate {
  job: ShopJobId
  to: string
  /** Stable fingerprint key inside the job, independent of wording or clock. */
  key: string
  count: number
  severity: ShopSeverity
}

export const ledgerKeyOf = (job: ShopJobId, to: string, key: string): string => `${job}|${to}|${key}`

/** True iff this alert should fire: never seen, or count grew, or severity increased. */
export function shouldAlert(
  seen: Readonly<Record<string, ShopAlertState>> | undefined,
  candidate: AlertCandidate,
): boolean {
  if (candidate.count <= 0) return false
  const prev = seen?.[ledgerKeyOf(candidate.job, candidate.to, candidate.key)]
  if (!prev) return true
  return candidate.count > prev.count || candidate.severity > prev.severity
}

/** Update the ledger for one job run: keep fired/active entries, prune expired ones. */
export function nextLedger(
  seen: Readonly<Record<string, ShopAlertState>> | undefined,
  job: ShopJobId,
  active: readonly AlertCandidate[],
  now: number,
  day: string,
): Record<string, ShopAlertState> {
  const out: Record<string, ShopAlertState> = {}
  const cutoff = now - SILENCE_KEEP_DAYS * 86_400_000
  const activeKeys = new Set(active.filter((c) => c.count > 0).map((c) => ledgerKeyOf(c.job, c.to, c.key)))

  // Keep entries from other jobs (within retention) and active entries of this job.
  for (const [k, entry] of Object.entries(seen ?? {})) {
    if (entry.seenAt < cutoff) continue
    if (entry.job === job && !activeKeys.has(k)) continue
    out[k] = entry
  }

  for (const c of active) {
    if (c.count <= 0) continue
    const k = ledgerKeyOf(c.job, c.to, c.key)
    const prev = out[k]
    if (!prev || c.count > prev.count || c.severity > prev.severity) {
      out[k] = { key: c.key, job: c.job, to: c.to, count: c.count, severity: c.severity, seenAt: now, day }
    } else {
      // Keep the highest seen count/severity while refreshing recency so it stays quiet.
      out[k] = { ...prev, seenAt: now }
    }
  }
  return out
}

/** Assign each issue group to exactly ONE person — first match in priority order. */
export function pickSingleOwner(candidates: readonly string[]): string | undefined {
  return candidates.find(Boolean)
}
