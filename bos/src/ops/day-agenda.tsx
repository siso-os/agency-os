// uihub: siso:bos-day-agenda
// One day's appointments (a showroom visit, an install, a warranty pick-up) in time order, with a line where now is
// and a mark on any that overlap. Who and where under each title; an empty day says so in one line.
import { Fragment, useMemo } from 'react'
import { MapPin, User } from 'lucide-react'
import { formatVnDate } from '@siso-blocks/ui'
import { BosFrame, MoreRow, Trunc, useWindow } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { localDateKey } from './guards.ts'
import './ops.css'

export interface AgendaEvent {
  id: string
  /** HH:mm, 24 hours. */
  start: string
  end: string
  title: string
  who?: string
  place?: string
}

export interface DayAgendaProps extends BosCommon {
  /** The day, yyyy-mm-dd (or ISO timestamp converted using timeZone). */
  date: string
  events: AgendaEvent[]
  /** HH:mm now, when the day is today: draws the now line. */
  now?: string
  /** Business IANA time zone (e.g. "Asia/Ho_Chi_Minh") for ISO date boundaries. */
  timeZone?: string
  onOpen?: (event: AgendaEvent) => void
}

const minutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return (Number.isFinite(h) ? h! : 0) * 60 + (Number.isFinite(m) ? m! : 0)
}

export function DayAgenda({ date, events, now, timeZone, onOpen, status, why, onRetry, className }: DayAgendaProps) {
  const t = useBosT()
  const dayKey = date.includes('T') ? (localDateKey(date, timeZone) || date.slice(0, 10)) : date
  const sorted = useMemo(() => [...events].sort((a, b) => minutes(a.start) - minutes(b.start) || minutes(a.end) - minutes(b.end)), [events])
  const overlaps = useMemo(() => {
    const out = new Set<string>()
    let latest: AgendaEvent | null = null
    for (const event of sorted) {
      if (latest && minutes(event.start) < minutes(latest.end)) { out.add(event.id); out.add(latest.id) }
      if (!latest || minutes(event.end) > minutes(latest.end)) latest = event
    }
    return out
  }, [sorted])
  const win = useWindow(sorted, 50)
  const effective = (status ?? 'ready') === 'ready' && !events.length ? 'empty' : status
  return (
    <BosFrame status={effective} why={why} onRetry={onRetry} label={t('agenda.label')} height={240}>
      {() => {
        const nowAt = now ? minutes(now) : null
        const nowIndex = nowAt == null ? -1 : win.shown.findIndex((event) => minutes(event.start) > nowAt)
        const nowLine = now ? <li className="bos-agenda-now" aria-label={t('agenda.now', { time: now })}><span className="bos-num">{t('agenda.now', { time: now })}</span></li> : null
        return (
          <div className={['bos bos-agenda', className].filter(Boolean).join(' ')}>
            <p className="bos-sub">{t('agenda.caption', { date: formatVnDate(dayKey) })} · {t('agenda.count', { count: events.length })}</p>
            <ol className="bos-list">
              {win.shown.map((event, index) => {
                const body = (
                  <>
                    <span className="bos-agenda-time bos-num">{event.start}–{event.end}</span>
                    <span className="bos-agenda-body">
                      <span className="bos-agenda-title"><Trunc>{event.title}</Trunc>
                        {overlaps.has(event.id) ? <span className="bos-chip" data-tone="warn">{t('agenda.overlap')}</span> : null}</span>
                      {event.who || event.place ? (
                        <span className="bos-agenda-meta bos-sub">
                          {event.who ? <span><User size={12} aria-hidden="true" /><span className="sr-only">{t('agenda.with', { who: '' })}</span><Trunc>{event.who}</Trunc></span> : null}
                          {event.place ? <span><MapPin size={12} aria-hidden="true" /><span className="sr-only">{t('agenda.at', { place: '' })}</span><Trunc>{event.place}</Trunc></span> : null}
                        </span>
                      ) : null}
                    </span>
                  </>
                )
                return (
                  <Fragment key={event.id}>
                    {index === nowIndex ? nowLine : null}
                    <li className="bos-agenda-row" data-past={nowAt != null && minutes(event.end) <= nowAt ? '' : undefined}>
                      {onOpen ? <button type="button" className="bos-row-btn" onClick={() => onOpen(event)}>{body}</button> : <div className="bos-row-btn" data-static="">{body}</div>}
                    </li>
                  </Fragment>
                )
              })}
              {nowAt != null && nowIndex === -1 && !win.hasMore ? nowLine : null}
            </ol>
            {win.hasMore ? <MoreRow shown={win.shown.length} total={win.total} step={win.step} onMore={win.showMore} /> : null}
          </div>
        )
      }}
    </BosFrame>
  )
}
