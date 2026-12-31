// uihub: siso:bos-team-card
// A team as a card: mark, name, what they own, overlapping Face cluster, per-person load bar (value + tone + word,
// unknown as —), and open places shown as dashed seats waiting to be filled.
import { Plus, UserPlus } from 'lucide-react'
import { Button, formatNumber } from '@siso-blocks/ui'
import { Emblem, Face, type EmblemTone, type GlyphName } from '../art/index.ts'
import { BosFrame, MoreRow, Trunc, useWindow } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { clamp01, type PersonPresence } from './model.ts'
import { PresenceLabel } from './profile-page.tsx'
import './profile.css'

export interface TeamMemberLoad {
  id: string
  name: string
  role: string
  avatar?: string
  presence?: PersonPresence
  /** 0 to 1.5 (1 = 100% loaded); null shows —. */
  load: number | null
  onOpen?: () => void
}

export interface OpenSeat {
  id: string
  role: string
  note?: string
  onOpen?: () => void
}

export interface TeamCardProps extends BosCommon {
  name: string
  /** What this team owns (short plain phrase or list). */
  owns: string | string[]
  tone?: EmblemTone
  mark?: GlyphName | (string & {})
  members: TeamMemberLoad[]
  openPlaces?: OpenSeat[]
  onOpenTeam?: () => void
}

function loadTone(load: number | null): 'ok' | 'warn' | 'crit' | 'quiet' {
  if (load == null) return 'quiet'
  if (load >= 1.0) return 'crit'
  if (load >= 0.8) return 'warn'
  return 'ok'
}

export function TeamCard({ name, owns, tone = 'action', mark = 'star', members, openPlaces = [], onOpenTeam, status, why, onRetry, readOnly, className }: TeamCardProps) {
  const t = useBosT()
  const memberWin = useWindow(members, 6)
  const ownsList = Array.isArray(owns) ? owns : [owns]
  const knownLoads = members.map((m) => m.load).filter((v): v is number => v != null && Number.isFinite(v))
  const avgLoad = knownLoads.length ? knownLoads.reduce((a, b) => a + b, 0) / knownLoads.length : null
  const avgPct = avgLoad != null ? `${Math.round(avgLoad * 100)}%` : t('prof.unknown')

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('team.label')} height={280}>
      {() => (
        <article className={['bos bos-team', className].filter(Boolean).join(' ')} aria-label={name}>
          <header className="bos-team-head">
            <Emblem shape="hex" mark={mark} tone={tone} size={44} />
            <div className="bos-team-titles">
              <div className="bos-team-name-row">
                <h2 className="bos-team-name" dir="auto">{name}</h2>
                <span className="bos-team-avg" data-tone={loadTone(avgLoad)}>
                  {t('team.avgLoad', { pct: avgPct })}
                </span>
              </div>
              <p className="bos-team-counts">
                {t('team.counts', {
                  members: formatNumber(members.length),
                  open: formatNumber(openPlaces.length),
                })}
              </p>
            </div>
            {members.length ? (
              <div className="bos-dir-stack bos-team-stack" aria-hidden="true">
                {members.slice(0, 4).map((m) => (
                  <span key={m.id} className="bos-dir-stack-item"><Face name={m.name} src={m.avatar} size={28} /></span>
                ))}
                {members.length > 4 ? <span className="bos-dir-stack-more">+{formatNumber(members.length - 4)}</span> : null}
              </div>
            ) : null}
          </header>

          {ownsList.length ? (
            <div className="bos-team-owns">
              <span className="bos-team-label">{t('team.owns')}</span>
              <ul className="bos-team-owns-list">
                {ownsList.map((item) => <li key={item} dir="auto">{item}</li>)}
              </ul>
            </div>
          ) : null}

          <div className="bos-team-members">
            <span className="bos-team-label">{t('team.load')}</span>
            {members.length ? (
              <>
                <ul className="bos-team-list">
                  {memberWin.shown.map((m) => {
                    const toneKey = loadTone(m.load)
                    const pctText = m.load != null ? `${Math.round(m.load * 100)}%` : t('prof.unknown')
                    const pctWord = m.load == null ? t('team.unknownLoad') : m.load >= 1 ? t('team.over') : m.load >= 0.8 ? t('team.busy') : t('team.room')
                    const row = (
                      <>
                        <Face name={m.name} src={m.avatar} size={30} />
                        <span className="bos-team-m-who">
                          <Trunc className="bos-team-m-name">{m.name}</Trunc>
                          <Trunc className="bos-team-m-role">{m.role}</Trunc>
                        </span>
                        {m.presence ? <PresenceLabel presence={m.presence} compact /> : null}
                        <span className="bos-team-m-load">
                          <span className="bos-team-m-bar" aria-hidden="true">
                            <span data-tone={toneKey} style={{ inlineSize: `${m.load != null ? clamp01(m.load / 1.2) * 100 : 0}%` }} />
                          </span>
                          <span className="bos-team-m-pct bos-num" data-tone={toneKey} title={pctWord}>{pctText}</span>
                        </span>
                      </>
                    )
                    return (
                      <li key={m.id}>
                        {!readOnly && m.onOpen ? (
                          <button type="button" className="bos-team-m-row" onClick={m.onOpen}>{row}</button>
                        ) : (
                          <div className="bos-team-m-row">{row}</div>
                        )}
                      </li>
                    )
                  })}
                </ul>
                {memberWin.hasMore ? <MoreRow shown={memberWin.shown.length} total={memberWin.total} step={memberWin.step} onMore={memberWin.showMore} /> : null}
              </>
            ) : (
              <p className="bos-prof-empty-note">{t('team.noMembers')}</p>
            )}
          </div>

          {openPlaces.length ? (
            <div className="bos-team-open">
              <span className="bos-team-label">{t('team.openPlaces', { count: formatNumber(openPlaces.length) })}</span>
              <ul className="bos-team-seats">
                {openPlaces.map((seat) => (
                  <li key={seat.id}>
                    {!readOnly && seat.onOpen ? (
                      <button type="button" className="bos-team-seat" onClick={seat.onOpen}>
                        <UserPlus size={14} aria-hidden="true" />
                        <span className="bos-team-seat-text">
                          <Trunc className="bos-team-seat-role">{seat.role}</Trunc>
                          {seat.note ? <Trunc className="bos-team-seat-note">{seat.note}</Trunc> : null}
                        </span>
                        <Plus size={14} aria-hidden="true" />
                      </button>
                    ) : (
                      <div className="bos-team-seat">
                        <UserPlus size={14} aria-hidden="true" />
                        <span className="bos-team-seat-text">
                          <Trunc className="bos-team-seat-role">{seat.role}</Trunc>
                          {seat.note ? <Trunc className="bos-team-seat-note">{seat.note}</Trunc> : null}
                        </span>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {!readOnly && onOpenTeam ? (
            <div className="bos-team-foot">
              <Button size="sm" variant="outline" onClick={onOpenTeam}>{t('team.open')}</Button>
            </div>
          ) : null}
        </article>
      )}
    </BosFrame>
  )
}
