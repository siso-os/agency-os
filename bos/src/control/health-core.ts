// origin: siso build (kit2-running)
// Pure health checks: unknown is never green, isolated failure domains, alert-sink validation, audio silence checks.

export type HealthState =
  | 'ok'
  | 'degraded'
  | 'down'
  | 'blocked'
  | 'paused'
  | 'rejected'
  | 'unknown'
  | 'stale'
  | 'skipped'
  | 'neutral'

export interface HealthPart {
  id: string
  name: string
  state: HealthState
  /** Last proof-of-life timestamp (ISO). Null/undefined means never proven alive. */
  lastProofAt?: string | null
  /** Plain-English/Vietnamese summary of what this part does or why it is not green. */
  detail?: string
  /** Who is fixing this part right now. */
  owner?: string
  /** One-line next action for the person or team. */
  nextAction?: string
  /** Optional proof metadata (e.g. audio level dB, response ms). */
  proofNote?: string
}

/** Only an explicit 'ok' is green. Unknown, skipped, neutral, stale, blocked, paused, and rejected are NEVER green. */
export function isCheckGreen(state: HealthState | string): boolean {
  return state === 'ok' || state === 'pass'
}

const RANK: Record<HealthState, number> = {
  down: 0,
  blocked: 1,
  rejected: 2,
  paused: 3,
  degraded: 4,
  unknown: 5,
  stale: 6,
  skipped: 7,
  neutral: 8,
  ok: 9,
}

/** Rank urgent faults (down, blocked, rejected, paused) first, then unknown/stale, then ok. */
export function sortHealthParts(parts: readonly HealthPart[]): HealthPart[] {
  return [...parts].sort((a, b) => RANK[a.state] - RANK[b.state] || a.name.localeCompare(b.name))
}

export interface HealthSummary {
  total: number
  counts: Record<HealthState, number>
  green: number
  attention: number
  unknown: number
  overall: 'ok' | 'warn' | 'crit' | 'unknown'
}

export function summarizeHealth(parts: readonly HealthPart[]): HealthSummary {
  const counts: Record<HealthState, number> = {
    ok: 0, degraded: 0, down: 0, blocked: 0, paused: 0, rejected: 0,
    unknown: 0, stale: 0, skipped: 0, neutral: 0,
  }
  for (const part of parts) counts[part.state] += 1
  const green = counts.ok
  const attention = counts.down + counts.blocked + counts.rejected + counts.paused + counts.degraded
  const unknown = counts.unknown + counts.stale + counts.skipped + counts.neutral
  const overall: HealthSummary['overall'] =
    parts.length === 0 ? 'unknown'
    : counts.down + counts.blocked + counts.rejected > 0 ? 'crit'
    : counts.paused + counts.degraded > 0 ? 'warn'
    : unknown > 0 ? 'unknown'
    : 'ok'
  return { total: parts.length, counts, green, attention, unknown, overall }
}

export interface AlertSinkConfig {
  url: string
  pollIntervalMs: number
}

export type AlertSinkValidation =
  | { ok: true }
  | { ok: false; reasons: string[] }

const UNSPECIFIED_HOSTS = new Set(['0.0.0.0', '::', '[::]', 'localhost.invalid', ''])
const MAX_POLL_INTERVAL_MS = 60_000

/** Validate alert sink targets at boot: reject discard port (9), unspecified hosts, and polling over 60 s. */
export function validateAlertSink(config: AlertSinkConfig): AlertSinkValidation {
  const reasons: string[] = []
  if (!Number.isFinite(config.pollIntervalMs) || config.pollIntervalMs <= 0) {
    reasons.push('Poll interval must be a positive number of milliseconds.')
  } else if (config.pollIntervalMs > MAX_POLL_INTERVAL_MS) {
    reasons.push(`Poll interval ${config.pollIntervalMs} ms exceeds 60000 ms limit.`)
  }
  try {
    const parsed = new URL(config.url)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      reasons.push(`Unsupported alert sink protocol: ${parsed.protocol}`)
    }
    if (parsed.port === '9') {
      reasons.push('Alert sink points at discard port 9 (black hole).')
    }
    if (UNSPECIFIED_HOSTS.has(parsed.hostname.toLowerCase())) {
      reasons.push(`Alert sink uses unspecified host "${parsed.hostname}".`)
    }
  } catch {
    reasons.push('Alert sink URL is invalid.')
  }
  return reasons.length ? { ok: false, reasons } : { ok: true }
}

export type AudioLevelStatus = 'ok' | 'low' | 'silent' | 'unknown'

/** Sample actual audio levels (dBFS) so a live track recording digital silence (-91 dB) is never reported green. */
export function checkAudioLevelDb(samplesDb: readonly number[]): { status: AudioLevelStatus; peakDb: number | null } {
  const valid = samplesDb.filter((n) => Number.isFinite(n))
  if (!valid.length) return { status: 'unknown', peakDb: null }
  const peakDb = Math.max(...valid)
  if (peakDb <= -70) return { status: 'silent', peakDb }
  if (peakDb < -60) return { status: 'low', peakDb }
  return { status: 'ok', peakDb }
}

export interface NamedCheck {
  name: string
  run: () => Promise<HealthPart> | HealthPart
}

export interface IsolatedRunResult {
  results: HealthPart[]
  broken: string[]
  brokenSummary: string | null
}

/** Run every check inside its own error boundary so one crashing check never silences the others. */
export async function runIsolatedChecks(checks: readonly NamedCheck[]): Promise<IsolatedRunResult> {
  const results: HealthPart[] = []
  const broken: string[] = []
  for (const check of checks) {
    try {
      results.push(await check.run())
    } catch (error) {
      broken.push(check.name)
      results.push({
        id: check.name,
        name: check.name,
        state: 'unknown',
        lastProofAt: null,
        detail: error instanceof Error ? error.message : String(error),
      })
    }
  }
  return {
    results,
    broken,
    brokenSummary: broken.length ? `Broken checks: ${broken.join(', ')}` : null,
  }
}
