// origin: siso build. Process/stream watchdog: detects stalled output, backs off restarts, and trips circuit breaker.

export interface WatchdogConfig {
  stallMs?: number
  baseBackoffMs?: number
  maxBackoffMs?: number
  maxRestarts?: number
  windowMs?: number
}

export interface WatchdogState {
  lastProgressAt: number
  restartTimes: number[]
  circuitOpen: boolean
}

export function createWatchdog(now: number): WatchdogState {
  return { lastProgressAt: now, restartTimes: [], circuitOpen: false }
}

export function noteProgress(state: WatchdogState, at: number): WatchdogState {
  return { ...state, lastProgressAt: Math.max(state.lastProgressAt, at) }
}

export function evaluateWatchdog(
  state: WatchdogState,
  now: number,
  config: WatchdogConfig = {},
): { state: WatchdogState; action: 'ok' | 'restart' | 'open-circuit'; delayMs: number } {
  const stallMs = config.stallMs ?? 12_000
  const baseBackoffMs = config.baseBackoffMs ?? 2_000
  const maxBackoffMs = config.maxBackoffMs ?? 60_000
  const maxRestarts = config.maxRestarts ?? 5
  const windowMs = config.windowMs ?? 300_000

  const recent = state.restartTimes.filter((at) => now - at <= windowMs)
  if (state.circuitOpen) {
    return { state: { ...state, restartTimes: recent }, action: 'open-circuit', delayMs: maxBackoffMs }
  }

  if (now - state.lastProgressAt < stallMs) {
    return { state: { ...state, restartTimes: recent }, action: 'ok', delayMs: 0 }
  }

  if (recent.length >= maxRestarts) {
    return {
      state: { ...state, restartTimes: recent, circuitOpen: true },
      action: 'open-circuit',
      delayMs: maxBackoffMs,
    }
  }

  const delayMs = Math.min(maxBackoffMs, baseBackoffMs * Math.pow(2, recent.length))
  return {
    state: { lastProgressAt: now, restartTimes: [...recent, now], circuitOpen: false },
    action: 'restart',
    delayMs,
  }
}
