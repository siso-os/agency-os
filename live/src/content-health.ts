// origin: siso build. Low-CPU 1 Hz content health probe (black, frozen, silent) distinct from no-input and unknown.

export const HEALTH_STALE_MS = 30_000

export type ContentHealthState = 'healthy' | 'black' | 'frozen' | 'silent' | 'no-input' | 'unknown'

export interface ContentHealthSample {
  at: number
  bytesPerSec?: number | null
  black?: boolean
  frozen?: boolean
  silent?: boolean
  detail?: string
}

export interface ContentHealthReport {
  state: ContentHealthState
  at: number
  detail?: string
}

/** Build low-CPU ffmpeg probe args: 160 px wide, 1 fps, 1 thread, null sink. */
export function buildHealthProbeArgs(inputUrl: string): string[] {
  return [
    '-nostdin',
    '-threads', '1',
    '-i', inputUrl,
    '-vf', 'scale=160:-2,fps=1,blackdetect=d=2:pix_th=0.10,freezedetect=n=-60dB:d=3',
    '-af', 'silencedetect=noise=-50dB:d=3',
    '-f', 'null',
    '-',
  ]
}

/** Parse ffmpeg stderr lines from blackdetect, freezedetect, and silencedetect into flags. */
export function parseHealthEvents(stderrLines: string[]): { black: boolean; frozen: boolean; silent: boolean } {
  let black = false
  let frozen = false
  let silent = false
  for (const line of stderrLines) {
    if (line.includes('black_start:')) black = true
    if (line.includes('black_end:')) black = false
    if (line.includes('lavfi.freezedetect.freeze_start:')) frozen = true
    if (line.includes('lavfi.freezedetect.freeze_end:')) frozen = false
    if (line.includes('silence_start:')) silent = true
    if (line.includes('silence_end:')) silent = false
  }
  return { black, frozen, silent }
}

/** Classify stream health honestly: black/frozen/silent are never confused with no-input or unknown. */
export function classifyContentHealth(sample: ContentHealthSample | undefined, now: number): ContentHealthReport {
  if (!sample || !Number.isFinite(sample.at) || now - sample.at > HEALTH_STALE_MS) {
    return { state: 'unknown', at: sample?.at ?? now, detail: sample ? 'stale' : undefined }
  }
  if (sample.bytesPerSec === null || sample.bytesPerSec === undefined) {
    return { state: 'unknown', at: sample.at, detail: sample.detail }
  }
  if (sample.bytesPerSec <= 0) {
    return { state: 'no-input', at: sample.at, detail: sample.detail }
  }
  if (sample.black) return { state: 'black', at: sample.at, detail: sample.detail }
  if (sample.frozen) return { state: 'frozen', at: sample.at, detail: sample.detail }
  if (sample.silent) return { state: 'silent', at: sample.at, detail: sample.detail }
  return { state: 'healthy', at: sample.at, detail: sample.detail }
}
