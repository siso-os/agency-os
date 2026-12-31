// uihub: siso:bos-day-switch
// Light or dark as a small sky: the sun crosses it, the clouds sink, the stars come out. A real switch underneath.
import { useBosT } from './say.ts'
import { BosFrame } from '../core/frame.tsx'
import type { BosCommon } from '../core/types.ts'
import './lively.css'

export interface DaySwitchProps extends BosCommon {
  dark: boolean
  onDark: (dark: boolean) => void
  size?: 'sm' | 'md' | 'lg'
}
/** The sky is cut to the pill by its own box: cut by the button, a thumb would lose the wider area around it. */
const Sky = () => <span className="bos-day-sky" aria-hidden="true"><span className="bos-day-stars" aria-hidden="true" /><span className="bos-day-clouds" aria-hidden="true"><i /><i /><i /><i /></span><span className="bos-day-sun" aria-hidden="true"><i /><i /><i /></span></span>
/** The sky alone, for a row that is itself the switch: the account menu's. */
export function DaySky({ dark, size = 'sm' }: Pick<DaySwitchProps, 'dark' | 'size'>) { return <span className="bos-day" data-size={size} data-dark={dark || undefined} aria-hidden="true"><Sky /></span> }
export function DaySwitch({ dark, onDark, size = 'md', status, why, onRetry, readOnly, className }: DaySwitchProps) {
  const t = useBosT()
  return (
    <BosFrame inline status={status} why={why} onRetry={onRetry} label={t('day.label')} width={72}>{() => (
      <button type="button" role="switch" aria-checked={dark} aria-label={t('day.label')} title={t(dark ? 'day.toLight' : 'day.toDark')} disabled={readOnly} className={['bos-day', className].filter(Boolean).join(' ')} data-size={size} onClick={() => onDark(!dark)}>
        <Sky />
      </button>
    )}</BosFrame>
  )
}
