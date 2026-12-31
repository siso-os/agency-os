// uihub: siso:bos-celebrate
// The moment something is reached: the emblem, what it is for, what it gave, a handful of paper, and one button to carry on.
// Put it in a dialog the person's own action opened, never on a page they came to read. Without motion it stands still.
import type { ReactNode } from 'react'
import { Button, formatNumber } from '@siso-blocks/ui'
import { BosFrame } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { Confetti, Emblem, type EmblemProps } from '../art/index.ts'
import './game.css'

export interface CelebrateProps extends BosCommon {
  title: string
  /** What it is for: "Finish fifty". */
  text?: string
  emblem: Pick<EmblemProps, 'shape' | 'mark' | 'tone' | 'tier'>
  /** Points it gave. */
  points?: number
  /** More that came with it, one line each: "Level 6", "A day off". */
  gains?: ReactNode[]
  onGo?: () => void
  /** Opens the page with all of them. */
  onMore?: () => void
}

export function Celebrate({ title, text, emblem, points, gains = [], onGo, onMore, status, why, onRetry, readOnly, className }: CelebrateProps) {
  const t = useBosT()
  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('win.label')} height={340}>{() => (
      <div className={['bos bos-win', className].filter(Boolean).join(' ')} role="status">
        <Confetti seed={title.length * 37 + 11} />
        <span className="bos-win-emblem"><i aria-hidden="true" /><Emblem {...emblem} size={148} /></span>
        <h2>{title}</h2>
        {text ? <p>{text}</p> : null}
        {points || gains.length ? <ul>{points ? <li data-points="">+{formatNumber(points)}</li> : null}{gains.slice(0, 5).map((g, i) => <li key={i}>{g}</li>)}</ul> : null}
        {readOnly || (!onGo && !onMore) ? null : <div className="bos-win-end">{onMore ? <Button variant="ghost" onClick={onMore}>{t('win.more')}</Button> : null}{onGo ? <Button onClick={onGo}>{t('win.go')}</Button> : null}</div>}
      </div>
    )}</BosFrame>
  )
}
