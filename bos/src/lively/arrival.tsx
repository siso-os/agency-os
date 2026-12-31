// uihub: siso:bos-arrival
// When something gets there: the time in large, how long that is, and it moving along its way past the stops. Late, it says
// by how much; there, it says when. What a customer wants to know, and the front desk too.
import type { ReactNode } from 'react'
import { Check, MapPin, Truck } from 'lucide-react'
import { useLocale } from '@siso-blocks/ui'
import { BosFrame, Trunc } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { Face } from '../art/index.ts'
import { formatClock } from '../together/shared.tsx'
import './lively.css'

export interface ArrivalProps extends BosCommon {
  /** What is on its way. */
  title: string
  left: string | Date
  /** When it should get there. */
  due: string | Date
  /** When it was promised, if that is another time. */
  promised?: string | Date
  arrived?: string | Date
  now?: Date
  /** Whose clock: "Asia/Ho_Chi_Minh". Leave it out for the reader's own. */
  timeZone?: string
  from?: string
  to?: string
  stops?: { id: string; label: string; done?: boolean }[]
  who?: { name: string; photo?: string; line?: string }
  /** A call, a message, the map. */
  actions?: { id: string; label: string; icon: ReactNode; href?: string; onPick?: () => void }[]
  icon?: ReactNode
}
const at = (when: string | Date) => new Date(when).getTime()
/** How far along it is and how many minutes are left, never past either end. */
export function wayGone(left: number, due: number, now: number): { share: number; minutes: number } {
  const whole = due - left
  return { share: !(whole > 0) ? (now >= due ? 1 : 0) : Math.min(1, Math.max(0, (now - left) / whole)), minutes: Math.max(0, Math.ceil((due - now) / 60_000)) }
}
export function Arrival({ title, left, due, promised, arrived, now = new Date(), timeZone, from, to, stops = [], who, actions = [], icon, status, why, onRetry, readOnly, className }: ArrivalProps) {
  const t = useBosT(); useLocale()
  const there = arrived !== undefined, way = wayGone(at(left), at(due), now.getTime()), share = there ? 1 : Math.min(way.share, .96), late = Math.round(((there ? at(arrived) : Math.max(at(due), now.getTime())) - at(promised ?? due)) / 60_000)
  const long = (minutes: number) => (minutes >= 60 ? t('arr.hours', { hours: Math.floor(minutes / 60), minutes: String(minutes % 60).padStart(2, '0') }) : t('arr.minutes', { count: minutes }))
  const seen = stops.slice(0, 12)
  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('arr.label')} height={220}>{() => (
      <article className={['bos bos-arr', className].filter(Boolean).join(' ')} data-there={there || undefined} data-late={late > 0 || undefined}>
        <header><h3><Trunc>{title}</Trunc></h3>{late > 0 ? <span className="bos-arr-chip" data-tone={there ? 'quiet' : 'warn'}>{t('arr.late', { time: long(late) })}</span> : <span className="bos-arr-chip" data-tone="ok">{t(there ? 'arr.there' : 'arr.onTime')}</span>}</header>
        <p className="bos-arr-time"><b>{formatClock(there ? arrived : due, timeZone)}</b><span>{there ? t('arr.arrived') : way.minutes ? t('arr.left', { time: long(way.minutes) }) : t('arr.anyMoment')}</span></p>
        <div className="bos-arr-way" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)} aria-label={title}>
          <span className="bos-arr-track"><i style={{ transform: `scaleX(${share})` }} />{seen.map((stop, i) => <em key={stop.id} data-done={there || stop.done || (stop.done === undefined && share >= (i + 1) / (seen.length + 1)) || undefined} title={stop.label} style={{ insetInlineStart: `${((i + 1) / (seen.length + 1)) * 100}%` }} />)}</span>
          <span className="bos-arr-carrier" style={{ insetInlineStart: `${share * 100}%` }}>{there ? <Check aria-hidden="true" /> : icon ?? <Truck aria-hidden="true" />}</span>
        </div>
        {from || to ? <p className="bos-arr-ends"><Trunc>{from ?? ''}</Trunc><span><MapPin aria-hidden="true" /><Trunc>{to ?? ''}</Trunc></span></p> : null}
        {who || (actions.length && !readOnly) ? <footer>{who ? <><Face name={who.name} src={who.photo} size={38} /><span className="bos-arr-who"><Trunc>{who.name}</Trunc>{who.line ? <Trunc>{who.line}</Trunc> : null}</span></> : null}
          {readOnly ? null : <span className="bos-arr-keys">{actions.slice(0, 3).map((one) => one.href ? <a key={one.id} href={one.href} aria-label={one.label} title={one.label} onClick={one.onPick}>{one.icon}</a> : <button key={one.id} type="button" aria-label={one.label} title={one.label} onClick={one.onPick}>{one.icon}</button>)}</span>}</footer> : null}
      </article>
    )}</BosFrame>
  )
}
