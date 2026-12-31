// uihub: siso:bos-locked-screen
// Shared counter or tablet lock screen: big staff faces to tap, then a touch-first numeric PIN pad with keyboard
// support, wrong-PIN shake, too-many-tries countdown, offline notice, and never logging the PIN.
import { useState } from 'react'
import { useListen } from '../hooks/page.ts'
import { ArrowLeft, Delete } from 'lucide-react'
import { Button } from '@siso-blocks/ui'
import { Face, Scene } from '../art/index.ts'
import { BosFrame, MoreRow, useWindow } from '../core/frame.tsx'
import type { BosCommon } from '../core/types.ts'
import { useBosT } from './say.ts'
import {
  AccessErrorBanner,
  BrandMark,
  BusyIcon,
  DeepBackdrop,
  classifyAccessError,
  pinSlotCount,
  sanitizePinInput,
  type AccessError,
  type AccessPageShared,
} from './shell.tsx'
import './access.css'

export interface LockPerson {
  id: string
  name: string
  role?: string
  avatar?: string
}

export interface LockedScreenProps extends BosCommon, AccessPageShared {
  people: LockPerson[]
  /** Number of PIN digits (default 4). */
  pinLength?: number
  /** Pre-selected person id to open directly on the PIN pad. */
  defaultSelectedId?: string
  /** Optional clock display, e.g. "08:42". */
  time?: string
  /** Optional date line under the clock, such as "Wednesday". */
  date?: string
  onUnlock?: (personId: string, pin: string) => Promise<void>
  onUsePassword?: () => void
  /** Optional staff/support action to reset exhausted daily attempt limits. */
  onClearAttempts?: (personId: string) => Promise<void>
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const

export function LockedScreen({
  brand,
  behind,
  people,
  pinLength = 4,
  defaultSelectedId,
  time,
  date,
  error: externalError,
  busy: externalBusy,
  onUnlock,
  onUsePassword,
  onClearAttempts,
  status,
  why,
  onRetry,
  readOnly,
  className,
}: LockedScreenProps) {
  const t = useBosT()
  const [selectedId, setSelectedId] = useState<string | null>(defaultSelectedId ?? null)
  const [pin, setPin] = useState('')
  const [pending, setPending] = useState(false)
  const [clearing, setClearing] = useState(false)
  const [localError, setLocalError] = useState<AccessError | null>(null)
  const [shakeKey, setShakeKey] = useState(0)

  const slots = pinSlotCount(pinLength)
  const selected = people.find((p) => p.id === selectedId) ?? null
  const activeError = externalError ?? localError
  const isBusy = Boolean(externalBusy || pending || clearing)
  const { shown, total, step, showMore, hasMore } = useWindow(people, 8)

  const tryUnlock = async (personId: string, value: string) => {
    if (!onUnlock || isBusy || readOnly) return
    setLocalError(null)
    setPending(true)
    try {
      await onUnlock(personId, value)
    } catch (err) {
      setLocalError(classifyAccessError(err, 'wrong_pin'))
      setShakeKey((k) => k + 1)
      setPin('')
    } finally {
      setPending(false)
    }
  }

  const pressDigit = (digit: string) => {
    if (!selected || isBusy || readOnly || pin.length >= slots) return
    const clean = sanitizePinInput(digit, 1)
    if (!clean) return
    setLocalError(null)
    const next = sanitizePinInput(`${pin}${clean}`, slots)
    setPin(next)
    if (next.length === slots) {
      void tryUnlock(selected.id, next)
    }
  }

  const pastePin = (raw: string) => {
    if (!selected || isBusy || readOnly) return
    const next = sanitizePinInput(raw, slots)
    if (!next) return
    setLocalError(null)
    setPin(next)
    if (next.length === slots) {
      void tryUnlock(selected.id, next)
    }
  }

  const handleClearAttempts = async () => {
    if (!selected || !onClearAttempts || isBusy || readOnly) return
    setClearing(true)
    try {
      await onClearAttempts(selected.id)
      setLocalError(null)
      setPin('')
    } catch (err) {
      setLocalError(classifyAccessError(err, 'generic'))
    } finally {
      setClearing(false)
    }
  }

  const pressBack = () => {
    if (isBusy || readOnly || !pin.length) return
    setPin((prev) => prev.slice(0, -1))
  }

  const pressClear = () => {
    if (isBusy || readOnly) return
    setPin('')
    setLocalError(null)
  }

  const switchPerson = () => {
    if (isBusy) return
    setSelectedId(null)
    setPin('')
    setLocalError(null)
  }

  const typing = Boolean(selected) && !readOnly
  useListen('keydown', (e) => {
    if (e.key >= '0' && e.key <= '9') pressDigit(e.key)
    else if (e.key === 'Backspace') pressBack()
    else if (e.key === 'Escape') switchPerson()
  }, typing)
  useListen('paste', (e) => {
    const text = e.clipboardData?.getData('text') ?? ''
    if (!text) return
    e.preventDefault()
    pastePin(text)
  }, typing)

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('accLock.label')} height={520}>{() => (
      <main className={['bos bos-acc-lock', className].filter(Boolean).join(' ')}>
        <DeepBackdrop behind={behind} ground="waves" />

        <header className="bos-acc-lock-top">
          <BrandMark brand={brand} />
          {time || date ? (
            <div className="bos-acc-lock-clock">
              {time ? <b>{time}</b> : null}
              {date ? <small>{date}</small> : null}
            </div>
          ) : null}
        </header>

        <section className="bos-acc-lock-body">
          {!selected ? (
            <>
              <h1>{t('accLock.title')}</h1>
              {!people.length ? (
                <div className="bos-acc-ws-empty">
                  <Scene name="team" width={120} />
                  <p>{t('accLock.empty')}</p>
                </div>
              ) : (
                <>
                  <ul className="bos-acc-staff-grid">
                    {shown.map((person) => (
                      <li key={person.id}>
                        <button
                          type="button"
                          className="bos-acc-staff-tile"
                          disabled={readOnly}
                          onClick={() => { setSelectedId(person.id); setPin(''); setLocalError(null) }}
                        >
                          <Face name={person.name} src={person.avatar} size={68} />
                          <b dir="auto">{person.name}</b>
                          {person.role ? <small dir="auto">{person.role}</small> : null}
                        </button>
                      </li>
                    ))}
                  </ul>
                  {hasMore ? <MoreRow shown={shown.length} total={total} step={step} onMore={showMore} /> : null}
                </>
              )}
            </>
          ) : (
            <div className="bos-acc-pin-panel">
              <div className="bos-acc-pin-who">
                <Face name={selected.name} src={selected.avatar} size={76} />
                <b dir="auto">{selected.name}</b>
                <small>{pending ? t('accLock.unlocking') : t('accLock.enterPin', { count: slots })}</small>
              </div>

              <div
                key={shakeKey}
                className="bos-acc-pin-dots"
                data-shake={shakeKey > 0 || undefined}
                role="status"
                aria-label={t('accLock.dots', { filled: pin.length, total: slots })}
              >
                {Array.from({ length: slots }, (_, i) => (
                  <span key={i} data-filled={i < pin.length ? '' : undefined} />
                ))}
                {pending ? <BusyIcon /> : null}
              </div>

              <AccessErrorBanner error={activeError} onRetry={onRetry} />
              {activeError?.kind === 'too_many_tries' && onClearAttempts && !readOnly ? (
                <Button type="button" variant="outline" size="sm" disabled={isBusy} onClick={() => void handleClearAttempts()}>
                  {clearing ? <BusyIcon /> : null}
                  <span>{clearing ? t('accLock.clearingLimit') : t('accLock.clearLimit')}</span>
                </Button>
              ) : null}

              {!readOnly ? (
                <div className="bos-acc-keypad">
                  {KEYS.map((digit) => (
                    <button key={digit} type="button" className="bos-acc-key" disabled={isBusy} onClick={() => pressDigit(digit)}>
                      {digit}
                    </button>
                  ))}
                  <button type="button" className="bos-acc-key" data-kind="action" disabled={isBusy} onClick={pressClear}>
                    {t('accLock.clear')}
                  </button>
                  <button type="button" className="bos-acc-key" disabled={isBusy} onClick={() => pressDigit('0')}>
                    0
                  </button>
                  <button type="button" className="bos-acc-key" data-kind="action" disabled={isBusy} onClick={pressBack} aria-label={t('accLock.backspace')}>
                    <Delete aria-hidden="true" />
                  </button>
                </div>
              ) : null}

              {!readOnly ? (
                <Button type="button" variant="ghost" className="h-10 gap-2 rounded-[10px] px-4 text-sm text-[var(--sys-ink-muted)]" disabled={isBusy} onClick={switchPerson}>
                  <ArrowLeft aria-hidden="true" />
                  <span>{t('accLock.switchPerson')}</span>
                </Button>
              ) : null}
            </div>
          )}
        </section>

        <footer className="bos-acc-lock-foot">
          {onUsePassword && !readOnly ? (
            <button type="button" className="bos-acc-link" onClick={onUsePassword}>
              {t('accLock.usePassword')}
            </button>
          ) : null}
        </footer>
      </main>
    )}</BosFrame>
  )
}
