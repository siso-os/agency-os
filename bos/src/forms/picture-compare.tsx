// uihub: siso:bos-picture-compare
// Mantine CompareSlider (MIT). Keep both originals at the same scale and clip only the first.
import { useRef, useState, type ReactNode } from 'react'
import { ChevronsLeftRight } from 'lucide-react'
import { BosFrame } from '../core/frame.tsx'
import type { BosCommon } from '../core/types.ts'
import { useBosT } from './say.ts'
import './forms.css'

export interface PictureCompareProps extends BosCommon {
  before: ReactNode
  after: ReactNode
  beforeLabel?: string
  afterLabel?: string
  ratio?: number
  initial?: number
}
const limit = (n: number) => Number.isFinite(n) ? Math.round(Math.min(100, Math.max(0, n))) : 50
export function PictureCompare({ before, after, beforeLabel, afterLabel, ratio = 1.5, initial = 50, className, readOnly, ...frame }: PictureCompareProps) {
  const t = useBosT(), left = beforeLabel || t('compare.before'), right = afterLabel || t('compare.after')
  const [at, set] = useState(() => limit(initial)), active = useRef<number | null>(null)
  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    if (active.current !== e.pointerId) return
    const box = e.currentTarget.getBoundingClientRect()
    if (box.width) set(limit((e.clientX - box.left) * 100 / box.width))
  }
  const end = (e: React.PointerEvent<HTMLDivElement>) => {
    if (active.current === e.pointerId) active.current = null
  }
  return <BosFrame {...frame} label={t('compare.label')} height={240}>{() => (
    <div className={['bos-compare', className].filter(Boolean).join(' ')} style={{ aspectRatio: ratio, '--divider': at + '%' } as React.CSSProperties}
      role="slider" tabIndex={readOnly ? -1 : 0} aria-readonly={readOnly} aria-label={t('compare.label')}
      aria-valuenow={at} aria-valuemin={0} aria-valuemax={100} aria-valuetext={left + ' ' + at + '%, ' + right + ' ' + (100 - at) + '%'}
      onPointerDown={e => {
        if (readOnly || !e.isPrimary || e.button !== 0) return
        active.current = e.pointerId
        e.currentTarget.setPointerCapture(e.pointerId)
        move(e)
      }} onPointerMove={move} onPointerUp={e => { move(e); end(e) }} onPointerCancel={end} onLostPointerCapture={end}
      onDoubleClick={() => { if (!readOnly) set(50) }}
      onKeyDown={e => {
        if (readOnly || e.altKey || e.ctrlKey || e.metaKey) return
        const step = e.shiftKey ? 1 : 5
        const next = ({ Home: 0, End: 100, ArrowLeft: at - step, ArrowDown: at - step, ArrowUp: at + step, ArrowRight: at + step, Enter: 50 } as Record<string, number>)[e.key]
        if (next !== undefined) { e.preventDefault(); e.stopPropagation(); set(limit(next)) }
      }}>
      <div className="bos-compare-side">{after}</div>
      <div className="bos-compare-side" style={{ clipPath: 'inset(0 ' + (100 - at) + '% 0 0)' }}>{before}</div>
      <span hidden={!at}>{left}</span><span hidden={at === 100}>{right}</span>
      <i aria-hidden="true"><ChevronsLeftRight /></i>
    </div>
  )}</BosFrame>
}
