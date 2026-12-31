// uihub: siso:bos-figure-row
// The few numbers that decide the day, in one band instead of four boxes. Under each stands the bar it is a part of (4 of
// 11 bikes out), so a number is read against something. A figure opens the list it counts.
import type { ReactNode } from 'react'
import { formatNumber } from '@siso-blocks/ui'
import { BosFrame, Trunc } from '../core/frame.tsx'
import type { BosCommon } from '../core/types.ts'
import { useBosT } from './say.ts'
import './pages.css'

export interface FigureCell {
  id: string
  label: string
  /** Ready to read: "5.2m ₫", "4". */
  value: string
  icon?: ReactNode
  /** What the bar measures: this many of that many. */
  part?: { of: number; have: number }
  /** Under the bar: "of 11 bikes". */
  note?: string
  tone?: 'plain' | 'crit' | 'warn' | 'ok'
  href?: string
}
export interface FigureRowProps extends BosCommon {
  /** Two to five. */
  figures: FigureCell[]
}

export function FigureRow({ figures, status, why, onRetry, className }: FigureRowProps) {
  const t = useBosT()
  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('figures.label')} height={112}>{() => (
      <ul className={['bos bos-figures', className].filter(Boolean).join(' ')} data-many={figures.length > 4 || undefined}>{figures.slice(0, 8).map((figure) => {
        const share = figure.part && figure.part.of > 0 ? Math.min(1, Math.max(0, figure.part.have / figure.part.of)) : null
        const inside = <>
          <span className="bos-figure-top">{figure.icon ? <span className="bos-figure-icon" aria-hidden="true">{figure.icon}</span> : null}<Trunc>{figure.label}</Trunc></span>
          <b className="bos-figure-value">{figure.value}</b>
          {share !== null ? <span className="bos-figure-bar" role="img" aria-label={t('figures.share', { have: formatNumber(figure.part!.have), of: formatNumber(figure.part!.of) })}><i style={{ inlineSize: `${share * 100}%` }} /></span> : <span className="bos-figure-bar" data-none="" aria-hidden="true" />}
          <small>{figure.note ?? ' '}</small>
        </>
        return <li key={figure.id} data-figure={figure.id} data-tone={figure.tone ?? 'plain'}>{figure.href ? <a href={figure.href}>{inside}</a> : <div>{inside}</div>}</li>
      })}</ul>
    )}</BosFrame>
  )
}
