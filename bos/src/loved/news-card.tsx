// uihub: siso:bos-news-card
// Something the company wants read: a picture, a short title, who wrote it and when. The whole card opens it.
import type { ReactNode } from 'react'
import { BosFrame, Trunc } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { Face, Scene, type SceneName } from '../art/index.ts'
import './loved.css'

export interface NewsCardProps extends BosCommon {
  title: string
  lead?: string
  /** A picture's address, or one of the kit's own drawings by name, or anything drawn. */
  picture?: string
  scene?: SceneName
  art?: ReactNode
  tag?: string
  minutes?: number
  by?: string
  photo?: string
  /** Already written out. */
  date?: string
  unread?: boolean
  href?: string
  onOpen?: () => void
}

export function NewsCard({ title, lead, picture, scene, art, tag, minutes, by, photo, date, unread, href, onOpen, status, why, onRetry, className }: NewsCardProps) {
  const t = useBosT()
  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('news.label')} height={340}>{() => (
      <article className={['bos bos-news', className].filter(Boolean).join(' ')} data-opens={href || onOpen ? '' : undefined}>
        <div className="bos-news-art" aria-hidden="true">{picture ? <img src={picture} alt="" decoding="async" /> : art ?? <Scene name={scene ?? 'calm'} width={190} />}</div>
        <div className="bos-news-words">
          <p className="bos-news-top">{tag ? <span className="bos-news-tag">{tag}</span> : null}{minutes ? <span>{t('news.minutes', { count: minutes })}</span> : null}{unread ? <span className="bos-news-new">{t('news.new')}</span> : null}</p>
          <h3>{href ? <a href={href}>{title}</a> : onOpen ? <button type="button" onClick={onOpen}>{title}</button> : title}</h3>
          {lead ? <Trunc lines={2} className="bos-news-lead">{lead}</Trunc> : null}
          {by || date ? <footer>{by ? <><Face name={by} src={photo} size={26} /><Trunc>{by}</Trunc></> : null}{date ? <time>{date}</time> : null}</footer> : null}
        </div>
      </article>
    )}</BosFrame>
  )
}
