// uihub: siso:bos-code-entry
// Six verification boxes that take typing, pasting, SMS autofill (one-time-code), backspace and arrow keys properly.
// Counts down to send again, names where the code went, lets you change it, and never logs the code.
import { useRef, useState, type ClipboardEvent, type FormEvent, type KeyboardEvent } from 'react'
import { useCountdown } from '../hooks/time.ts'
import { Button } from '@siso-blocks/ui'
import { BosFrame } from '../core/frame.tsx'
import type { BosCommon } from '../core/types.ts'
import { useBosT } from './say.ts'
import {
  AccessErrorBanner,
  BusyIcon,
  classifyAccessError,
  type AccessError,
} from './shell.tsx'
import './access.css'

const LENGTH = 6
const digitsOnly = (value: string) => value.replace(/\D/g, '').slice(0, LENGTH)

export interface CodeEntryProps extends BosCommon {
  /** Address the code was sent to (email or masked phone). */
  sentTo: string
  /** Optional custom heading. */
  title?: string
  /** Seconds before another code can be sent (default 45). */
  resendSeconds?: number
  /** Controlled error state. */
  error?: AccessError | null
  /** Auto-submit once all 6 digits are entered (default true). */
  autoSubmit?: boolean
  onSubmit?: (code: string) => Promise<void>
  onResend?: () => Promise<void>
  onChangeAddress?: () => void
}

export function CodeEntry({
  sentTo,
  title,
  resendSeconds = 45,
  error: externalError,
  autoSubmit = true,
  onSubmit,
  onResend,
  onChangeAddress,
  status,
  why,
  onRetry,
  readOnly,
  className,
}: CodeEntryProps) {
  const t = useBosT()
  const [digits, setDigits] = useState<string[]>(() => Array(LENGTH).fill(''))
  const [secondsLeft, setSecondsLeft] = useCountdown(resendSeconds)
  const [pending, setPending] = useState<'verify' | 'resend' | null>(null)
  const [resent, setResent] = useState(false)
  const [localError, setLocalError] = useState<AccessError | null>(null)
  const [shakeKey, setShakeKey] = useState(0)
  const inputs = useRef<(HTMLInputElement | null)[]>([])

  const activeError = externalError ?? localError
  const isBusy = Boolean(pending)
  const code = digits.join('')
  const complete = code.length === LENGTH

  const focusBox = (index: number) => {
    const safe = Math.max(0, Math.min(LENGTH - 1, index))
    inputs.current[safe]?.focus()
    inputs.current[safe]?.select()
  }

  const submitCode = async (value: string) => {
    if (!onSubmit || readOnly || isBusy || value.length !== LENGTH) return
    setLocalError(null)
    setResent(false)
    setPending('verify')
    try {
      await onSubmit(value)
    } catch (err) {
      setLocalError(classifyAccessError(err, 'wrong_code'))
      setShakeKey((k) => k + 1)
    } finally {
      setPending(null)
    }
  }

  const applyDigits = (startIndex: number, raw: string) => {
    const clean = digitsOnly(raw)
    if (!clean) return
    setLocalError(null)
    setDigits((prev) => {
      const next = [...prev]
      for (let i = 0; i < clean.length && startIndex + i < LENGTH; i++) {
        next[startIndex + i] = clean[i]!
      }
      const joined = next.join('')
      if (autoSubmit && joined.length === LENGTH && startIndex + clean.length >= LENGTH) {
        queueMicrotask(() => void submitCode(joined))
      }
      return next
    })
    focusBox(Math.min(LENGTH - 1, startIndex + clean.length))
  }

  const handleChange = (index: number, value: string) => {
    if (readOnly || isBusy) return
    const clean = digitsOnly(value)
    if (!clean) {
      setDigits((prev) => {
        const next = [...prev]
        next[index] = ''
        return next
      })
      return
    }
    if (clean.length > 1) {
      applyDigits(index === 0 ? 0 : index, clean)
      return
    }
    setLocalError(null)
    setDigits((prev) => {
      const next = [...prev]
      next[index] = clean
      const joined = next.join('')
      if (autoSubmit && joined.length === LENGTH) {
        queueMicrotask(() => void submitCode(joined))
      }
      return next
    })
    if (index < LENGTH - 1) focusBox(index + 1)
  }

  const handleKeyDown = (index: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (digits[index]) {
        setDigits((prev) => { const next = [...prev]; next[index] = ''; return next })
      } else if (index > 0) {
        e.preventDefault()
        setDigits((prev) => { const next = [...prev]; next[index - 1] = ''; return next })
        focusBox(index - 1)
      }
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault()
      focusBox(index - 1)
    } else if (e.key === 'ArrowRight') {
      e.preventDefault()
      focusBox(index + 1)
    } else if (e.key === 'Home') {
      e.preventDefault()
      focusBox(0)
    } else if (e.key === 'End') {
      e.preventDefault()
      focusBox(LENGTH - 1)
    }
  }

  const handlePaste = (index: number, e: ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData('text')
    const clean = digitsOnly(text)
    if (!clean) return
    e.preventDefault()
    applyDigits(clean.length >= LENGTH ? 0 : index, clean)
  }

  const handleResend = async () => {
    if (!onResend || secondsLeft > 0 || isBusy || readOnly) return
    setLocalError(null)
    setResent(false)
    setPending('resend')
    try {
      await onResend()
      setDigits(Array(LENGTH).fill(''))
      setSecondsLeft(Math.max(1, resendSeconds))
      setResent(true)
      focusBox(0)
    } catch (err) {
      setLocalError(classifyAccessError(err, 'generic'))
    } finally {
      setPending(null)
    }
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    void submitCode(code)
  }

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('accCode.label')} height={260}>{() => (
      <form className={['bos bos-acc-code', className].filter(Boolean).join(' ')} onSubmit={handleSubmit}>
        <div className="bos-acc-code-head">
          <h2>{title ?? t('accCode.title')}</h2>
          <p className="bos-acc-code-to">
            <span>{t('accCode.sentTo', { address: sentTo })}</span>
            {onChangeAddress && !readOnly ? (
              <button type="button" className="bos-acc-link" onClick={onChangeAddress}>
                {t('accCode.change')}
              </button>
            ) : null}
          </p>
        </div>

        <AccessErrorBanner error={activeError} onRetry={onRetry} />

        <div
          key={shakeKey}
          className="bos-acc-otp-row"
          role="group"
          aria-label={t('accCode.group')}
          data-shake={shakeKey > 0 || undefined}
        >
          {digits.map((digit, index) => (
            <input
              key={index}
              ref={(el) => { inputs.current[index] = el }}
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              autoComplete={index === 0 ? 'one-time-code' : 'off'}
              maxLength={index === 0 ? LENGTH : 1}
              value={digit}
              disabled={isBusy || readOnly}
              aria-label={t('accCode.digit', { n: index + 1, total: LENGTH })}
              aria-invalid={activeError?.kind === 'wrong_code' || undefined}
              data-filled={digit ? '' : undefined}
              className="bos-acc-otp-box"
              onChange={(e) => handleChange(index, e.target.value)}
              onKeyDown={(e) => handleKeyDown(index, e)}
              onPaste={(e) => handlePaste(index, e)}
              onFocus={(e) => e.currentTarget.select()}
            />
          ))}
        </div>

        <p className="bos-acc-field-hint">{t('accCode.pasteHint')}</p>

        {!readOnly ? (
          <Button
            type="submit"
            className="h-11 w-full justify-center gap-2 rounded-[10px] text-sm font-semibold max-sm:h-[46px]"
            disabled={isBusy || !complete}
          >
            {pending === 'verify' ? <BusyIcon /> : null}
            <span>{pending === 'verify' ? t('accCode.verifying') : t('accCode.verify')}</span>
          </Button>
        ) : null}

        {!readOnly ? (
          <div className="bos-acc-code-meta">
            {resent ? <span className="bos-acc-code-resent" role="status">{t('accCode.resent')}</span> : <span />}
            {secondsLeft > 0 ? (
              <span>{t('accCode.resendWait', { seconds: secondsLeft })}</span>
            ) : (
              <button type="button" className="bos-acc-link" disabled={isBusy} onClick={() => void handleResend()}>
                {pending === 'resend' ? t('accCode.resending') : t('accCode.resend')}
              </button>
            )}
          </div>
        ) : null}
      </form>
    )}</BosFrame>
  )
}
