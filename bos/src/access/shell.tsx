// origin: siso build. Shared shell, types, brand mark, password meter and error banner for the access parts.
import { useState, type ReactNode } from 'react'
import { useCountdown } from '../hooks/time.ts'
import { CircleAlert, CloudOff, Clock3, Eye, EyeOff, KeyRound, LoaderCircle, TriangleAlert } from 'lucide-react'
import { Button, Input } from '@siso-blocks/ui'
import { Emblem, Scene, type SceneName } from '../art/index.ts'
import { Backdrop } from '../backdrops/backdrop.tsx'
import type { DrawnGroundName } from '../backdrops/types.ts'
import { useBosT } from './say.ts'
import './access.css'

/** Business identity shown at the front door. */
export interface AccessBrand {
  name: string
  /** Optional logo mark; falls back to an Emblem using the business's initials. */
  mark?: ReactNode
  /** The mark is a logo with the name in it: the name is not written beside it. */
  alone?: boolean
  /** Optional short line under the name, e.g. branch or trade. */
  note?: string
}

/** Company or federated sign-in button passed in as data. */
export interface AccessProvider {
  id: string
  label: string
  /** Provider's own logo mark; preferred over `icon` when supplied. */
  mark?: ReactNode
  icon?: ReactNode
  /** Optional short hint, e.g. "Company SSO". */
  note?: string
}

/** Common error shapes an auth screen can show calmly with a fix. */
export type AccessErrorKind = 'wrong_password' | 'wrong_code' | 'wrong_pin' | 'too_many_tries' | 'offline' | 'generic'

export interface AccessError {
  kind: AccessErrorKind
  /** Optional custom message from the host. */
  message?: string
  /** Optional seconds left before trying again (for too_many_tries). */
  retryAfterSeconds?: number
}

/** Props shared by full-page access screens. */
export interface AccessPageShared {
  brand: AccessBrand
  /** Custom background supplied by the host or backdrop picker. */
  behind?: ReactNode
  /** Controlled error state (useful for demos or server-driven pages). */
  error?: AccessError | null
  /** Controlled waiting state when a caller manages pending state externally. */
  busy?: boolean
}

const USER_ENUM_RE = /user not found|no account|unknown email|no such user|account not found|email not registered/i

/** Strip account-existence leaks so unknown email and wrong password return the exact same error shape. */
export function neutralizeAuthError(error: AccessError): AccessError {
  if (error.kind !== 'wrong_password') return error
  if (!error.message || USER_ENUM_RE.test(error.message)) {
    return { kind: 'wrong_password' }
  }
  return { kind: 'wrong_password' }
}

/** Detect restricted in-app chat/social webviews that often block camera capture or downloads. */
export function isInAppBrowser(userAgent?: string): boolean {
  const ua = userAgent ?? (typeof navigator !== 'undefined' ? navigator.userAgent : '')
  if (!ua) return false
  return /WhatsApp|Instagram|FBAN|FBAV|FB_IAB|Zalo|Line\/|BytedanceWebview|TikTok|Snapchat|; wv\)/i.test(ua)
}

/** Strip non-digits and clamp a PIN string to `maxDigits` (safe for paste and keypad input). */
export function sanitizePinInput(raw: string, maxDigits: number): string {
  const cap = Math.max(1, Math.floor(Number.isFinite(maxDigits) ? maxDigits : 4))
  return raw.replace(/\D/g, '').slice(0, cap)
}

/** Always render at least 4 PIN dot slots even if a caller passes a smaller value. */
export function pinSlotCount(pinLength: number): number {
  const n = Math.floor(Number.isFinite(pinLength) ? pinLength : 4)
  return Math.max(4, n)
}

/** Format saved document group names naturally ('ID', 'ID & selfie', 'ID, selfie & tax form'). */
export function joinDocNames(names: readonly string[], conj = '&'): string {
  const clean = names.map((s) => s.trim()).filter(Boolean)
  if (!clean.length) return ''
  if (clean.length === 1) return clean[0]!
  if (clean.length === 2) return `${clean[0]} ${conj} ${clean[1]}`
  return `${clean.slice(0, -1).join(', ')} ${conj} ${clean[clean.length - 1]}`
}

/** Cap an onboarding card headline at `max` characters on a word boundary when possible. */
export function clampStepHeadline(text: string, max = 90): string {
  const clean = text.trim().replace(/\s+/g, ' ')
  if (clean.length <= max) return clean
  const sliced = clean.slice(0, Math.max(1, max - 1))
  const sp = sliced.lastIndexOf(' ')
  const cut = sp > Math.floor(max * 0.5) ? sliced.slice(0, sp) : sliced
  return `${cut.replace(/[\s,;:–—-]+$/, '')}…`
}

/** Map a rejected promise into a user-facing access error without ever logging secrets. */
export function classifyAccessError(err: unknown, fallback: AccessErrorKind = 'generic'): AccessError {
  if (!err) return { kind: fallback }
  if (typeof err === 'object' && 'kind' in err && typeof (err as { kind: unknown }).kind === 'string') {
    const e = err as AccessError
    return neutralizeAuthError({ kind: e.kind, message: e.message, retryAfterSeconds: e.retryAfterSeconds })
  }
  const msg = err instanceof Error ? err.message : typeof err === 'string' ? err : ''
  const lower = msg.toLowerCase()
  const code = typeof err === 'object' && 'code' in err ? String((err as { code: unknown }).code).toLowerCase() : ''
  if (code.includes('offline') || code.includes('network') || lower.includes('offline') || lower.includes('network') || lower.includes('failed to fetch')) {
    return { kind: 'offline', message: msg || undefined }
  }
  if (code.includes('rate') || code.includes('many') || lower.includes('too many') || lower.includes('rate limit') || lower.includes('429')) {
    const retryAfter = typeof err === 'object' && 'retryAfterSeconds' in err ? Number((err as { retryAfterSeconds: unknown }).retryAfterSeconds) : undefined
    return { kind: 'too_many_tries', message: msg || undefined, retryAfterSeconds: Number.isFinite(retryAfter) && retryAfter! > 0 ? retryAfter : 30 }
  }
  if (code.includes('pin') || lower.includes('wrong pin') || lower.includes('invalid pin')) return { kind: 'wrong_pin', message: msg || undefined }
  if (code.includes('code') || lower.includes('wrong code') || lower.includes('invalid code') || lower.includes('expired code')) return { kind: 'wrong_code', message: msg || undefined }
  if (
    USER_ENUM_RE.test(msg)
    || code.includes('invalid')
    || code.includes('credential')
    || code.includes('password')
    || lower.includes('wrong password')
    || lower.includes('invalid')
  ) {
    return { kind: 'wrong_password' }
  }
  return { kind: fallback, message: msg || undefined }
}

/** First two initials of a business name for the fallback Emblem. */
export function brandLetters(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (!words.length) return 'B'
  if (words.length === 1) return words[0]!.slice(0, 2).toLocaleUpperCase()
  return (words[0]!.charAt(0) + words[1]!.charAt(0)).toLocaleUpperCase()
}

export function BrandMark({ brand, size = 34, showNote = false }: { brand: AccessBrand; size?: number; showNote?: boolean }) {
  return (
    <div className="bos-acc-brand">
      {brand.alone ? <span className="bos-acc-alone">{brand.mark}</span> : brand.mark ? <span className="bos-acc-mark" style={{ inlineSize: size, blockSize: size }}>{brand.mark}</span>
        : <Emblem shape="circle" mark={brandLetters(brand.name)} tone="action" size={size} />}
      <div className="bos-acc-brand-text">
        {brand.alone ? null : <span className="bos-acc-brand-name" dir="auto">{brand.name}</span>}
        {showNote && brand.note ? <small dir="auto">{brand.note}</small> : null}
      </div>
    </div>
  )
}

/** Architectural rings over a subtle drafted ground behind a centred card: pure hairlines, clearly visible, zero glow. */
export function DefaultRingBackdrop({ behind, ground = 'grid-dot' }: { behind?: ReactNode; scene?: SceneName; ground?: DrawnGroundName }) {
  if (behind) return <div className="bos-acc-behind bos-acc-behind-custom" aria-hidden="true">{behind}</div>
  return (
    <div className="bos-acc-behind bos-acc-rings" aria-hidden="true">
      <Backdrop value={{ kind: 'drawn', name: ground }} preview className="bos-acc-centre-ground" />
      <span className="bos-acc-ring bos-acc-ring-1" />
      <span className="bos-acc-ring bos-acc-ring-2" />
      <span className="bos-acc-ring bos-acc-ring-3" />
      <span className="bos-acc-ring bos-acc-ring-4" />
      <span className="bos-acc-ring-cross" />
    </div>
  )
}

/** Full-bleed deep look-coloured architectural ground for picture layout, split side panel, and locked screen. */
export function DeepBackdrop({ behind, ground = 'contour' }: { behind?: ReactNode; scene?: SceneName; ground?: DrawnGroundName }) {
  if (behind) return <div className="bos-acc-deep-bg bos-acc-behind-custom" aria-hidden="true">{behind}</div>
  return (
    <div className="bos-acc-deep-bg bos-acc-deep-pattern" aria-hidden="true">
      <Backdrop value={{ kind: 'drawn', name: ground }} side="dark" preview className="bos-acc-deep-ground" />
      <span className="bos-acc-arc bos-acc-arc-1" />
      <span className="bos-acc-arc bos-acc-arc-2" />
      <span className="bos-acc-arc bos-acc-arc-3" />
    </div>
  )
}

/** Inline calm error callout with retry for offline and countdown for too_many_tries. */
export function AccessErrorBanner({ error, onRetry, onForgot, className }: { error: AccessError | null | undefined; onRetry?: () => void; onForgot?: () => void; className?: string }) {
  const t = useBosT()
  const [left] = useCountdown(error?.kind === 'too_many_tries' ? (error.retryAfterSeconds ?? 30) : 0, true, error)

  if (!error) return null
  const tone = error.kind === 'offline' || error.kind === 'too_many_tries' ? 'warn' : 'crit'
  const Icon = error.kind === 'offline' ? CloudOff : error.kind === 'too_many_tries' ? Clock3 : error.kind === 'generic' ? TriangleAlert : CircleAlert
  const title = error.kind === 'wrong_password' ? t('acc.errWrongPass')
    : error.kind === 'wrong_code' ? t('acc.errWrongCode')
      : error.kind === 'wrong_pin' ? t('acc.errWrongPin')
        : error.kind === 'too_many_tries' ? t('acc.errTooMany')
          : error.kind === 'offline' ? t('acc.errOffline')
            : t('acc.errGeneric')
  const detail = error.message ?? (
    error.kind === 'wrong_password' ? t('acc.errWrongPassFix')
      : error.kind === 'wrong_code' ? t('acc.errWrongCodeFix')
        : error.kind === 'wrong_pin' ? t('acc.errWrongPinFix')
          : error.kind === 'too_many_tries' ? (left > 0 ? t('acc.errTooManyWait', { seconds: left }) : t('acc.errTooManyReady'))
            : error.kind === 'offline' ? t('acc.errOfflineFix')
              : t('acc.errGenericFix')
  )
  return (
    <div className={['bos-acc-alert', className].filter(Boolean).join(' ')} data-tone={tone} role="alert">
      <Icon aria-hidden="true" />
      <div className="bos-acc-alert-body">
        <b>{title}</b>
        <p>{detail}</p>
        {error.kind === 'wrong_password' && onForgot ? (
          <button type="button" className="bos-acc-alert-link" onClick={onForgot}>{t('acc.resetInstead')}</button>
        ) : null}
        {error.kind === 'offline' && onRetry ? (
          <button type="button" className="bos-acc-alert-link" onClick={onRetry}>{t('core.retry')}</button>
        ) : null}
      </div>
    </div>
  )
}

/** Password field with reveal toggle and Caps Lock detection. */
export function PasswordInput({
  id, value, onChange, autoComplete, placeholder, disabled, invalid, describedBy, required, autoFocus, name = 'password', onKeyDown,
}: {
  id: string
  value: string
  onChange: (value: string) => void
  autoComplete: 'current-password' | 'new-password'
  placeholder?: string
  disabled?: boolean
  invalid?: boolean
  describedBy?: string
  required?: boolean
  autoFocus?: boolean
  name?: string
  onKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void
}) {
  const t = useBosT()
  const [shown, setShown] = useState(false)
  const [caps, setCaps] = useState(false)
  const checkCaps = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (typeof e.getModifierState === 'function') setCaps(e.getModifierState('CapsLock'))
  }
  return (
    <div className="bos-acc-pw-wrap">
      <div className="bos-acc-pw">
        <Input
          id={id}
          name={name}
          type={shown ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          placeholder={placeholder}
          disabled={disabled}
          required={required}
          autoFocus={autoFocus}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          onKeyDown={(e) => { checkCaps(e); onKeyDown?.(e) }}
          onKeyUp={checkCaps}
          onBlur={() => setCaps(false)}
          className="h-[42px] rounded-[10px] px-3 pr-11 text-sm max-sm:h-[46px] max-sm:text-base"
        />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="absolute right-[3px] size-9 rounded-lg text-[var(--sys-ink-muted)] max-sm:size-[42px]"
          onClick={() => setShown((v) => !v)}
          aria-label={shown ? t('acc.hidePassword') : t('acc.showPassword')}
          aria-pressed={shown}
          disabled={disabled}
        >
          {shown ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
        </Button>
      </div>
      {caps ? <p className="bos-acc-caps" role="status"><KeyRound aria-hidden="true" />{t('acc.capsLock')}</p> : null}
    </div>
  )
}

export type PasswordCheckState = 'idle' | 'checking' | 'leaked' | 'ok' | 'offline'

/** Judges a password by length and an optional leaked-list callback — never by silly symbol rules. */
export function PasswordStrength({ password, leakState, minLength = 8, error }: { password: string; leakState?: PasswordCheckState; minLength?: number; /** Why it was refused: said here, in place of the running hint. */ error?: string | null }) {
  const t = useBosT()
  const len = password.length
  const score = len === 0 ? 0 : len < minLength ? 1 : len < Math.max(12, minLength + 2) ? 2 : len < 16 ? 3 : 4
  const tone = leakState === 'leaked' ? 'crit' : score <= 1 ? 'crit' : score === 2 ? 'warn' : 'ok'
  const label = leakState === 'checking' ? t('acc.pwChecking')
    : leakState === 'leaked' ? t('acc.pwLeaked')
      : leakState === 'offline' ? t('acc.pwCheckSkipped')
        : len === 0 ? t('acc.pwHint', { count: minLength })
          : score === 1 ? t('acc.pwShort', { count: minLength - len })
            : score === 2 ? t('acc.pwFair', { count: len })
              : score === 3 ? t('acc.pwGood', { count: len })
                : t('acc.pwStrong', { count: len })
  const bars = leakState === 'leaked' ? 1 : score
  return (
    <div className="bos-acc-meter" data-tone={len || leakState === 'leaked' ? tone : 'idle'}>
      <div className="bos-acc-meter-bars" aria-hidden="true">
        {[1, 2, 3, 4].map((n) => <span key={n} data-on={bars >= n || undefined} />)}
      </div>
      {error ? <p className="bos-acc-meter-text" role="alert" style={{ color: 'var(--sys-crit-ink)' }}>{error}</p> : <p className="bos-acc-meter-text" role="status">
        {leakState === 'checking' ? <LoaderCircle className="bos-acc-spin" aria-hidden="true" /> : null}
        <span>{label}</span>
      </p>}
    </div>
  )
}

/** Tiny inline spinner label helper for promise buttons. */
export function BusyIcon() {
  return <LoaderCircle className="bos-acc-spin" aria-hidden="true" />
}
