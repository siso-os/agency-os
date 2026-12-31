// uihub: siso:bos-list-card
// A short list on a card of its own: newest customers, what was sold, who is in. A face or an icon, two lines, how it
// stands at the end, and one way on to the whole list.
import type { ReactNode } from 'react'
import { BosFrame, Trunc } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { Face } from '../art/index.ts'
import './loved.css'

export interface ListCardRow { id: string; title: string; line?: string; /** A person's name draws their face; anything else brings its icon or picture. */ who?: string; photo?: string; icon?: ReactNode; /** How it stands. */ mark?: { text: string; tone?: 'ok' | 'crit' | 'warn' | 'info' | 'quiet' }; /** Already written out. */ value?: string; href?: string; onOpen?: () => void }
export interface ListCardProps extends BosCommon {
  title: string
  rows: ListCardRow[]
  /** How many stand on the card. The rest are on the page the foot leads to. */
  show?: number
  tool?: { label: string; icon: ReactNode; onPick: () => void }
  foot?: { label: string; href?: string; onPick?: () => void }
}

export function ListCard({ title, rows, show = 5, tool, foot, status, why, onRetry, readOnly, className }: ListCardProps) {
  const t = useBosT()
  return (
    <section className={['bos bos-short', className].filter(Boolean).join(' ')} aria-label={title}>
      <header><h3><Trunc>{title}</Trunc></h3>{tool && !readOnly ? <button type="button" className="bos-short-tool" aria-label={tool.label} title={tool.label} onClick={tool.onPick}>{tool.icon}</button> : null}</header>
      <BosFrame status={status ?? (rows.length ? 'ready' : 'empty')} why={why} onRetry={onRetry} label={t('list.label')} height={show * 56}>{() => (
        <ul>{rows.slice(0, show).map((row) => {
          const inner = <>
            {row.who ? <Face name={row.who} src={row.photo} size={34} /> : row.icon ? <span className="bos-start-icon" data-tone={row.mark?.tone === 'quiet' ? undefined : row.mark?.tone} aria-hidden="true">{row.icon}</span> : null}
            <span className="bos-start-words"><Trunc>{row.title}</Trunc>{row.line ? <Trunc className="bos-start-note">{row.line}</Trunc> : null}</span>
            {row.value ? <b className="bos-start-value">{row.value}</b> : null}
            {row.mark ? <span className="bos-short-mark" data-tone={row.mark.tone ?? 'quiet'}>{row.mark.text}</span> : null}
          </>
          return <li key={row.id}>{row.href ? <a className="bos-start-line" href={row.href}>{inner}</a> : row.onOpen ? <button type="button" className="bos-start-line" onClick={row.onOpen}>{inner}</button> : <div className="bos-start-line">{inner}</div>}</li>
        })}</ul>
      )}</BosFrame>
      {foot ? <footer>{foot.href ? <a href={foot.href}>{foot.label}</a> : <button type="button" onClick={foot.onPick}>{foot.label}</button>}</footer> : null}
    </section>
  )
}
