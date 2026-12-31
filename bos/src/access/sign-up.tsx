// uihub: siso:bos-sign-up
// One question per screen sign-up wizard: a progress line, back without losing anything, and a password judged by length
// and an optional leaked-list callback instead of arbitrary symbol rules.
import { useId, useState, type FormEvent } from 'react'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { Button, Input } from '@siso-blocks/ui'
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
  type AccessProvider,
} from './shell.tsx'
import { useLeakCheck } from './leak-check.ts'
import './access.css'

export interface SignUpPayload {
  email: string
  name: string
  businessName: string
  password: string
}

export interface SignUpProps extends BosCommon, AccessPageShared {
  /** Starting email address. */
  defaultEmail?: string
  /** Starting step (0-indexed: 0 email, 1 name, 2 business, 3 password). */
  initialStep?: number
  /** Skip the business-name question when signing up for a personal account. */
  askBusiness?: boolean
  /** Optional company sign-in buttons shown on step 1. */
  providers?: AccessProvider[]
  /** Checks whether a password appeared in a breach list. Return true if leaked. */
  checkPasswordLeaked?: (password: string) => Promise<boolean>
  onProvider?: (providerId: string) => Promise<void>
  onComplete?: (payload: SignUpPayload) => Promise<void>
  onSignIn?: () => void
}

type StepKey = 'email' | 'name' | 'business' | 'password'

export function SignUp({
  brand,
  behind,
  defaultEmail = '',
  initialStep = 0,
  askBusiness = true,
  providers = [],
  checkPasswordLeaked,
  error: externalError,
  busy: externalBusy,
  onProvider,
  onComplete,
  onSignIn,
  status,
  why,
  onRetry,
  readOnly,
  className,
}: SignUpProps) {
  const t = useBosT()
  const inputId = useId()
  const steps: StepKey[] = askBusiness ? ['email', 'name', 'business', 'password'] : ['email', 'name', 'password']
  const clampedStart = Math.max(0, Math.min(steps.length - 1, initialStep))

  const [step, setStep] = useState(clampedStart)
  const [email, setEmail] = useState(defaultEmail)
  const [name, setName] = useState('')
  const [businessName, setBusinessName] = useState('')
  const [password, setPassword] = useState('')
  const [fieldError, setFieldError] = useState<string | null>(null)
  const [pending, setPending] = useState<string | null>(null)
  const [localError, setLocalError] = useState<AccessError | null>(null)

  const activeError = externalError ?? localError
  const isBusy = Boolean(externalBusy || pending)
  const current = steps[step]!
  const pct = ((step + 1) / steps.length) * 100

  const leakState = useLeakCheck(current === 'password' && password.length >= 8 ? password : null, checkPasswordLeaked)

  const goBack = () => {
    if (step <= 0 || isBusy) return
    setFieldError(null)
    setLocalError(null)
    setStep((s) => s - 1)
  }

  const handleNext = async (e: FormEvent) => {
    e.preventDefault()
    if (readOnly || isBusy) return
    setFieldError(null)
    setLocalError(null)

    if (step < steps.length - 1) {
      setStep((s) => s + 1)
      return
    }

    if (password.length < 8) {
      setFieldError(t('accSignup.minLength', { count: 8 }))
      return
    }
    if (leakState === 'leaked') {
      setFieldError(t('accSignup.leakedBlock'))
      return
    }
    if (!onComplete) return

    setPending('submit')
    try {
      await onComplete({
        email: email.trim(),
        name: name.trim(),
        businessName: businessName.trim(),
        password,
      })
    } catch (err) {
      setLocalError(classifyAccessError(err, 'generic'))
    } finally {
      setPending(null)
    }
  }

  const runProvider = async (id: string) => {
    if (!onProvider || isBusy || readOnly) return
    setLocalError(null)
    setPending(`provider:${id}`)
    try {
      await onProvider(id)
    } catch (err) {
      setLocalError(classifyAccessError(err, 'generic'))
    } finally {
      setPending(null)
    }
  }

  const heading = current === 'email' ? t('accSignup.emailTitle')
    : current === 'name' ? t('accSignup.nameTitle')
      : current === 'business' ? t('accSignup.bizTitle')
        : t('accSignup.pwTitle')

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('accSignup.label')} height={460}>{() => (
      <main className={['bos bos-acc-page', className].filter(Boolean).join(' ')} data-layout="centre">
        <DefaultRingBackdrop behind={behind} />
        <section className="bos-acc-card">
          <BrandMark brand={brand} />

          <div className="bos-acc-progress-row">
            {step > 0 && !readOnly ? (
              <button type="button" className="bos-acc-back" onClick={goBack} disabled={isBusy}>
                <ArrowLeft aria-hidden="true" />
                <span>{t('acc.back')}</span>
              </button>
            ) : <span />}
            <span className="bos-acc-step-label">{t('accSignup.stepOf', { step: step + 1, total: steps.length })}</span>
          </div>
          <div className="bos-acc-progress" role="progressbar" aria-label={t('accSignup.progress')} aria-valuemin={1} aria-valuemax={steps.length} aria-valuenow={step + 1}>
            <span style={{ inlineSize: `${pct}%` }} />
          </div>

          <div className="bos-acc-head">
            <h1 dir="auto">{heading}</h1>
            {current === 'email' ? <p>{t('accSignup.emailHint')}</p> : null}
            {current === 'business' ? <p>{t('accSignup.bizHint')}</p> : null}
          </div>

          <div className="bos-acc-stack">
            <AccessErrorBanner error={activeError} onRetry={onRetry} />

            <form className="bos-acc-form" onSubmit={(e) => void handleNext(e)}>
              {current === 'email' ? (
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
              ) : null}

              {current === 'name' ? (
                <div className="bos-acc-field">
                  <div className="bos-acc-label-row">
                    <label htmlFor={inputId}>{t('accSignup.nameLabel')}</label>
                  </div>
                  <Input
                    id={inputId}
                    name="name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={t('accSignup.namePlaceholder')}
                    autoComplete="name"
                    required
                    autoFocus
                    disabled={isBusy || readOnly}
                    className="h-[42px] rounded-[10px] px-3 text-sm max-sm:h-[46px] max-sm:text-base"
                  />
                </div>
              ) : null}

              {current === 'business' ? (
                <div className="bos-acc-field">
                  <div className="bos-acc-label-row">
                    <label htmlFor={inputId}>{t('accSignup.bizLabel')}</label>
                  </div>
                  <Input
                    id={inputId}
                    name="organization"
                    type="text"
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder={t('accSignup.bizPlaceholder')}
                    autoComplete="organization"
                    required
                    autoFocus
                    disabled={isBusy || readOnly}
                    className="h-[42px] rounded-[10px] px-3 text-sm max-sm:h-[46px] max-sm:text-base"
                  />
                </div>
              ) : null}

              {current === 'password' ? (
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
                    autoFocus
                    disabled={isBusy || readOnly}
                    invalid={Boolean(fieldError || leakState === 'leaked')}
                  />
                  <PasswordStrength password={password} leakState={leakState} error={fieldError} />
                </div>
              ) : null}

              {!readOnly ? (
                <Button
                  type="submit"
                  className="h-11 w-full justify-center gap-2 rounded-[10px] text-sm font-semibold max-sm:h-[46px]"
                  disabled={isBusy || (current === 'password' && leakState === 'leaked')}
                >
                  {pending === 'submit' ? <BusyIcon /> : null}
                  <span>
                    {pending === 'submit'
                      ? t('accSignup.creating')
                      : step < steps.length - 1
                        ? t('acc.continue')
                        : t('accSignup.create')}
                  </span>
                  {step < steps.length - 1 && !pending ? <ArrowRight aria-hidden="true" /> : null}
                </Button>
              ) : null}

              {current === 'business' && !readOnly ? (
                <Button
                  type="button"
                  variant="ghost"
                  className="h-10 w-full justify-center rounded-[10px] text-sm text-[var(--sys-ink-muted)]"
                  disabled={isBusy}
                  onClick={() => setStep((s) => s + 1)}
                >
                  {t('accSignup.skip')}
                </Button>
              ) : null}
            </form>

            {current === 'email' && providers.length > 0 && !readOnly ? (
              <>
                <div className="bos-acc-divider">{t('acc.or')}</div>
                <div className="bos-acc-providers">
                  {providers.map((provider) => (
                    <Button
                      key={provider.id}
                      type="button"
                      variant="outline"
                      className="h-[42px] w-full justify-between gap-2 rounded-[10px] px-3.5 text-sm font-medium max-sm:h-[46px]"
                      disabled={isBusy}
                      onClick={() => void runProvider(provider.id)}
                    >
                      <span className="bos-acc-provider-left">
                        {pending === `provider:${provider.id}` ? <BusyIcon /> : provider.icon}
                        <span dir="auto">{provider.label}</span>
                      </span>
                      {provider.note ? <span className="bos-acc-provider-note" dir="auto">{provider.note}</span> : null}
                    </Button>
                  ))}
                </div>
              </>
            ) : null}
          </div>

          {onSignIn && !readOnly ? (
            <div className="bos-acc-foot">
              <span>{t('accSignup.haveAccount')}</span>
              <button type="button" className="bos-acc-link" onClick={onSignIn}>
                {t('accSignup.signIn')}
              </button>
            </div>
          ) : null}
        </section>
      </main>
    )}</BosFrame>
  )
}
