// uihub: siso:bos-check-email
// Magic-link sent confirmation with buttons for common mail apps and a "did not arrive" checklist, plus the
// forgot-password and new-password states (judged by length and optional leaked-list check). A new person's invitation ends
// on the same page: `person` greets them, and `expired` says what to do when their link has already been used.
import { useId, useState, type FormEvent } from 'react'
import { useFollowing } from '../hooks/page.ts'
import { useCountdown } from '../hooks/time.ts'
import { ArrowLeft, ChevronDown, ExternalLink, Mail } from 'lucide-react'
import { Button, Input } from '@siso-blocks/ui'
import { Scene } from '../art/index.ts'
import { BosFrame } from '../core/frame.tsx'
import type { BosCommon } from '../core/types.ts'
import { useBosT } from './say.ts'
import {
  AccessErrorBanner,
  BrandMark,
  BusyIcon,
  DefaultRingBackdrop,
  PasswordInput,
  PasswordStrength,
  classifyAccessError,
  type AccessError,
  type AccessPageShared,
} from './shell.tsx'
import { useLeakCheck } from './leak-check.ts'
import './access.css'

export type CheckEmailMode = 'sent' | 'forgot' | 'new-password'

export interface MailAppLink {
  id: string
  label: string
  href: string
}

export interface CheckEmailProps extends BosCommon, AccessPageShared {
  mode?: CheckEmailMode
  email?: string
  resendSeconds?: number
  /** Custom mail app buttons; defaults to Gmail, Outlook, Apple Mail and iCloud. */
  mailApps?: MailAppLink[]
  checkPasswordLeaked?: (password: string) => Promise<boolean>
  /** new-password: who it is for. With a name the page welcomes them; without one it is a reset. */
  person?: string
  /** new-password: the shortest one the server takes (default 8). */
  minLength?: number
  /** new-password: the link was used, replaced or is out of date. */
  expired?: boolean
  onResend?: (email: string) => Promise<void>
  onRequestReset?: (email: string) => Promise<void>
  onResetPassword?: (password: string) => Promise<void>
  onChangeEmail?: () => void
  onBackToSignIn?: () => void
}

export function CheckEmail({
  brand,
  behind,
  mode = 'sent',
  email: initialEmail = '',
  resendSeconds = 45,
  mailApps,
  checkPasswordLeaked,
  person,
  minLength = 8,
  expired = false,
  error: externalError,
  busy: externalBusy,
  onResend,
  onRequestReset,
  onResetPassword,
  onChangeEmail,
  onBackToSignIn,
  status,
  why,
  onRetry,
  readOnly,
  className,
}: CheckEmailProps) {
  const t = useBosT()
  const inputId = useId()
  const [email, setEmail] = useFollowing(initialEmail)
  const [password, setPassword] = useState('')
  const leakState = useLeakCheck(mode === 'new-password' && password.length >= minLength ? password : null, checkPasswordLeaked)
  const [fieldError, setFieldError] = useState<string | null>(null)
  const [secondsLeft, setSecondsLeft] = useCountdown(resendSeconds, mode === 'sent')
  const [resent, setResent] = useState(false)
  const [pending, setPending] = useState<string | null>(null)
  const [localError, setLocalError] = useState<AccessError | null>(null)

  const activeError = externalError ?? localError
  const isBusy = Boolean(externalBusy || pending)

  const apps: MailAppLink[] = mailApps ?? [
    { id: 'gmail', label: t('accMail.openGmail'), href: 'https://mail.google.com' },
    { id: 'outlook', label: t('accMail.openOutlook'), href: 'https://outlook.live.com' },
    { id: 'apple', label: t('accMail.openApple'), href: 'message://' },
    { id: 'icloud', label: t('accMail.openIcloud'), href: 'https://www.icloud.com/mail' },
  ]

  const handleResend = async () => {
    if (!onResend || secondsLeft > 0 || isBusy || readOnly) return
    setLocalError(null)
    setResent(false)
    setPending('resend')
    try {
      await onResend(email.trim())
      setSecondsLeft(Math.max(1, resendSeconds))
      setResent(true)
    } catch (err) {
      setLocalError(classifyAccessError(err, 'generic'))
    } finally {
      setPending(null)
    }
  }

  const handleForgot = async (e: FormEvent) => {
    e.preventDefault()
    if (!onRequestReset || isBusy || readOnly) return
    setLocalError(null)
    setPending('forgot')
    try {
      await onRequestReset(email.trim())
    } catch (err) {
      setLocalError(classifyAccessError(err, 'generic'))
    } finally {
      setPending(null)
    }
  }

  const handleNewPassword = async (e: FormEvent) => {
    e.preventDefault()
    if (isBusy || readOnly) return
    setFieldError(null)
    setLocalError(null)
    if (password.length < minLength) { setFieldError(t('accSignup.minLength', { count: minLength })); return }
    if (leakState === 'leaked') { setFieldError(t('accSignup.leakedBlock')); return }
    if (!onResetPassword) return
    setPending('reset')
    try {
      await onResetPassword(password)
    } catch (err) {
      setLocalError(classifyAccessError(err, 'generic'))
    } finally {
      setPending(null)
    }
  }

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('accMail.label')} height={460}>{() => (
      <main className={['bos bos-acc-page', className].filter(Boolean).join(' ')} data-layout="centre">
        <DefaultRingBackdrop behind={behind} />
        <section className="bos-acc-card">
          <BrandMark brand={brand} />

          {mode === 'sent' ? (
            <>
              <div className="bos-acc-scene-top"><Scene name="import" width={104} /></div>
              <div className="bos-acc-head" style={{ marginBlockStart: 12 }}>
                <h1>{t('accMail.sentTitle')}</h1>
                <p dir="auto">{t('accMail.sentTo', { email: email || '—' })}</p>
              </div>
              <div className="bos-acc-stack">
                <AccessErrorBanner error={activeError} onRetry={onRetry} />

                {!readOnly ? (
                  <div className="bos-acc-mail-apps">
                    {apps.map((app) => (
                      <a key={app.id} className="bos-acc-mail-app" href={app.href} target={app.href.startsWith('http') ? '_blank' : undefined} rel={app.href.startsWith('http') ? 'noreferrer' : undefined}>
                        <span>{app.label}</span>
                        <ExternalLink aria-hidden="true" />
                      </a>
                    ))}
                  </div>
                ) : null}

                {!readOnly ? (
                  <div className="bos-acc-resend-row">
                    {resent ? <span className="bos-acc-code-resent" role="status">{t('accMail.resent')}</span>
                      : onChangeEmail ? <button type="button" className="bos-acc-link" onClick={onChangeEmail}>{t('accMail.changeEmail')}</button>
                        : <span />}
                    {secondsLeft > 0 ? (
                      <span>{t('accMail.resendWait', { seconds: secondsLeft })}</span>
                    ) : (
                      <button type="button" className="bos-acc-link" disabled={isBusy} onClick={() => void handleResend()}>
                        {pending === 'resend' ? t('accMail.resending') : t('accMail.resend')}
                      </button>
                    )}
                  </div>
                ) : null}

                <details className="bos-acc-help-box">
                  <summary>
                    <span>{t('accMail.didntArrive')}</span>
                    <ChevronDown size={15} aria-hidden="true" />
                  </summary>
                  <ul>
                    <li>{t('accMail.tipSpam')}</li>
                    <li>{t('accMail.tipSpell')}</li>
                    <li>{t('accMail.tipWait')}</li>
                  </ul>
                </details>
              </div>
            </>
          ) : null}

          {mode === 'forgot' ? (
            <>
              <div className="bos-acc-head">
                <h1>{t('accMail.forgotTitle')}</h1>
                <p>{t('accMail.forgotHint')}</p>
              </div>
              <div className="bos-acc-stack">
                <AccessErrorBanner error={activeError} onRetry={onRetry} />
                <form className="bos-acc-form" onSubmit={(e) => void handleForgot(e)}>
                  <div className="bos-acc-field">
                    <div className="bos-acc-label-row">
                      <label htmlFor={inputId}>{t('accSignin.email')}</label>
                    </div>
                    <Input
                      id={inputId}
                      name="email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder={t('accSignin.emailPlaceholder')}
                      autoComplete="email"
                      inputMode="email"
                      required
                      disabled={isBusy || readOnly}
                      className="h-[42px] rounded-[10px] px-3 text-sm max-sm:h-[46px] max-sm:text-base"
                    />
                  </div>
                  {!readOnly ? (
                    <Button type="submit" className="h-11 w-full justify-center gap-2 rounded-[10px] text-sm font-semibold max-sm:h-[46px]" disabled={isBusy}>
                      {pending === 'forgot' ? <BusyIcon /> : <Mail aria-hidden="true" />}
                      <span>{pending === 'forgot' ? t('accMail.sendingReset') : t('accMail.sendReset')}</span>
                    </Button>
                  ) : null}
                </form>
              </div>
            </>
          ) : null}

          {mode === 'new-password' && expired ? (
            <div data-dead-link="">
              <div className="bos-acc-scene-top"><Scene name="offline" width={116} /></div>
              <div className="bos-acc-head" style={{ marginBlockStart: 12 }}>
                <h1>{t('accMail.deadTitle')}</h1>
                <p>{t('accMail.deadHint')}</p>
              </div>
            </div>
          ) : null}

          {mode === 'new-password' && !expired ? (
            <>
              <div className="bos-acc-head">
                <h1 dir="auto">{person ? t('accMail.welcomeTitle', { name: person }) : t('accMail.newPwTitle')}</h1>
                <p>{person ? t('accMail.welcomeHint', { count: minLength }) : t('accMail.newPwHint')}</p>
              </div>
              <div className="bos-acc-stack">
                <AccessErrorBanner error={activeError} onRetry={onRetry} />
                <form className="bos-acc-form" noValidate onSubmit={(e) => void handleNewPassword(e)}>
                  {/* The address they will sign in with: read by them, and by a password manager through the hidden field. */}
                  {email ? <p className="bos-acc-for" dir="auto">{t('accMail.forEmail')} <b>{email}</b><input type="email" name="email" autoComplete="username" value={email} readOnly hidden /></p> : null}
                  <div className="bos-acc-field">
                    <div className="bos-acc-label-row">
                      <label htmlFor={inputId}>{t('accSignup.pwLabel')}</label>
                    </div>
                    <PasswordInput
                      id={inputId}
                      value={password}
                      onChange={(val) => { setPassword(val); if (fieldError) setFieldError(null) }}
                      autoComplete="new-password"
                      placeholder={t('accSignup.pwPlaceholder')}
                      required
                      disabled={isBusy || readOnly}
                      invalid={Boolean(fieldError || leakState === 'leaked')}
                    />
                    <PasswordStrength password={password} leakState={leakState} minLength={minLength} error={fieldError} />
                  </div>
                  {!readOnly ? (
                    <Button type="submit" className="h-11 w-full justify-center gap-2 rounded-[10px] text-sm font-semibold max-sm:h-[46px]" disabled={isBusy || leakState === 'leaked'}>
                      {pending === 'reset' ? <BusyIcon /> : null}
                      <span>{pending === 'reset' ? t('accMail.savingPw') : person ? t('accMail.startWorking') : t('accMail.savePw')}</span>
                    </Button>
                  ) : null}
                </form>
              </div>
            </>
          ) : null}

          {onBackToSignIn && !readOnly ? (
            <div className="bos-acc-foot">
              <button type="button" className="bos-acc-back" onClick={onBackToSignIn}>
                <ArrowLeft aria-hidden="true" />
                <span>{t('accMail.backToSignIn')}</span>
              </button>
            </div>
          ) : null}
        </section>
      </main>
    )}</BosFrame>
  )
}
