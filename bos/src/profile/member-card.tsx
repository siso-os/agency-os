// uihub: siso:bos-member-card
// The small card that opens when you hover or tap a name anywhere: Face, presence dot + word, role & team,
// local time with compact DaylightStrip, what they are working on now, and Message / View profile actions.
// Pass `children` to wrap any inline name trigger via @siso-blocks/ui HoverCard; omit `children` to render the card directly.
import { useMemo, type ReactNode } from 'react'
import { Building2, MapPin, MessageSquare, UserRound } from 'lucide-react'
import { Button, HoverCard, type HoverTriggerProps } from '@siso-blocks/ui'
import { Face } from '../art/index.ts'
import { BosFrame, Trunc } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import type { PersonRef } from './model.ts'
import { DaylightStrip, PresenceLabel } from './profile-page.tsx'
import './profile.css'

export interface MemberCardProps extends BosCommon {
  person: PersonRef
  /** Fixed reference time for deterministic local clock readouts. */
  now?: Date
  onMessage?: () => void
  onOpen?: () => void
  /** Optional trigger renderer; when given, opens the card on hover, focus, or tap via HoverCard. */
  children?: (trigger: HoverTriggerProps) => ReactNode
}

function MemberCardBody({ person, now, onMessage, onOpen, readOnly, className }: { person: PersonRef; now: Date; onMessage?: () => void; onOpen?: () => void; readOnly?: boolean; className?: string }) {
  const t = useBosT()
  const msgHandler = onMessage ?? person.onMessage
  const openHandler = onOpen ?? person.onOpen
  return (
    <article className={['bos bos-mcard', className].filter(Boolean).join(' ')} aria-label={person.name}>
      <div className="bos-mcard-top">
        <Face name={person.name} src={person.avatar} size={48} />
        <div className="bos-mcard-who">
          <div className="bos-mcard-name-row">
            <Trunc className="bos-mcard-name">{person.name}</Trunc>
          </div>
          <Trunc className="bos-mcard-role">{person.role}</Trunc>
          {person.presence ? <PresenceLabel presence={person.presence} /> : null}
        </div>
      </div>

      {(person.team || person.place) ? (
        <div className="bos-mcard-meta">
          {person.team ? <span dir="auto"><Building2 size={13} aria-hidden="true" /><Trunc>{person.team}</Trunc></span> : null}
          {person.place ? <span dir="auto"><MapPin size={13} aria-hidden="true" /><Trunc>{person.place}</Trunc></span> : null}
        </div>
      ) : null}

      {person.timeZone ? (
        <div className="bos-mcard-clock">
          <DaylightStrip timeZone={person.timeZone} hours={person.hours} now={now} compact />
        </div>
      ) : null}

      {person.now ? (
        <div className="bos-mcard-now">
          <span className="bos-mcard-now-label">{t('mcard.now')}</span>
          <p dir="auto">{person.now}</p>
        </div>
      ) : null}

      {!readOnly && (msgHandler || openHandler) ? (
        <div className="bos-mcard-actions">
          {msgHandler ? (
            <Button size="sm" onClick={msgHandler}>
              <MessageSquare aria-hidden="true" />{t('prof.message')}
            </Button>
          ) : null}
          {openHandler ? (
            <Button size="sm" variant="outline" onClick={openHandler}>
              <UserRound aria-hidden="true" />{t('mcard.profile')}
            </Button>
          ) : null}
        </div>
      ) : null}
    </article>
  )
}

export function MemberCard({ person, now: nowProp, onMessage, onOpen, children, status, why, onRetry, readOnly, className }: MemberCardProps) {
  const t = useBosT()
  const now = useMemo(() => nowProp ?? new Date(), [nowProp])
  const body = (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('mcard.label')} height={180}>
      {() => <MemberCardBody person={person} now={now} onMessage={onMessage} onOpen={onOpen} readOnly={readOnly} className={className} />}
    </BosFrame>
  )
  if (!children) return body
  return (
    <HoverCard content={<MemberCardBody person={person} now={now} onMessage={onMessage} onOpen={onOpen} readOnly={readOnly} />}>
      {children}
    </HoverCard>
  )
}
