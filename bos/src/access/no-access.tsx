// uihub: siso:bos-no-access
// A kind page for "you cannot see this": names what is blocked, shows the real people who can grant access (faces),
// and offers a one-tap request with optional note plus back/switch actions.
import { useId, useState, type FormEvent } from 'react'
import { ArrowLeft, CircleCheck, Send } from 'lucide-react'
import { Button, Textarea } from '@siso-blocks/ui'
import { Face, Scene } from '../art/index.ts'
import { BosFrame } from '../core/frame.tsx'
import type { BosCommon } from '../core/types.ts'
import { useBosT } from './say.ts'
import {
  AccessErrorBanner,
  BrandMark,
  BusyIcon,
  DefaultRingBackdrop,
  classifyAccessError,
  type AccessError,
  type AccessPageShared,
} from './shell.tsx'
import './access.css'

export interface AccessApprover {
  id: string
  name: string
  role?: string
  avatar?: string
}

export interface NoAccessProps extends BosCommon, AccessPageShared {
  /** What the person tried to open, e.g. "Payroll" or "Quay 4 ledger". */
  resource?: string
  /** Optional calm explanation of why it is restricted. */
  reason?: string
  /** Real people who can grant access. */
  approvers?: AccessApprover[]
  /** Set true if a request has already been sent. */
  requested?: boolean
  onRequestAccess?: (note: string) => Promise<void>
  onBack?: () => void
  onSwitchAccount?: () => void
}

export function NoAccess({
  brand,
  behind,
  resource,
  reason,
  approvers = [],
  requested: initialRequested = false,
  error: externalError,
  busy: externalBusy,
  onRequestAccess,
  onBack,
  onSwitchAccount,
  status,
  why,
  onRetry,
  readOnly,
  className,
}: NoAccessProps) {
  const t = useBosT()
  const noteId = useId()
  const [note, setNote] = useState('')
  const [sent, setSent] = useState(initialRequested)
  const [pending, setPending] = useState(false)
  const [localError, setLocalError] = useState<AccessError | null>(null)

  const activeError = externalError ?? localError
  const isBusy = Boolean(externalBusy || pending)

  const handleRequest = async (e: FormEvent) => {
    e.preventDefault()
    if (!onRequestAccess || isBusy || readOnly || sent) return
    setLocalError(null)
    setPending(true)
    try {
      await onRequestAccess(note.trim())
      setSent(true)
    } catch (err) {
      setLocalError(classifyAccessError(err, 'generic'))
    } finally {
      setPending(false)
    }
  }

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('accDeny.label')} height={480}>{() => (
      <main className={['bos bos-acc-page', className].filter(Boolean).join(' ')} data-layout="centre">
        <DefaultRingBackdrop behind={behind} />
        <section className="bos-acc-card">
          <BrandMark brand={brand} />

          <div className="bos-acc-scene-top"><Scene name="locked" width={104} /></div>

          <div className="bos-acc-head" style={{ marginBlockStart: 12 }}>
            <h1 dir="auto">{resource ? t('accDeny.titleFor', { resource }) : t('accDeny.title')}</h1>
            <p dir="auto">{reason ?? t('accDeny.reason')}</p>
          </div>

          <div className="bos-acc-stack">
            <AccessErrorBanner error={activeError} onRetry={onRetry} />

            {approvers.length > 0 ? (
              <div className="bos-acc-field">
                <p className="bos-acc-section-label">{t('accDeny.whoCan')}</p>
                <ul className="bos-acc-approvers">
                  {approvers.slice(0, 4).map((person) => (
                    <li key={person.id} className="bos-acc-approver">
                      <Face name={person.name} src={person.avatar} size={36} />
                      <div>
                        <b dir="auto">{person.name}</b>
                        {person.role ? <small dir="auto">{person.role}</small> : null}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {sent ? (
              <div className="bos-acc-sent-box" role="status">
                <CircleCheck aria-hidden="true" />
                <div>
                  <b>{t('accDeny.sentTitle')}</b>
                  <p>{t('accDeny.sentHint')}</p>
                </div>
              </div>
            ) : onRequestAccess && !readOnly ? (
              <form className="bos-acc-form" onSubmit={(e) => void handleRequest(e)}>
                <div className="bos-acc-field">
                  <div className="bos-acc-label-row">
                    <label htmlFor={noteId}>{t('accDeny.noteLabel')}</label>
                  </div>
                  <Textarea
                    id={noteId}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder={t('accDeny.notePlaceholder')}
                    rows={2}
                    disabled={isBusy}
                    className="rounded-[10px] text-sm max-sm:text-base"
                  />
                </div>
                <Button type="submit" className="h-11 w-full justify-center gap-2 rounded-[10px] text-sm font-semibold max-sm:h-[46px]" disabled={isBusy}>
                  {pending ? <BusyIcon /> : <Send aria-hidden="true" />}
                  <span>{pending ? t('accDeny.requesting') : t('accDeny.request')}</span>
                </Button>
              </form>
            ) : null}
          </div>

          {(onBack || onSwitchAccount) && !readOnly ? (
            <div className="bos-acc-ws-foot">
              {onBack ? (
                <button type="button" className="bos-acc-back" onClick={onBack}>
                  <ArrowLeft aria-hidden="true" />
                  <span>{t('accDeny.back')}</span>
                </button>
              ) : <span />}
              {onSwitchAccount ? (
                <button type="button" className="bos-acc-link" onClick={onSwitchAccount}>
                  {t('accDeny.switchAccount')}
                </button>
              ) : null}
            </div>
          ) : null}
        </section>
      </main>
    )}</BosFrame>
  )
}
