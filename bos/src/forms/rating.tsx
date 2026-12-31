// uihub: siso:bos-rating
// Accessible star rating control with keyboard arrow stepping, hover preview, clear button, and read-only display.
import { useState, type KeyboardEvent } from 'react'
import { Star } from 'lucide-react'
import { formatNumber } from '@siso-blocks/ui'
import { BosFrame } from '../core/frame.tsx'
import type { BosCommon } from '../core/types.ts'
import { useBosT } from './say.ts'
import './forms.css'

export interface RatingProps extends BosCommon {
  value: number
  onChange?: (value: number) => void
  max?: number
  count?: number
  label?: string
}

export function Rating({
  value,
  onChange,
  max = 5,
  count,
  label,
  status,
  why,
  onRetry,
  readOnly,
  className,
}: RatingProps) {
  const t = useBosT()
  const [hover, setHover] = useState<number | null>(null)
  const clamped = Math.min(max, Math.max(0, Math.round(value)))
  const shown = hover ?? clamped

  const pick = (n: number) => {
    if (readOnly || !onChange) return
    onChange(n === clamped ? 0 : n)
  }

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    if (readOnly || !onChange) return
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); onChange(Math.min(max, i + 1)) }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); onChange(Math.max(0, i - 1)) }
    if (e.key === 'Home') { e.preventDefault(); onChange(1) }
    if (e.key === 'End') { e.preventDefault(); onChange(max) }
  }

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={label ?? t('rat.label')} inline width={160}>{() => (
      <div className={['bos bos-rat', className].filter(Boolean).join(' ')}>
        <div
          className="bos-rat-stars"
          role="radiogroup"
          aria-label={label ?? t('rat.label')}
          onMouseLeave={() => setHover(null)}
        >
          {Array.from({ length: max }, (_, idx) => {
            const n = idx + 1
            const on = n <= shown
            return (
              <button
                key={n}
                type="button"
                className="bos-rat-star"
                role="radio"
                aria-checked={clamped === n}
                aria-label={t('rat.value', { n: String(n), max: String(max) })}
                data-on={on}
                disabled={readOnly}
                onMouseEnter={() => !readOnly && setHover(n)}
                onClick={() => pick(n)}
                onKeyDown={(e) => onKeyDown(e, n)}
              >
                <Star size={20} fill={on ? 'currentColor' : 'none'} aria-hidden="true" />
              </button>
            )
          })}
        </div>
        <span className="bos-rat-meta">
          {clamped > 0 ? t('rat.value', { n: String(clamped), max: String(max) }) : t('rat.none')}
          {count != null ? ` ${t('rat.count', { n: formatNumber(count) })}` : ''}
        </span>
        {!readOnly && onChange && clamped > 0 ? (
          <button type="button" className="bos-tim-clear" onClick={() => onChange(0)}>{t('rat.clear')}</button>
        ) : null}
      </div>
    )}</BosFrame>
  )
}
