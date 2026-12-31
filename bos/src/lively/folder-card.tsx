// uihub: siso:bos-folder-card
// A folder you can see into: its papers or pictures stand up out of it, and rise when you point at it.
import type { CSSProperties, ReactNode } from 'react'
import { FileText } from 'lucide-react'
import { formatNumber } from '@siso-blocks/ui'
import { BosFrame, Trunc } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import './lively.css'

export interface FolderCardProps extends BosCommon {
  name: string
  count?: number
  /** Up to three stand out of it: a picture's address, or a file's name. */
  inside?: { id: string; picture?: string; label?: string; icon?: ReactNode }[]
  note?: string
  tone?: 'colour' | 'warm' | 'green' | 'grey'
  /** On its front: what kind of folder. */
  icon?: ReactNode
  href?: string
  onOpen?: () => void
}
export function FolderCard({ name, count, inside = [], note, tone = 'colour', icon, href, onOpen, status, why, onRetry, className }: FolderCardProps) {
  const t = useBosT(), papers = inside.slice(0, 3), words = [count === undefined ? '' : t('fold.count', { count: formatNumber(count) }), note].filter(Boolean).join(' · ')
  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('fold.label')} height={190}>{() => (
      <article className={['bos bos-folder', className].filter(Boolean).join(' ')} data-tone={tone} data-opens={href || onOpen ? '' : undefined}>
        <div className="bos-folder-art" aria-hidden="true">
          <span className="bos-folder-back" />
          {papers.map((paper, i) => <span key={paper.id} className="bos-folder-paper" style={{ '--turn': i - (papers.length - 1) / 2 } as CSSProperties}>{paper.picture ? <img src={paper.picture} alt="" decoding="async" /> : <><span>{paper.icon ?? <FileText />}</span>{paper.label ? <small>{paper.label}</small> : null}<i /><i /><i /></>}</span>)}
          <span className="bos-folder-front">{icon}</span>
        </div>
        <h3>{href ? <a href={href}><Trunc lines={2}>{name}</Trunc></a> : onOpen ? <button type="button" onClick={onOpen}><Trunc lines={2}>{name}</Trunc></button> : <Trunc lines={2}>{name}</Trunc>}</h3>
        {words ? <p><Trunc>{words}</Trunc></p> : null}
      </article>
    )}</BosFrame>
  )
}
