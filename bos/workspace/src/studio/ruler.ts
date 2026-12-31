// origin: siso build. Ruler label and tick intervals by zoom level for the Studio timeline.
// Adapted from OpenCut classic ruler utilities (MIT).

const LABEL_FRAME_INTERVALS = [2, 3, 5, 10, 15] as const
const TICK_FRAME_INTERVALS = [1, 2, 3, 5, 10, 15] as const
const SECOND_MULTIPLIERS = [1, 2, 3, 5, 10, 15, 30, 60, 120, 300, 600] as const
const MIN_LABEL_SPACING_PX = 72
const MIN_TICK_SPACING_PX = 12

export interface RulerConfig { labelIntervalSeconds: number; tickIntervalSeconds: number }

function findOptimalInterval(pps: number, fps: number, minSpacingPx: number, frameIntervals: readonly number[]) {
  const ppf = pps / fps
  for (const f of frameIntervals) if (ppf * f >= minSpacingPx) return f / fps
  for (const s of SECOND_MULTIPLIERS) if (pps * s >= minSpacingPx) return s
  return 60
}

function ensureTickDividesLabel(tick: number, label: number, pps: number, fps: number) {
  const labelFrames = Math.round(label * fps)
  const tickFrames = Math.round(tick * fps)
  if (tickFrames > 0 && labelFrames % tickFrames === 0) return tick
  for (const f of TICK_FRAME_INTERVALS) if (labelFrames % f === 0 && (pps / fps) * f >= MIN_TICK_SPACING_PX) return f / fps
  for (const s of SECOND_MULTIPLIERS) {
    const ratio = label / s
    if (Math.abs(ratio - Math.round(ratio)) < 1e-4 && pps * s >= MIN_TICK_SPACING_PX) return s
  }
  return label
}

export function getRulerConfig(pps: number, fps: number): RulerConfig {
  const labelIntervalSeconds = findOptimalInterval(pps, fps, MIN_LABEL_SPACING_PX, LABEL_FRAME_INTERVALS)
  const raw = findOptimalInterval(pps, fps, MIN_TICK_SPACING_PX, TICK_FRAME_INTERVALS)
  return { labelIntervalSeconds, tickIntervalSeconds: ensureTickDividesLabel(raw, labelIntervalSeconds, pps, fps) }
}

const onMultiple = (t: number, step: number) => {
  const r = t % step
  return r < 1e-4 || r > step - 1e-4
}

export const shouldShowLabel = (t: number, labelInterval: number) => onMultiple(t, labelInterval)

export function formatRulerLabel(t: number, fps: number): string {
  if (onMultiple(t, 1)) {
    const s = Math.round(t)
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
  }
  return `${Math.round((t % 1) * fps)}f`
}
