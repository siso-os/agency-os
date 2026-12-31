// uihub: siso:bos-kudos-list
// Thank-yous between people, each with why. Saying it is one button; what is said stays, and counts as a small good deed.
import { Heart } from 'lucide-react'
import { Button } from '@siso-blocks/ui'
import { BosFrame, MoreRow, useWindow } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { Emblem, Face, type GlyphName } from '../art/index.ts'
import { shortDay } from './look.ts'
import './game.css'

export interface Kudos { id: string; from: string; to: string; /** Their photos. */ fromSrc?: string; toSrc?: string; text: string; /** "2026-12-23". */ day: string; mark?: GlyphName }
export interface KudosListProps extends BosCommon {
  /** Newest first. */
  items: Kudos[]
  today?: string
  onSay?: () => void
}
const TONES = ['ruby', 'violet', 'action', 'ok', 'info'] as const

export function KudosList({ items, today, onSay, status, why, onRetry, readOnly, className }: KudosListProps) {
  const t = useBosT(), { shown, total, step, showMore, hasMore } = useWindow(items, 20)
  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('kudos.label')} height={200}>{() => (
      <div className={['bos bos-kudos', className].filter(Boolean).join(' ')}>
        {items.length ? null : <div className="bos-kudos-first"><Emblem shape="seal" mark="heart" tone="ruby" size={56} /><p>{t('kudos.first')}</p></div>}
        <ul>{shown.map((k) => (
          <li key={k.id}>
            <span className="bos-kudos-faces" aria-hidden="true"><Face name={k.from} src={k.fromSrc} size={30} /><Face name={k.to} src={k.toSrc} size={30} /></span>
            <div><p>{t('kudos.to', { from: k.from, to: k.to })} <time dateTime={k.day}>{shortDay(k.day, today)}</time></p><blockquote>{k.text}</blockquote></div>
            <Emblem shape="seal" mark={k.mark ?? 'heart'} tone={TONES[(k.mark ?? 'heart').length % TONES.length]} size={40} />
          </li>
        ))}</ul>
        {hasMore ? <MoreRow shown={shown.length} total={total} step={step} onMore={showMore} /> : null}
        {onSay && !readOnly ? <Button size="sm" variant="outline" onClick={onSay}><Heart aria-hidden="true" />{t('kudos.say')}</Button> : null}
      </div>
    )}</BosFrame>
  )
}
