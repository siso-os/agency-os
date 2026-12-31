// uihub: siso:bos-sign-in
// The front door: passkey first, then email with a code or password, then company sign-in buttons passed as data.
// Three layouts (split, centre, picture), Caps Lock warning, password reveal, remembers the last way in via props,
// and shows waiting, wrong password, too many tries, and offline without ever logging or storing secrets.
import { useId, useState, type FormEvent, type ReactNode } from 'react'
import { CheckCheck, ChevronDown, FileCheck, KeyRound, Mail, Truck } from 'lucide-react'
import { Button, Input } from '@siso-blocks/ui'
import { BosFrame } from '../core/frame.tsx'
import type { BosCommon } from '../core/types.ts'
import { useBosT } from './say.ts'
import {
  AccessErrorBanner,
  BrandMark,
  BusyIcon,
  DeepBackdrop,
  DefaultRingBackdrop,
  PasswordInput,
  classifyAccessError,
  isInAppBrowser,
  type AccessError,
  type AccessPageShared,
  type AccessProvider,
} from './shell.tsx'
import './access.css'

export type SignInLayout = 'split' | 'centre' | 'picture'
export type SignInMethod = 'passkey' | 'code' | 'password'

export interface SignInProps extends BosCommon, AccessPageShared {
  layout?: SignInLayout
  /** Optional custom heading; defaults to "Sign in to <brand.name>". */
  title?: string
  /** Optional quiet line beneath the heading. */
  subtitle?: string
  /** Optional starting email address. */
  defaultEmail?: string
  /** Last sign-in method or provider id used (passed by host, never persisted here). */
  lastMethod?: SignInMethod | (string & {})
  /** Federated / company sign-in buttons as data. */
  providers?: AccessProvider[]
  /** Whether to show the passkey option (default true). */
  passkey?: boolean
  /** Start with all alternate sign-in options expanded (default false: folded under one quiet line). */
  defaultExpanded?: boolean
  /** Keep inputs disabled while checking for an automatic SSO redirect. */
  checkingSession?: boolean
  /** Override in-app browser detection (e.g. for SSR or tests). */
  inAppBrowser?: boolean
  /** A real product moment drawn on the split side panel. Over a picture: one small thing that stands on the card's upper edge. */
  moment?: ReactNode
  onPasskey?: () => Promise<void>
  onSendCode?: (email: string) => Promise<void>
  onPassword?: (email: string, password: string) => Promise<void>
  onProvider?: (providerId: string) => Promise<void>
  onMethodChange?: (method: SignInMethod) => void
  onForgot?: (email: string) => void
  foot?: ReactNode
  onCreateAccount?: () => void
}

function DefaultMoment({ name }: { name: string }) {
  const t = useBosT()
  return (
    <div className="bos-acc-moment" aria-label={t('accSignin.momentTitle', { name })}>
      <div className="bos-acc-moment-head">
        <b dir="auto">{t('accSignin.momentTitle', { name })}</b>
        <span className="bos-acc-moment-time"><i aria-hidden="true" />{t('accSignin.momentLive')}</span>
      </div>
      <ul className="bos-acc-moment-list">
        <li>
          <span className="bos-acc-moment-icon" data-tone="ok"><Truck aria-hidden="true" /></span>
          <span className="bos-acc-moment-row">
            <strong>{t('accSignin.momentItem1')}</strong>
            <small>{t('accSignin.momentMeta1')}</small>
          </span>
          <span className="bos-acc-moment-stat" data-tone="ok">08:15</span>
        </li>
        <li>
          <span className="bos-acc-moment-icon" data-tone="warn"><FileCheck aria-hidden="true" /></span>
          <span className="bos-acc-moment-row">
            <strong>{t('accSignin.momentItem2')}</strong>
            <small>{t('accSignin.momentMeta2')}</small>
          </span>
          <span className="bos-acc-moment-stat" data-tone="warn">10:00</span>
        </li>
        <li>
          <span className="bos-acc-moment-icon" data-tone="action"><CheckCheck aria-hidden="true" /></span>
          <span className="bos-acc-moment-row">
            <strong>{t('accSignin.momentItem3')}</strong>
            <small>{t('accSignin.momentMeta3')}</small>
          </span>
          <span className="bos-acc-moment-stat">11:30</span>
        </li>
      </ul>
    </div>
  )
}

export function SignIn({
  brand,
  layout = 'split',
  title,
  subtitle,
  defaultEmail = '',
  lastMethod,
  providers = [],
  passkey = true,
  defaultExpanded = false,
  checkingSession = false,
  inAppBrowser,
  moment,
  behind,
  error: externalError,
  busy: externalBusy,
  onPasskey,
  onSendCode,
  onPassword,
  onProvider,
  onMethodChange,
  onForgot,
  foot,
  onCreateAccount,
  status,
  why,
  onRetry,
  readOnly,
  className,
}: SignInProps) {
  const t = useBosT()
  const emailId = useId()
  const pwId = useId()
  const [email, setEmail] = useState(defaultEmail)
  const [password, setPassword] = useState('')
  const [pending, setPending] = useState<string | null>(null)
  const [localError, setLocalError] = useState<AccessError | null>(null)
  const [moreOpen, setMoreOpen] = useState(defaultExpanded)

  const hasPasskey = Boolean(passkey)
  const hasPassword = Boolean(onPassword || (!onSendCode && !hasPasskey && providers.length === 0))
  const hasCode = Boolean(onSendCode)

  const defaultPrimary = ((): string => {
    if (lastMethod === 'passkey' && hasPasskey) return 'passkey'
    if (lastMethod === 'password' && hasPassword) return 'password'
    if (lastMethod === 'code' && hasCode) return 'code'
    if (lastMethod && providers.some((p) => p.id === lastMethod)) return `provider:${lastMethod}`
    if (hasPasskey) return 'passkey'
    if (hasPassword) return 'password'
    if (hasCode) return 'code'
    if (providers.length) return `provider:${providers[0]!.id}`
    return 'password'
  })()

  const [selectedPrimary, setSelectedPrimary] = useState<string | null>(null)
  const activeError = externalError ?? localError
  const isBusy = Boolean(externalBusy || pending || checkingSession)
  const showInAppNotice = inAppBrowser ?? isInAppBrowser()

  // Surface the email form automatically when a credential error arrives so the user can fix it directly.
  const errorForced = activeError?.kind === 'wrong_password' && hasPassword
    ? 'password'
    : activeError?.kind === 'wrong_code' && hasCode
      ? 'code'
      : null
  const primary = errorForced ?? selectedPrimary ?? defaultPrimary

  const selectMethod = (next: string) => {
    setSelectedPrimary(next)
    setLocalError(null)
    if (next === 'passkey' || next === 'password' || next === 'code') {
      onMethodChange?.(next)
    }
  }

  const runAction = async (key: string, fn: () => Promise<void>, fallback: AccessError['kind'] = 'generic') => {
    if (readOnly || isBusy) return
    setLocalError(null)
    setPending(key)
    try {
      await fn()
    } catch (err) {
      setLocalError(classifyAccessError(err, fallback))
    } finally {
      setPending(null)
    }
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (primary === 'code') {
      if (onSendCode) void runAction('code', () => onSendCode(email.trim()), 'generic')
    } else if (onPassword) {
      void runAction('password', () => onPassword(email.trim(), password), 'wrong_password')
    }
  }

  const isPrimaryLast = Boolean(lastMethod) && (
    primary === lastMethod || primary === `provider:${lastMethod}`
  )

  const primaryProvider = primary.startsWith('provider:')
    ? providers.find((p) => `provider:${p.id}` === primary) ?? null
    : null
  const otherProviders = providers.filter((p) => `provider:${p.id}` !== primary)
  const showAltPasskey = hasPasskey && primary !== 'passkey'
  const showAltPassword = hasPassword && primary !== 'password'
  const showAltCode = hasCode && primary !== 'code'
  const hasOtherWays = !readOnly && (showAltPasskey || showAltPassword || showAltCode || otherProviders.length > 0)

  const renderProviderButton = (provider: AccessProvider, isPrimary = false) => {
    const iconNode = pending === `provider:${provider.id}` ? <BusyIcon /> : provider.mark ?? provider.icon
    return (
      <Button
        key={provider.id}
        type="button"
        variant={isPrimary ? 'default' : 'outline'}
        className={isPrimary
          ? 'h-11 w-full justify-between gap-2 rounded-[10px] px-3.5 text-sm font-semibold max-sm:h-[46px]'
          : 'h-[42px] w-full justify-between gap-2 rounded-[10px] px-3.5 text-sm font-medium max-sm:h-[46px]'}
        disabled={isBusy}
        onClick={() => onProvider && void runAction(`provider:${provider.id}`, () => onProvider(provider.id))}
      >
        <span className="bos-acc-provider-left">
          {iconNode ? <span className="bos-acc-provider-mark" aria-hidden="true">{iconNode}</span> : null}
          <span dir="auto">{provider.label}</span>
        </span>
        {provider.note ? <span className="bos-acc-provider-note" dir="auto">{provider.note}</span> : null}
      </Button>
    )
  }

  const formBody = (
    <>
      <div className="bos-acc-head">
        <h1 dir="auto">{title ?? t('accSignin.title', { name: brand.name })}</h1>
        {subtitle ? <p dir="auto">{subtitle}</p> : null}
      </div>

      <div className="bos-acc-stack">
        {showInAppNotice ? (
          <div className="bos-acc-inapp" role="status">
            <b>{t('accSignin.inAppTitle')}</b>
            <p>{t('accSignin.inAppHint')}</p>
          </div>
        ) : null}

        {checkingSession ? (
          <p className="bos-acc-checking" role="status">
            <BusyIcon />
            <span>{t('accSignin.checkingSession')}</span>
          </p>
        ) : null}

        <AccessErrorBanner
          error={activeError}
          onForgot={onForgot ? () => onForgot(email.trim()) : undefined}
          onRetry={onRetry}
        />

        {isPrimaryLast && !readOnly ? (
          <p className="bos-acc-last-caption">{t('acc.lastUsed')}</p>
        ) : null}

        {primary === 'passkey' && !readOnly ? (
          <Button
            type="button"
            className="h-11 w-full gap-2 rounded-[10px] text-sm font-semibold max-sm:h-[46px]"
            disabled={isBusy}
            onClick={() => onPasskey && void runAction('passkey', onPasskey)}
          >
            {pending === 'passkey' ? <BusyIcon /> : <KeyRound aria-hidden="true" />}
            <span>{pending === 'passkey' ? t('accSignin.passkeyWait') : t('accSignin.passkey')}</span>
          </Button>
        ) : null}

        {primaryProvider && !readOnly ? renderProviderButton(primaryProvider, true) : null}

        {(primary === 'password' || primary === 'code' || readOnly) ? (
          <form className="bos-acc-form" onSubmit={handleSubmit} noValidate={false}>
            <div className="bos-acc-field">
              <div className="bos-acc-label-row">
                <label htmlFor={emailId}>{t('accSignin.email')}</label>
              </div>
              <Input
                id={emailId}
                name="email"
                type="email"
                value={email}
                onChange={(e) => { setEmail(e.target.value); if (localError) setLocalError(null) }}
                placeholder={t('accSignin.emailPlaceholder')}
                autoComplete="username webauthn"
                inputMode="email"
                required
                disabled={isBusy || readOnly}
                aria-invalid={activeError?.kind === 'wrong_password' || undefined}
                className="h-[42px] rounded-[10px] px-3 text-sm max-sm:h-[46px] max-sm:text-base"
              />
            </div>

            {primary === 'password' && !readOnly ? (
              <div className="bos-acc-field">
                <div className="bos-acc-label-row">
                  <label htmlFor={pwId}>{t('accSignin.password')}</label>
                  {onForgot ? (
                    <button type="button" className="bos-acc-link" disabled={isBusy} onClick={() => onForgot(email.trim())}>
                      {t('accSignin.forgot')}
                    </button>
                  ) : null}
                </div>
                <PasswordInput
                  id={pwId}
                  value={password}
                  onChange={(val) => { setPassword(val); if (localError) setLocalError(null) }}
                  autoComplete="current-password"
                  placeholder={t('accSignin.passwordPlaceholder')}
                  required
                  disabled={isBusy}
                  invalid={activeError?.kind === 'wrong_password'}
                />
              </div>
            ) : null}

            {!readOnly ? (
              <Button
                type="submit"
                className="h-11 w-full justify-center gap-2 rounded-[10px] text-sm font-semibold max-sm:h-[46px]"
                disabled={isBusy}
              >
                {pending === 'code' || pending === 'password' ? <BusyIcon /> : primary === 'code' ? <Mail aria-hidden="true" /> : null}
                <span>
                  {pending === 'code' || pending === 'password'
                    ? t('accSignin.working')
                    : primary === 'code'
                      ? t('accSignin.sendCode')
                      : t('accSignin.submit')}
                </span>
              </Button>
            ) : null}
          </form>
        ) : null}

        {hasOtherWays ? (
          <div className="bos-acc-more-ways">
            <button
              type="button"
              className="bos-acc-more-toggle"
              aria-expanded={moreOpen}
              onClick={() => setMoreOpen((v) => !v)}
            >
              <span>{moreOpen ? t('accSignin.hideOtherWays') : t('accSignin.otherWays')}</span>
              <ChevronDown aria-hidden="true" />
            </button>

            {moreOpen ? (
              <div className="bos-acc-more-list">
                {showAltPasskey ? (
                  <Button
                    type="button"
                    variant="outline"
                    className="h-[42px] w-full justify-start gap-2.5 rounded-[10px] px-3.5 text-sm font-medium max-sm:h-[46px]"
                    disabled={isBusy}
                    onClick={() => selectMethod('passkey')}
                  >
                    <KeyRound aria-hidden="true" />
                    <span>{t('accSignin.passkey')}</span>
                  </Button>
                ) : null}
                {showAltPassword ? (
                  <Button
                    type="button"
                    variant="outline"
                    className="h-[42px] w-full justify-start gap-2.5 rounded-[10px] px-3.5 text-sm font-medium max-sm:h-[46px]"
                    disabled={isBusy}
                    onClick={() => selectMethod('password')}
                  >
                    <span>{t('accSignin.modePassword')}</span>
                  </Button>
                ) : null}
                {showAltCode ? (
                  <Button
                    type="button"
                    variant="outline"
                    className="h-[42px] w-full justify-start gap-2.5 rounded-[10px] px-3.5 text-sm font-medium max-sm:h-[46px]"
                    disabled={isBusy}
                    onClick={() => selectMethod('code')}
                  >
                    <Mail aria-hidden="true" />
                    <span>{t('accSignin.modeCode')}</span>
                  </Button>
                ) : null}
                {otherProviders.map((provider) => renderProviderButton(provider, false))}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {onCreateAccount && !readOnly ? (
        <div className="bos-acc-foot">
          <span>{t('accSignin.noAccount')}</span>
          <button type="button" className="bos-acc-link" onClick={onCreateAccount}>
            {t('accSignin.create')}
          </button>
        </div>
      ) : null}
      {foot}
    </>
  )

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('accSignin.label')} height={520}>{() => (
      <main className={['bos bos-acc-page', className].filter(Boolean).join(' ')} data-layout={layout}>
        {layout === 'split' ? (
          <div className="bos-acc-split-grid">
            <section className="bos-acc-split-form">
              <BrandMark brand={brand} showNote />
              <div className="bos-acc-split-inner">{formBody}</div>
              <div aria-hidden="true" />
            </section>
            <aside className="bos-acc-split-side" aria-label={brand.name}>
              <DeepBackdrop behind={behind} ground="contour" />
              <div className="bos-acc-split-side-body">
                {moment ?? <DefaultMoment name={brand.name} />}
              </div>
              <div aria-hidden="true" />
            </aside>
          </div>
        ) : (
          <>
            {layout === 'picture' ? <DeepBackdrop behind={behind} ground="contour" /> : <DefaultRingBackdrop behind={behind} />}
            <section className="bos-acc-card">
              {layout === 'picture' && moment ? <div className="bos-acc-card-top">{moment}</div> : null}
              <BrandMark brand={brand} showNote />
              {formBody}
            </section>
          </>
        )}
      </main>
    )}</BosFrame>
  )
}
