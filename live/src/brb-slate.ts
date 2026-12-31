// origin: siso build. Zero-CPU copy-only RTMP hold slate state machine (4 s grace, 45 s cap) and ffmpeg arg builder.

export const DEFAULT_GRACE_MS = 4_000
export const DEFAULT_SLATE_CAP_MS = 45_000

export type SlatePhase = 'live' | 'grace' | 'slate' | 'stopped'

export interface SlateState {
  phase: SlatePhase
  since: number
  cameraUp: boolean
  reason?: string
}

export interface SlateConfig {
  graceMs?: number
  capMs?: number
}

export function createSlateState(now: number): SlateState {
  return { phase: 'live', since: now, cameraUp: true }
}

/** Advance the hold-slate state machine on tick or camera transition. */
export function stepSlate(
  state: SlateState,
  event: { type: 'camera-down' | 'camera-up' | 'tick'; at: number },
  config: SlateConfig = {},
): SlateState {
  const graceMs = config.graceMs ?? DEFAULT_GRACE_MS
  const capMs = config.capMs ?? DEFAULT_SLATE_CAP_MS

  if (event.type === 'camera-up') {
    return { phase: 'live', since: event.at, cameraUp: true }
  }

  if (event.type === 'camera-down') {
    if (state.phase === 'live') {
      return { phase: 'grace', since: event.at, cameraUp: false, reason: 'camera-lost' }
    }
    return { ...state, cameraUp: false }
  }

  const elapsed = Math.max(0, event.at - state.since)
  if (state.phase === 'grace' && elapsed >= graceMs) {
    return { phase: 'slate', since: event.at, cameraUp: false, reason: 'grace-elapsed' }
  }
  if (state.phase === 'slate' && elapsed >= capMs) {
    return { phase: 'stopped', since: event.at, cameraUp: false, reason: 'cap-elapsed' }
  }
  return state
}

/** Build zero-re-encode ffmpeg arguments that loop a pre-generated 2 s slate with `-c:v copy -c:a copy`. */
export function buildCopySlateArgs(slateFilePath: string, destinationRtmpUrl: string): string[] {
  return [
    '-re',
    '-stream_loop', '-1',
    '-i', slateFilePath,
    '-c:v', 'copy',
    '-c:a', 'copy',
    '-flvflags', 'no_duration_filesize',
    '-f', 'flv',
    destinationRtmpUrl,
  ]
}

export function remainingSlateMs(state: SlateState, now: number, config: SlateConfig = {}): number {
  const capMs = config.capMs ?? DEFAULT_SLATE_CAP_MS
  if (state.phase !== 'slate') return 0
  return Math.max(0, capMs - Math.max(0, now - state.since))
}
