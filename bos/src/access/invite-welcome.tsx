// uihub: siso:bos-invite-welcome
// Warm invitation acceptance screen: shows who invited you (face), to which business, in what role, who is already
// there, and calm accept/decline or expired states.
import { useState, type ReactNode } from 'react'
import { Check } from 'lucide-react'
import { Button } from '@siso-blocks/ui'
import { Emblem, Face, Scene } from '../art/index.ts'
import { BosFrame } from '../core/frame.tsx'
import type { BosCommon } from '../core/types.ts'
import { useBosT } from './say.ts'
import {
  AccessErrorBanner,
  BrandMark,
  BusyIcon,
  DefaultRingBackdrop,
  brandLetters,
  classifyAccessError,
  type AccessError,
  type AccessPageShared,
} from './shell.tsx'
import './access.css'

export interface InvitePerson {
  name: string
  role?: string
  avatar?: string
}

export interface InviteWelcomeProps extends BosCommon, AccessPageShared {
  /** Person who sent the invite. */
  invitedBy: InvitePerson
  /** Name of the business or branch being joined. */
  businessName: string
  /** Optional business logo mark. */
  businessMark?: ReactNode
  /** Role the invited person will hold. */
  role: string
  /** Invited email address shown quietly at the bottom. */
  email?: string
  /** Optional personal note from the inviter. */
  note?: string
  /** People already working in this workspace. */
  members?: InvitePerson[]
  /** Set true when the invite link is no longer valid. */
  expired?: boolean
  onAccept?: () => Promise<void>
  onDecline?: () => Promise<void>
  onBackToSignIn?: () => void
}

const MAX_FACES = 4

export function InviteWelcome({
  brand,
  behind,
  invitedBy,
  businessName,
  businessMark,
  role,
  email,
  note,
  members = [],
  expired = false,
  error: externalError,
  busy: externalBusy,
  onAccept,
  onDecline,
  onBackToSignIn,
  status,
  why,
  onRetry,
  readOnly,
  className,
}: InviteWelcomeProps) {
  const t = useBosT()
  const [pending, setPending] = useState<'accept' | 'decline' | null>(null)
  const [localError, setLocalError] = useState<AccessError | null>(null)

  const activeError = externalError ?? localError
  const isBusy = Boolean(externalBusy || pending)
  const shownMembers = members.slice(0, MAX_FACES)
  const extraCount = Math.max(0, members.length - shownMembers.length)

  const run = async (action: 'accept' | 'decline', fn?: () => Promise<void>) => {
    if (!fn || isBusy || readOnly) return
    setLocalError(null)
    setPending(action)
    try {
      await fn()
    } catch (err) {
      setLocalError(classifyAccessError(err, 'generic'))
    } finally {
      setPending(null)
    }
  }

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('accInvite.label')} height={480}>{() => (
      <main className={['bos bos-acc-page', className].filter(Boolean).join(' ')} data-layout="centre">
        <DefaultRingBackdrop behind={behind} />
        <section className="bos-acc-card">
          <BrandMark brand={brand} />

          {expired ? (
            <>
              <div className="bos-acc-scene-top"><Scene name="offline" width={116} /></div>
              <div className="bos-acc-head" style={{ marginBlockStart: 12 }}>
                <h1>{t('accInvite.expiredTitle')}</h1>
                <p>{t('accInvite.expiredHint')}</p>
              </div>
              {onBackToSignIn && !readOnly ? (
                <Button type="button" variant="outline" className="h-11 w-full justify-center rounded-[10px] text-sm font-medium max-sm:h-[46px]" onClick={onBackToSignIn}>
                  {t('accInvite.backSignIn')}
                </Button>
              ) : null}
            </>
          ) : (
            <>
              <div className="bos-acc-inviter">
                <Face name={invitedBy.name} src={invitedBy.avatar} size={52} />
                <div className="bos-acc-inviter-meta">
                  <b dir="auto">{invitedBy.name}</b>
                  <span dir="auto">{t('accInvite.invitedBy', { name: invitedBy.name.split(' ')[0] ?? invitedBy.name })}</span>
                </div>
              </div>

              <div className="bos-acc-head" style={{ marginBlockStart: 18 }}>
                <h1 dir="auto">{t('accInvite.title', { business: businessName })}</h1>
                {email ? <p dir="auto">{t('accInvite.emailNote', { email })}</p> : null}
              </div>

              <div className="bos-acc-stack">
                {note ? <p className="bos-acc-quote" dir="auto">{note}</p> : null}

                <dl className="bos-acc-facts">
                  <div className="bos-acc-fact">
                    <dt>{t('accInvite.workspace')}</dt>
                    <dd>
                      {businessMark ?? <Emblem shape="circle" mark={brandLetters(businessName)} tone="action" size={24} />}
                      <span dir="auto">{businessName}</span>
                    </dd>
                  </div>
                  <div className="bos-acc-fact">
                    <dt>{t('accInvite.role')}</dt>
                    <dd><span dir="auto">{role}</span></dd>
                  </div>
                  {members.length > 0 ? (
                    <div className="bos-acc-fact">
                      <dt>{t('accInvite.alreadyHere')}</dt>
                      <dd aria-label={t('accInvite.peopleCount', { count: members.length })}>
                        <span className="bos-acc-face-stack">
                          {shownMembers.map((member, i) => <Face key={`${member.name}-${i}`} name={member.name} src={member.avatar} size={28} />)}
                          {extraCount > 0 ? <span className="bos-acc-face-more">{t('accInvite.morePeople', { count: extraCount })}</span> : null}
                        </span>
                      </dd>
                    </div>
                  ) : null}
                </dl>

                <AccessErrorBanner error={activeError} onRetry={onRetry} />

                {!readOnly ? (
                  <div className="bos-acc-pair-actions">
                    <Button type="button" className="h-11 w-full justify-center gap-2 rounded-[10px] text-sm font-semibold max-sm:h-[46px]" disabled={isBusy} onClick={() => void run('accept', onAccept)}>
                      {pending === 'accept' ? <BusyIcon /> : <Check aria-hidden="true" />}
                      <span>{pending === 'accept' ? t('accInvite.accepting') : t('accInvite.accept')}</span>
                    </Button>
                    {onDecline ? (
                      <Button type="button" variant="ghost" className="h-10 w-full justify-center rounded-[10px] text-sm text-[var(--sys-ink-muted)] max-sm:h-11" disabled={isBusy} onClick={() => void run('decline', onDecline)}>
                        {pending === 'decline' ? t('accInvite.declining') : t('accInvite.decline')}
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </>
          )}
        </section>
      </main>
    )}</BosFrame>
  )
}
