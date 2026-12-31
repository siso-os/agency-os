// uihub: siso:bos-figure-card
// One figure on a card of its own: what it is, how much, which way it went and against what, with its mark in the corner.
import type { ReactNode } from 'react'
import { TrendingDown, TrendingUp } from 'lucide-react'
import { BosFrame, Trunc, formatPct } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import './loved.css'

export interface FigureCardProps extends BosCommon {
  title: string
  /** Already written out. */
  value: string
  icon?: ReactNode
  /** `by` is a share: .201 is 20.1%. */
  change?: { by: number; text?: string; /** Going down is the good way: returns, waiting time. */ better?: 'up' | 'down' }
  /** One quiet line, when there is no change to tell. */
  note?: string
  href?: string
  onOpen?: () => void
}

export function FigureCard({ title, value, icon, change, note, href, onOpen, status, why, onRetry, className }: FigureCardProps) {
  const t = useBosT(), up = (change?.by ?? 0) > 0, good = !change?.by ? undefined : up === (change.better !== 'down')
  const name = <Trunc lines={2}>{title}</Trunc>
  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('fig.label')} height={124}>{() => (
      <article className={['bos bos-fig', className].filter(Boolean).join(' ')} data-opens={href || onOpen ? '' : undefined}>
        <div className="bos-fig-top">
          <h3>{href ? <a href={href}>{name}</a> : onOpen ? <button type="button" onClick={onOpen}>{name}</button> : name}</h3>
          {icon ? <span className="bos-fig-icon" aria-hidden="true">{icon}</span> : null}
        </div>
        <p className="bos-fig-value" data-long={value.length > 13 || undefined}>{value}</p>
        {change ? <p className="bos-fig-move"><span className="bos-fig-chip" data-good={good}>{change.by ? up ? <TrendingUp aria-hidden="true" /> : <TrendingDown aria-hidden="true" /> : null}{formatPct(change.by, 1, true)}</span>{change.text ? <Trunc>{change.text}</Trunc> : null}</p>
          : note ? <p className="bos-fig-move"><Trunc>{note}</Trunc></p> : null}
      </article>
    )}</BosFrame>
  )
}
