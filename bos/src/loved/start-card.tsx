// uihub: siso:bos-start-card
// The pocket version of the whole system, for a phone or a corner of the home page: look for anything, the four things done
// most as large keys, what just happened, and the ways on.
import type { ReactNode } from 'react'
import { ChevronRight, Search } from 'lucide-react'
import { Kbd } from '@siso-blocks/ui'
import { BosFrame, MoreRow, Trunc, useWindow } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { Face } from '../art/index.ts'
import './loved.css'

export interface StartRecent { id: string; title: string; note?: string; /** A person's name draws their face; anything else brings its icon. */ who?: string; photo?: string; icon?: ReactNode; value?: string; tone?: 'ok' | 'crit' | 'warn' | 'info'; href?: string; onOpen?: () => void }
export interface StartCardProps extends BosCommon {
  onSearch?: () => void
  searchHint?: string
  keys: { id: string; label: string; icon: ReactNode; note?: string; onPick: () => void }[]
  recentTitle?: string
  recent?: StartRecent[]
  linksTitle?: string
  links?: { id: string; label: string; note?: string; icon?: ReactNode; tag?: string; href?: string; onOpen?: () => void }[]
}

const Line = ({ href, onOpen, children }: { href?: string; onOpen?: () => void; children: ReactNode }) => (href ? <a className="bos-start-line" href={href}>{children}</a> : onOpen ? <button type="button" className="bos-start-line" onClick={onOpen}>{children}</button> : <div className="bos-start-line">{children}</div>)

export function StartCard({ onSearch, searchHint, keys, recentTitle, recent = [], linksTitle, links = [], status, why, onRetry, readOnly, className }: StartCardProps) {
  const t = useBosT(), { shown, total, step, showMore, hasMore } = useWindow(recent, 5)
  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('start.label')} height={420}>{() => (
      <section className={['bos bos-start', className].filter(Boolean).join(' ')} aria-label={t('start.label')}>
        {onSearch ? <button type="button" className="bos-start-search" onClick={onSearch}><Search aria-hidden="true" /><span>{searchHint ?? t('start.search')}</span><Kbd>⌘K</Kbd></button> : null}
        {keys.length && !readOnly ? <div className="bos-start-keys">{keys.slice(0, 4).map((key) => <button key={key.id} type="button" onClick={key.onPick}><span aria-hidden="true">{key.icon}</span><Trunc lines={2} className="bos-start-key">{key.label}</Trunc>{key.note ? <small>{key.note}</small> : null}</button>)}</div> : null}
        {recent.length ? <div className="bos-start-group"><h3>{recentTitle ?? t('start.recent')}</h3><ul>{shown.map((row) => (
          <li key={row.id}><Line href={row.href} onOpen={row.onOpen}>{row.who ? <Face name={row.who} src={row.photo} size={34} /> : <span className="bos-start-icon" data-tone={row.tone} aria-hidden="true">{row.icon}</span>}<span className="bos-start-words"><Trunc>{row.title}</Trunc>{row.note ? <Trunc className="bos-start-note">{row.note}</Trunc> : null}</span>{row.value ? <b className="bos-start-value" data-tone={row.tone}>{row.value}</b> : null}</Line></li>
        ))}</ul>{hasMore ? <MoreRow shown={shown.length} total={total} step={step} onMore={showMore} /> : null}</div> : null}
        {links.length ? <div className="bos-start-group"><h3>{linksTitle ?? t('start.links')}</h3><ul>{links.slice(0, 12).map((link) => (
          <li key={link.id}><Line href={link.href} onOpen={link.onOpen}><span className="bos-start-icon" aria-hidden="true">{link.icon}</span><span className="bos-start-words"><Trunc>{link.label}</Trunc>{link.note ? <Trunc className="bos-start-note">{link.note}</Trunc> : null}</span>{link.tag ? <span className="bos-me-tag">{link.tag}</span> : null}{link.href || link.onOpen ? <ChevronRight className="bos-start-on" aria-hidden="true" /> : null}</Line></li>
        ))}</ul></div> : null}
      </section>
    )}</BosFrame>
  )
}
