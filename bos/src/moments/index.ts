// origin: siso build
// Public exports for bos/src/moments: Moment, Waiting, Rolling, Pulse and shared motion hooks/data.
export { Moment, type MomentProps } from './moment.tsx'
export { Waiting, type WaitingProps } from './waiting.tsx'
export { Rolling, type RollingProps, type RollingFormat } from './rolling.tsx'
export { Pulse, type PulseProps } from './pulse.tsx'
export {
  MOMENTS,
  MOMENT_SPECS,
  WAITINGS,
  WAITING_SPECS,
  MOTION_RULES,
  type MomentName,
  type MomentSpec,
  type MomentTone,
  type WaitingName,
  type WaitingSpec,
  type PulseTone,
} from './moments-data.ts'
export {
  usePrefersReducedMotion,
  useMomentActive,
  useMomentRest,
  useDelayedShow,
} from './use-moment.ts'
export { RingLap, EdgeLight, type RingLapProps, type EdgeLightProps } from './light.tsx'
export { lately, warmth, WARM_MS, type Warmth } from './warm.ts'
export { wave, placeOf, reachOf, type WaveOf } from './wave.ts'
