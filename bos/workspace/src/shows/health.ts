// origin: siso build. Honest picture-health classifier: tells black, frozen, or silent apart from no-input and unknown.
import type { PictureHealth, PictureHealthState, Tone } from '../base/model.ts'

export const HEALTH_STALE_MS = 30_000

export interface PictureProbeInput {
  at: number
  bytesPerSec?: number | null
  black?: boolean
  frozen?: boolean
  silent?: boolean
  detail?: string
  source?: string
}

export function classifyPictureHealth(input: PictureProbeInput | undefined, now: number): PictureHealth {
  if (!input || !Number.isFinite(input.at) || now - input.at > HEALTH_STALE_MS) {
    return { state: 'unknown', at: input?.at ?? now, detail: input ? 'stale' : undefined }
  }
  if (input.bytesPerSec === null || input.bytesPerSec === undefined) {
    return { state: 'unknown', at: input.at, source: input.source }
  }
  if (input.bytesPerSec <= 0) {
    return { state: 'no-input', at: input.at, detail: input.detail, source: input.source }
  }
  if (input.black) return { state: 'black', at: input.at, detail: input.detail, source: input.source }
  if (input.frozen) return { state: 'frozen', at: input.at, detail: input.detail, source: input.source }
  if (input.silent) return { state: 'silent', at: input.at, detail: input.detail, source: input.source }
  return { state: 'healthy', at: input.at, detail: input.detail, source: input.source }
}

export function pictureHealthTone(state: PictureHealthState): Tone {
  if (state === 'healthy') return 'ok'
  if (state === 'unknown') return 'neutral'
  if (state === 'silent') return 'warn'
  return 'crit'
}

export function isPictureBad(health: PictureHealth | undefined, now: number): boolean {
  if (!health) return false
  if (now - health.at > HEALTH_STALE_MS) return false
  return health.state === 'black' || health.state === 'frozen' || health.state === 'silent' || health.state === 'no-input'
}
