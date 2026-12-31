// uihub: siso:bos-orb
// The helper's own presence: a soft ball of the look's colours that breathes when it is free, leans in while it listens,
// turns while it thinks and swells with its voice. Drawn with gradients alone, so ten on a page cost nothing.
import type { CSSProperties } from 'react'
import { BosFrame } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import './lively.css'

export type OrbState = 'idle' | 'listening' | 'thinking' | 'speaking' | 'off'
export interface OrbProps extends BosCommon {
  state?: OrbState
  size?: number
  /** How loud the voice is, 0 to 1, while it listens or speaks. */
  level?: number
  /** Writes the state under the ball. Without it a screen reader still hears it. */
  words?: boolean | string
  onPress?: () => void
}
export function Orb({ state = 'idle', size = 72, level = 0, words, onPress, status, why, onRetry, className }: OrbProps) {
  const t = useBosT(), says = typeof words === 'string' ? words : t(`orb.${state}`), loud = Math.min(1, Math.max(0, Number.isFinite(level) ? level : 0))
  const ball = <span className="bos-orb-ball" aria-hidden="true"><i /><i /><i /><b /></span>
  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('orb.label')} height={size}>{() => (
      <span className={['bos bos-orb', className].filter(Boolean).join(' ')} data-state={state} style={{ '--size': `${size}px`, '--loud': loud } as CSSProperties}>
        {onPress ? <button type="button" onClick={onPress} aria-label={`${t('orb.press')}. ${says}`}>{ball}</button> : ball}
        <span className={words ? 'bos-orb-words' : 'sr-only'} role="status" dir="auto">{says}</span>
      </span>
    )}</BosFrame>
  )
}
