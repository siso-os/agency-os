// uihub: siso:bos-profile-page
// A person at work, whole page: a calm drawn cover (or custom image), a big overlapping Face, name/role/team/place,
// a live DaylightStrip beside their local clock, reach actions, then what they are working on now, numbers as bars,
// Emblem badges, skills, reporting line, and a Timeline of recent activity. Own page gets Edit in place.
import { useMemo } from 'react'
import { useBrief } from '../hooks/time.ts'
import { Building2, Calendar, Check, Clock3, Copy, ExternalLink, Link2, Mail, MapPin, MessageSquare, Pencil, Phone } from 'lucide-react'
import { Button, Timeline, formatNumber, getLocale, intlLocale, type TimelineItem } from '@siso-blocks/ui'
import { Emblem, Face, Scene } from '../art/index.ts'
import { BosFrame, MoreRow, Trunc, useWindow } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { clamp01, formatHourRange, isWithinHours, localClockIn, safeHref, whenText, type PersonPresence, type ProfilePerson, type WorkingHours } from './model.ts'
import './profile.css'

export interface ProfilePageProps extends BosCommon {
  person: ProfilePerson
  /** Optional cover node (e.g. a Backdrop, picture, or image URL); overrides person.cover. */
  cover?: React.ReactNode
  /** Fixed reference time for deterministic rendering (defaults to now). */
  now?: Date
  /** Shows the Edit profile button when set and not readOnly. */
  onEdit?: () => void
  onMessage?: () => void
  onEmail?: () => void
  onCall?: () => void
  /** Optional inline editor rendered in place when editing (e.g. EditProfile). */
  editing?: boolean
  editContent?: React.ReactNode
}

const PRESENCE_KEYS = { online: 'prof.online', away: 'prof.away', off: 'prof.off' } as const

export function PresenceLabel({ presence, compact }: { presence: PersonPresence; compact?: boolean }) {
  const t = useBosT()
  const word = t(PRESENCE_KEYS[presence])
  return (
    <span className="bos-p-presence" data-presence={presence}>
      <span className="bos-p-dot" aria-hidden="true" />
      <span className={compact ? 'sr-only' : undefined}>{word}</span>
    </span>
  )
}

export function DaylightStrip({ timeZone, hours, now, compact }: { timeZone?: string; hours?: WorkingHours; now: Date; compact?: boolean }) {
  const t = useBosT()
  const local = useMemo(() => localClockIn(timeZone, now), [timeZone, now])
  if (!local) return <span className="bos-daylight-text">{t('prof.unknown')}</span>
  const inWork = isWithinHours(hours, local.hour)
  const startPct = hours ? (hours.start / 24) * 100 : 37.5
  const widthPct = hours ? (((hours.end - hours.start + 24) % 24 || 24) / 24) * 100 : 37.5
  const nowPct = (local.hour / 24) * 100
  const range = formatHourRange(hours)
  const wraps = hours ? hours.start > hours.end : false
  return (
    <div className="bos-daylight" aria-label={t('prof.daylight', { range, clock: local.clock })}>
      {!compact ? (
        <span className="bos-daylight-track" aria-hidden="true">
          <span className="bos-daylight-sun" style={{ insetInlineStart: '25%', inlineSize: '50%' }} />
          <span className="bos-daylight-ticks"><i /><i /><i /></span>
          {wraps ? (
            <>
              <span className="bos-daylight-work" data-in={inWork === true || undefined} style={{ insetInlineStart: `${startPct}%`, inlineSize: `${100 - startPct}%` }} />
              <span className="bos-daylight-work" data-in={inWork === true || undefined} style={{ insetInlineStart: '0%', inlineSize: `${(hours!.end / 24) * 100}%` }} />
            </>
          ) : (
            <span className="bos-daylight-work" data-in={inWork === true || undefined} style={{ insetInlineStart: `${startPct}%`, inlineSize: `${widthPct}%` }} />
          )}
          <span className="bos-daylight-now" data-in={inWork === true || undefined} style={{ insetInlineStart: `${nowPct}%` }} />
        </span>
      ) : null}
      <span className="bos-daylight-text">
        <Clock3 size={13} aria-hidden="true" />
        <b>{local.clock}</b>
        {local.offset ? <span>{local.offset}</span> : null}
        {inWork !== null ? <span>· {t(inWork ? 'prof.workingNow' : 'prof.offHours')}</span> : null}
      </span>
    </div>
  )
}

export function ProfilePage({ person, cover: coverProp, now: nowProp, onEdit, onMessage, onEmail, onCall, editing, editContent, status, why, onRetry, readOnly, className }: ProfilePageProps) {
  const t = useBosT()
  const [copied, setCopied] = useBrief<boolean>(false, 1800)
  const now = useMemo(() => nowProp ?? new Date(), [nowProp])
  const reports = person.reports ?? []
  const reportWin = useWindow(reports, 6)
  const activity = person.activity ?? []
  const activityWin = useWindow(activity, 8)
  const metrics = person.metrics ?? []
  const badges = person.badges ?? []
  const skills = person.skills ?? []
  const links = (person.links ?? []).map((link) => ({ ...link, safe: safeHref(link.href) })).filter((l) => l.safe)
  const hasSide = Boolean(badges.length || skills.length || person.manager || reports.length)
  const earnedCount = badges.filter((b) => !b.locked).length
  const maxMetric = useMemo(() => Math.max(1, ...metrics.map((m) => m.max ?? (m.value != null && m.value > 0 ? m.value : 0))), [metrics])
  const timelineItems: TimelineItem[] = activityWin.shown.map((item) => ({
    id: item.id,
    tone: item.tone ?? 'quiet',
    title: item.title,
    detail: item.detail,
    aside: item.at ? <span className="bos-prof-sec-meta">{whenText(item.at, now)}</span> : undefined,
  }))
  const joinedText = useMemo(() => {
    if (!person.joinedAt) return null
    const d = new Date(person.joinedAt)
    if (Number.isNaN(d.getTime())) return person.joinedAt
    return new Intl.DateTimeFormat(intlLocale(getLocale()), { month: 'short', year: 'numeric' }).format(d)
  }, [person.joinedAt])

  const copyEmail = () => {
    if (!person.email) return
    void navigator.clipboard?.writeText(person.email).then(() => {
      setCopied(true)
    })
  }

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('prof.label')} height={520}>
      {() => {
        if (editing && editContent && !readOnly) {
          return <div className={['bos', className].filter(Boolean).join(' ')}>{editContent}</div>
        }
        const activeCover = coverProp ?? person.cover
        return (
          <article className={['bos bos-prof', className].filter(Boolean).join(' ')} aria-label={person.name}>
            <div className="bos-prof-cover" data-custom={activeCover ? '' : undefined}>
              {typeof activeCover === 'string' ? (
                <img className="bos-prof-cover-img" src={activeCover} alt={t('prof.coverAlt', { name: person.name })} />
              ) : activeCover ? (
                <div className="bos-prof-cover-node">{activeCover}</div>
              ) : (
                <>
                  <div className="bos-prof-cover-mesh" aria-hidden="true" />
                  <div className="bos-prof-cover-lines" aria-hidden="true" />
                  <div className="bos-prof-cover-art" aria-hidden="true">
                    <Scene name={person.coverScene ?? 'calm'} width={260} />
                  </div>
                </>
              )}
            </div>

            <header className="bos-prof-head">
              <div className="bos-prof-top">
                <div className="bos-prof-who">
                  <span className="bos-prof-face">
                    <Face name={person.name} src={person.avatar} size={96} />
                  </span>
                  <div className="bos-prof-titles">
                    <div className="bos-prof-name-row">
                      <h1 className="bos-prof-name" dir="auto">{person.name}</h1>
                      {person.pronouns ? <span className="bos-prof-pronouns" dir="auto">({person.pronouns})</span> : null}
                      {person.presence ? <PresenceLabel presence={person.presence} /> : null}
                    </div>
                    {person.spokenName ? <p className="bos-prof-spoken" dir="auto">{t('prof.spoken', { name: person.spokenName })}</p> : null}
                    <div className="bos-prof-meta">
                      <span className="bos-prof-meta-item bos-prof-meta-role" dir="auto">{person.role}</span>
                      <span className="bos-prof-meta-item" dir="auto"><Building2 aria-hidden="true" />{person.team}</span>
                      {person.place ? <span className="bos-prof-meta-item" dir="auto"><MapPin aria-hidden="true" />{person.place}</span> : null}
                      {joinedText ? <span className="bos-prof-meta-item"><Calendar aria-hidden="true" />{t('prof.joined', { date: joinedText })}</span> : null}
                    </div>
                  </div>
                </div>

                {!readOnly && (onEdit || onMessage || onEmail || onCall) ? (
                  <div className="bos-prof-actions">
                    {onMessage ? <Button size="sm" onClick={onMessage}><MessageSquare aria-hidden="true" />{t('prof.message')}</Button> : null}
                    {onEmail ? <Button size="sm" variant="outline" onClick={onEmail}><Mail aria-hidden="true" />{t('prof.email')}</Button> : null}
                    {onCall ? <Button size="sm" variant="outline" onClick={onCall}><Phone aria-hidden="true" />{t('prof.call')}</Button> : null}
                    {onEdit ? <Button size="sm" variant={onMessage ? 'outline' : 'default'} onClick={onEdit}><Pencil aria-hidden="true" />{t('prof.edit')}</Button> : null}
                  </div>
                ) : null}
              </div>

              {(person.timeZone || person.email || person.phone || person.handle) ? (
                <div className="bos-prof-clock-band">
                  {person.timeZone ? <DaylightStrip timeZone={person.timeZone} hours={person.hours} now={now} /> : <span />}
                  <div className="bos-prof-contact-inline" aria-label={t('prof.contact')}>
                    {person.handle ? <span>@{person.handle}</span> : null}
                    {person.email ? (
                      <button type="button" onClick={copyEmail} title={t('prof.copyEmail')}>
                        {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
                        <span dir="auto">{copied ? t('prof.copied') : person.email}</span>
                      </button>
                    ) : null}
                    {person.phone ? <a href={`tel:${person.phone}`}><Phone aria-hidden="true" />{person.phone}</a> : null}
                  </div>
                </div>
              ) : null}
            </header>

            <div className="bos-prof-body" data-one={!hasSide || undefined}>
              <div className="bos-prof-main">
                {person.now ? (
                  <section className="bos-prof-sec" aria-label={t('prof.now')}>
                    <div className="bos-prof-sec-head">
                      <h2 className="bos-prof-sec-title">{t('prof.now')}</h2>
                      {person.now.progress != null ? <span className="bos-prof-now-pct">{Math.round(clamp01(person.now.progress) * 100)}%</span> : null}
                    </div>
                    <div className="bos-prof-now">
                      <div className="bos-prof-now-head">
                        <span className="bos-prof-now-title" dir="auto">{person.now.title}</span>
                      </div>
                      {person.now.progress != null ? (
                        <div className="bos-bar" role="progressbar" aria-valuenow={Math.round(clamp01(person.now.progress) * 100)} aria-valuemin={0} aria-valuemax={100}>
                          <span style={{ inlineSize: `${clamp01(person.now.progress) * 100}%` }} />
                        </div>
                      ) : null}
                      {person.now.note ? <p className="bos-prof-now-note" dir="auto">{person.now.note}</p> : null}
                    </div>
                  </section>
                ) : null}

                {metrics.length ? (
                  <section className="bos-prof-sec" aria-label={t('prof.numbers')}>
                    <h2 className="bos-prof-sec-title">{t('prof.numbers')}</h2>
                    <ul className="bos-prof-bars">
                      {metrics.map((m) => {
                        const denom = m.max ?? maxMetric
                        const pct = m.value != null && denom > 0 ? clamp01(m.value / denom) * 100 : 0
                        const shown = m.display ?? (m.value != null ? formatNumber(m.value) : t('prof.unknown'))
                        return (
                          <li key={m.id} className="bos-prof-bar-row">
                            <div className="bos-prof-bar-head">
                              <span className="bos-prof-bar-label" dir="auto">{m.label}</span>
                              <span className="bos-prof-bar-val">{shown}</span>
                            </div>
                            <div className="bos-prof-bar-track" aria-hidden="true">
                              <span className="bos-prof-bar-fill" data-tone={m.tone} style={{ inlineSize: `${m.value != null ? pct : 0}%` }} />
                            </div>
                          </li>
                        )
                      })}
                    </ul>
                  </section>
                ) : null}

                <section className="bos-prof-sec" aria-label={t('prof.activity')}>
                  <h2 className="bos-prof-sec-title">{t('prof.activity')}</h2>
                  {activity.length ? (
                    <>
                      <Timeline items={timelineItems} label={t('prof.activity')} />
                      {activityWin.hasMore ? <MoreRow shown={activityWin.shown.length} total={activityWin.total} step={activityWin.step} onMore={activityWin.showMore} /> : null}
                    </>
                  ) : (
                    <p className="bos-prof-empty-note">{t('prof.noActivity')}</p>
                  )}
                </section>

                {(person.about || links.length) ? (
                  <section className="bos-prof-sec" aria-label={t('prof.about')}>
                    <h2 className="bos-prof-sec-title">{t('prof.about')}</h2>
                    {person.about ? <p className="bos-prof-about" dir="auto">{person.about}</p> : null}
                    {links.length ? (
                      <ul className="bos-prof-links" aria-label={t('prof.links')}>
                        {links.map((link) => (
                          <li key={link.id}>
                            <a href={link.safe} target="_blank" rel="noreferrer">
                              <Link2 aria-hidden="true" />
                              <span dir="auto">{link.label}</span>
                              <ExternalLink aria-hidden="true" />
                            </a>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </section>
                ) : null}
              </div>

              {hasSide ? <aside className="bos-prof-side">
                {badges.length ? (
                  <section className="bos-prof-sec" aria-label={t('prof.badges')}>
                    <div className="bos-prof-sec-head">
                      <h2 className="bos-prof-sec-title">{t('prof.badges')}</h2>
                      <span className="bos-prof-sec-meta">{t('prof.badgeCount', { earned: formatNumber(earnedCount), total: formatNumber(badges.length) })}</span>
                    </div>
                    <ul className="bos-prof-badges">
                      {badges.map((b) => (
                        <li key={b.id} data-earned={!b.locked || undefined} title={b.note ?? b.name}>
                          <Emblem shape={b.shape ?? 'hex'} mark={b.mark ?? 'star'} tone={b.tone ?? 'action'} tier={b.tier ?? 1} locked={b.locked} progress={b.progress} size={50} label={b.name} />
                          <span dir="auto">{b.name}</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                ) : null}

                {skills.length ? (
                  <section className="bos-prof-sec" aria-label={t('prof.skills')}>
                    <h2 className="bos-prof-sec-title">{t('prof.skills')}</h2>
                    <ul className="bos-prof-skills">
                      {skills.map((skill) => <li key={skill} dir="auto">{skill}</li>)}
                    </ul>
                  </section>
                ) : null}

                {(person.manager || reports.length) ? (
                  <section className="bos-prof-sec" aria-label={t('prof.reporting')}>
                    <h2 className="bos-prof-sec-title">{t('prof.reporting')}</h2>
                    <div className="bos-prof-sec">
                      <span className="bos-prof-sec-meta">{t('prof.reportsTo')}</span>
                      {person.manager ? (
                        person.manager.onOpen ? (
                          <button type="button" className="bos-prof-person-row" onClick={person.manager.onOpen}>
                            <Face name={person.manager.name} src={person.manager.avatar} size={34} />
                            <span className="bos-prof-person-text">
                              <Trunc className="bos-prof-person-name">{person.manager.name}</Trunc>
                              <Trunc className="bos-prof-person-role">{person.manager.role}</Trunc>
                            </span>
                          </button>
                        ) : (
                          <div className="bos-prof-person-row">
                            <Face name={person.manager.name} src={person.manager.avatar} size={34} />
                            <span className="bos-prof-person-text">
                              <Trunc className="bos-prof-person-name">{person.manager.name}</Trunc>
                              <Trunc className="bos-prof-person-role">{person.manager.role}</Trunc>
                            </span>
                          </div>
                        )
                      ) : (
                        <p className="bos-prof-empty-note">{t('prof.noManager')}</p>
                      )}
                    </div>
                    {reports.length ? (
                      <div className="bos-prof-sec">
                        <span className="bos-prof-sec-meta">{t('prof.directReports', { count: formatNumber(reports.length) })}</span>
                        <ul className="bos-prof-people">
                          {reportWin.shown.map((rep) => (
                            <li key={rep.id}>
                              {rep.onOpen ? (
                                <button type="button" className="bos-prof-person-row" onClick={rep.onOpen}>
                                  <Face name={rep.name} src={rep.avatar} size={32} />
                                  <span className="bos-prof-person-text">
                                    <Trunc className="bos-prof-person-name">{rep.name}</Trunc>
                                    <Trunc className="bos-prof-person-role">{rep.role}</Trunc>
                                  </span>
                                  {rep.presence ? <PresenceLabel presence={rep.presence} compact /> : null}
                                </button>
                              ) : (
                                <div className="bos-prof-person-row">
                                  <Face name={rep.name} src={rep.avatar} size={32} />
                                  <span className="bos-prof-person-text">
                                    <Trunc className="bos-prof-person-name">{rep.name}</Trunc>
                                    <Trunc className="bos-prof-person-role">{rep.role}</Trunc>
                                  </span>
                                  {rep.presence ? <PresenceLabel presence={rep.presence} compact /> : null}
                                </div>
                              )}
                            </li>
                          ))}
                        </ul>
                        {reportWin.hasMore ? <MoreRow shown={reportWin.shown.length} total={reportWin.total} step={reportWin.step} onMore={reportWin.showMore} /> : null}
                      </div>
                    ) : null}
                  </section>
                ) : null}
              </aside> : null}
            </div>
          </article>
        )
      }}
    </BosFrame>
  )
}
