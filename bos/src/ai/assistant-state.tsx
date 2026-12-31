// uihub: siso:bos-assistant-state
// Self-contained visual state emblems for an assistant colleague (asleep, reading, thinking, talking, problem,
// reconnecting, stopped, tip) plus clear "stopped" and "could not" action cards using plain-language error copy with
// zero vendor names or status codes. Honours prefers-reduced-motion and --sys roles only.
import { Play, Pencil, RotateCcw } from 'lucide-react'
import { Button, getLocale } from '@siso-blocks/ui'
import { BosFrame } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { plainAiError, type AiErrorKind } from './guards.ts'
import './ai.css'

export type AssistantMood =
  | 'asleep'
  | 'reading'
  | 'thinking'
  | 'talking'
  | 'problem'
  | 'reconnecting'
  | 'stopped'
  | 'tip'

export interface AssistantStateProps extends BosCommon {
  state: AssistantMood
  /** Optional custom heading; falls back to the state's plain-language label. */
  title?: string
  /** Optional plain description; for problem/reconnecting defaults via plainAiError(errorKind). */
  detail?: string
  /** Plain error class so vendor names and HTTP codes never leak. (#314) */
  errorKind?: AiErrorKind
  /** Optional action callbacks depending on state. */
  onResume?: () => void
  onEditPrompt?: () => void
  compact?: boolean
}

function StateEmblem({ state, size = 56 }: { state: AssistantMood; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className="bos-astate-svg"
      data-state={state}
      aria-hidden="true"
    >
      <rect x="10" y="16" width="44" height="36" rx="14" className="bos-asvg-body" />
      <path d="M32 16V9" className="bos-asvg-stem" />
      <circle cx="32" cy="7.5" r="3.5" className="bos-asvg-dot" />
      <rect x="18" y="25" width="28" height="17" rx="8" className="bos-asvg-face" />

      {state === 'asleep' ? (
        <>
          <path d="M23 34c2 2 4 2 6 0M35 34c2 2 4 2 6 0" className="bos-asvg-ink" />
          <path d="M47 11h6l-6 6h6" className="bos-asvg-accent-stroke" />
        </>
      ) : null}

      {state === 'reading' ? (
        <>
          <circle cx="26" cy="33.5" r="2.2" className="bos-asvg-eye" />
          <circle cx="38" cy="33.5" r="2.2" className="bos-asvg-eye" />
          <path d="M19 52h26v6H19z" className="bos-asvg-page" />
          <path d="M23 55h18" className="bos-asvg-scan" />
        </>
      ) : null}

      {state === 'thinking' ? (
        <>
          <circle cx="25" cy="33.5" r="2" className="bos-asvg-eye bos-asvg-pulse-1" />
          <circle cx="32" cy="33.5" r="2" className="bos-asvg-eye bos-asvg-pulse-2" />
          <circle cx="39" cy="33.5" r="2" className="bos-asvg-eye bos-asvg-pulse-3" />
        </>
      ) : null}

      {state === 'talking' ? (
        <>
          <rect x="23" y="30" width="3" height="7" rx="1.5" className="bos-asvg-bar" />
          <rect x="30.5" y="28" width="3" height="11" rx="1.5" className="bos-asvg-bar" />
          <rect x="38" y="31" width="3" height="5" rx="1.5" className="bos-asvg-bar" />
        </>
      ) : null}

      {state === 'problem' ? (
        <>
          <path d="M23 30.5l5 5M28 30.5l-5 5M36 30.5l5 5M41 30.5l-5 5" className="bos-asvg-crit" />
          <circle cx="49" cy="47" r="9" className="bos-asvg-badge-crit" />
          <path d="M49 43v5M49 51.5v.5" className="bos-asvg-badge-pen" />
        </>
      ) : null}

      {state === 'reconnecting' ? (
        <>
          <circle cx="26" cy="33.5" r="2" className="bos-asvg-eye" />
          <circle cx="38" cy="33.5" r="2" className="bos-asvg-eye" />
          <path d="M45 48a7 7 0 1 1 5 6.7" className="bos-asvg-spin" />
        </>
      ) : null}

      {state === 'stopped' ? (
        <>
          <rect x="24" y="30" width="16" height="7" rx="2" className="bos-asvg-stopped" />
          <circle cx="49" cy="47" r="9" className="bos-asvg-badge-quiet" />
          <rect x="45.5" y="43.5" width="7" height="7" rx="1.5" className="bos-asvg-badge-pen" />
        </>
      ) : null}

      {state === 'tip' ? (
        <>
          <circle cx="26" cy="33" r="2.2" className="bos-asvg-eye" />
          <circle cx="38" cy="33" r="2.2" className="bos-asvg-eye" />
          <path d="M28 38c2.5 2 5.5 2 8 0" className="bos-asvg-ink" />
          <path d="M51 8l2 4.5 4.5 2-4.5 2-2 4.5-2-4.5-4.5-2 4.5-2z" className="bos-asvg-dot" />
        </>
      ) : null}
    </svg>
  )
}

export function AssistantState({
  state,
  title,
  detail,
  errorKind,
  onResume,
  onEditPrompt,
  onRetry,
  compact,
  status,
  why,
  readOnly,
  className,
}: AssistantStateProps) {
  const t = useBosT()
  const locale = getLocale() === 'en' ? 'en' : 'vi'
  const isErrorLike = state === 'problem' || state === 'reconnecting'
  const heading = title ?? t(`astate.${state}`)
  const copy = detail ?? (errorKind ? plainAiError(errorKind, locale) : t(`astate.help.${state}`))

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('astate.label')} height={compact ? 88 : 132}>
      {() => (
        <section
          className={['bos bos-astate', className].filter(Boolean).join(' ')}
          data-state={state}
          data-compact={compact || undefined}
          role={state === 'problem' ? 'alert' : 'status'}
          aria-live={state === 'problem' ? 'assertive' : 'polite'}
        >
          <StateEmblem state={state} size={compact ? 44 : 58} />
          <div className="bos-astate-copy">
            <h3>{heading}</h3>
            <p dir="auto">{copy}</p>
            {!readOnly && (state === 'stopped' || isErrorLike) ? (
              <div className="bos-astate-actions">
                {state === 'stopped' && onResume ? (
                  <Button size="sm" onClick={onResume}>
                    <Play size={13} aria-hidden="true" />
                    {t('astate.continue')}
                  </Button>
                ) : null}
                {state === 'stopped' && onEditPrompt ? (
                  <Button size="sm" variant="outline" onClick={onEditPrompt}>
                    <Pencil size={13} aria-hidden="true" />
                    {t('astate.editPrompt')}
                  </Button>
                ) : null}
                {isErrorLike && onRetry ? (
                  <Button size="sm" variant="outline" onClick={onRetry}>
                    <RotateCcw size={13} aria-hidden="true" />
                    {t('core.retry')}
                  </Button>
                ) : null}
              </div>
            ) : null}
          </div>
        </section>
      )}
    </BosFrame>
  )
}
