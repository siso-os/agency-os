// uihub: siso:bos-bento-card
// One thing worth showing, told in a sentence, with a real piece of it peeking out of the corner. Point at it and the piece
// comes up. Several of them in a BentoGrid make a front page, a tour of what is new, or an empty home.
import type { CSSProperties, ReactNode } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { BosFrame, Trunc } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import './loved.css'

export interface BentoCardProps extends BosCommon {
  /** The quiet line above. */
  about?: string
  /** One sentence. */
  title: string
  /** The piece that peeks out: any part of the kit, a picture, a drawing. It is for looking at, so it takes no clicks. */
  peek?: ReactNode
  /** Puts the piece in a small window with this name in its bar. */
  window?: string
  /** Where the piece stands: out of the lower corner, or across the foot. */
  place?: 'corner' | 'foot'
  /** The piece's own width in pixels, before it is cut by the card. */
  width?: number
  ground?: 'night' | 'soft' | 'plain' | 'colour'
  /** Room in a BentoGrid. */
  span?: 'one' | 'wide' | 'tall' | 'big'
  href?: string
  onOpen?: () => void
}

export function BentoCard({ about, title, peek, window: bar, place = 'corner', width = 420, ground = 'night', span = 'one', href, onOpen, status, why, onRetry, className }: BentoCardProps) {
  const t = useBosT()
  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('bento.label')} height={320}>{() => (
      <article className={['bos bos-bento', className].filter(Boolean).join(' ')} data-ground={ground} data-span={span} data-place={place} data-opens={href || onOpen ? '' : undefined} style={{ '--peek': `${width}px` } as CSSProperties}>
        <div className="bos-bento-words">
          {about ? <Trunc className="bos-bento-about">{about}</Trunc> : null}
          <h3 title={title}>{href ? <a href={href}>{title}</a> : onOpen ? <button type="button" onClick={onOpen}>{title}</button> : title}</h3>
          {href || onOpen ? <ArrowUpRight className="bos-bento-on" aria-hidden="true" /> : null}
        </div>
        {peek ? <div className="bos-bento-peek" inert aria-hidden="true">{bar ? <div className="bos-bento-window"><p><i /><i /><i /><span>{bar}</span></p><div>{peek}</div></div> : peek}</div> : null}
      </article>
    )}</BosFrame>
  )
}

/** The board the cards stand on: as many columns as fit, and a wide or tall card takes two. */
export function BentoGrid({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={['bos-bento-room', className].filter(Boolean).join(' ')}><div className="bos-bento-grid">{children}</div></div>
}
