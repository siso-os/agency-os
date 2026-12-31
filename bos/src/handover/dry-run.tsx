// uihub: siso:bos-dry-run
// "What would have happened": before switching an automation on, runs a pure judge(row, limits) over real past rows
// and shows finished alone, asked (grouped by reason, expandable), and wrong vs what people really did.
// Sliding the limit moves those numbers live; only then the switch.
import { useMemo, useState } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { Money, StatusBadge, Switch, formatNumber } from '@siso-blocks/ui'
import { Scene } from '../art/scenes.tsx'
import { BosFrame, Trunc } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import {
  splitDryRun,
  type DryRunJudgement,
  type DryRunLimits,
  type DryRunRow,
} from './engine.ts'
import './handover.css'

export interface DryRunProps<R extends DryRunRow = DryRunRow> extends BosCommon {
  /** Automation name, e.g. "Auto-approve small part returns". */
  title: string
  /** Past real rows to replay without side effects. */
  rows: readonly R[]
  /** Pure rule function supplied by the host. */
  judge: (row: R, limits: DryRunLimits) => DryRunJudgement
  /** Starting limit bounds. */
  initialLimits: DryRunLimits
  /** Slider bounds in whole minor units (integer). */
  minMinor?: number
  maxMinor?: number
  stepMinor?: number
  /** Whether the automation is currently switched on. */
  enabled?: boolean
  /** Called when the owner switches the automation on/off. */
  onToggle?: (enabled: boolean, limits: DryRunLimits) => void | 'ok' | 'refused' | Promise<'ok' | 'refused'>
}

export function DryRun<R extends DryRunRow = DryRunRow>({
  title,
  rows,
  judge,
  initialLimits,
  minMinor = 0,
  maxMinor = 1_000_000,
  stepMinor = 25_000,
  enabled = false,
  onToggle,
  readOnly,
  status,
  why,
  onRetry,
  className,
}: DryRunProps<R>) {
  const t = useBosT()
  const [limitMinor, setLimitMinor] = useState(initialLimits.perActionMinor)
  const [openReason, setOpenReason] = useState<string | null>(null)
  const [openWrong, setOpenWrong] = useState(false)
  const [isOn, setIsOn] = useState(enabled)
  const [hasAdjusted, setHasAdjusted] = useState(enabled)
  const [busy, setBusy] = useState(false)

  const limits: DryRunLimits = useMemo(
    () => ({ ...initialLimits, perActionMinor: limitMinor }),
    [initialLimits, limitMinor],
  )
  const result = useMemo(() => splitDryRun(rows, limits, judge), [rows, limits, judge])

  const handleToggle = async (next: boolean) => {
    if (readOnly || busy || !onToggle) return
    setBusy(true)
    try {
      const outcome = await onToggle(next, limits)
      if (outcome !== 'refused') setIsOn(next)
    } finally {
      setBusy(false)
    }
  }

    const rowLabel = (n: number) => (n === 1 ? t('ho.dry.rowOne') : t('ho.dry.rowsCount', { count: formatNumber(n) }))

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('ho.dry.label')} height={300}>
      {() => (
        <section className={['bos bos-ho', className].filter(Boolean).join(' ')} aria-label={title}>
          <header className="bos-ho-head">
            <div>
              <h3 className="bos-ho-title">{title}</h3>
              <span className="bos-ho-muted">{t('ho.dry.label')}</span>
            </div>
            <div className="bos-ho-big" aria-live="polite">
              {result.autoDonePct == null ? '—' : `${result.autoDonePct}%`}
            </div>
          </header>

          {!rows.length ? (
            <div className="bos-ho-empty">
              <Scene name="empty" width={112} />
              <p>{t('ho.dry.empty')}</p>
            </div>
          ) : (
            <>
              <div className="bos-ho-dry-stats" aria-live="polite">
                <div className="bos-ho-dry-stat" data-tone="ok">
                  <span>{t('ho.dry.autoDone')}</span>
                  <b>{formatNumber(result.done.length)}</b>
                  <span className="bos-ho-faint">
                    {result.autoDonePct == null ? '—' : t('ho.dry.ofRows', { pct: result.autoDonePct, count: formatNumber(result.activeTotal) })}
                  </span>
                </div>
                <div className="bos-ho-dry-stat" data-tone="warn">
                  <span>{t('ho.dry.wouldAsk')}</span>
                  <b>{formatNumber(result.ask.length)}</b>
                  <span className="bos-ho-faint">{rowLabel(result.ask.length)}</span>
                </div>
                <div className="bos-ho-dry-stat">
                  <span>{t('ho.dry.inactive')}</span>
                  <b>{formatNumber(result.inactive.length)}</b>
                  <span className="bos-ho-faint">{rowLabel(result.inactive.length)}</span>
                </div>
                <div className="bos-ho-dry-stat" data-tone={result.wrong.length > 0 ? 'crit' : undefined}>
                  <span>{t('ho.dry.wrong')}</span>
                  <b>{result.comparedCount > 0 ? formatNumber(result.wrong.length) : '—'}</b>
                  <span className="bos-ho-faint">
                    {result.comparedCount > 0 ? rowLabel(result.comparedCount) : '—'}
                  </span>
                </div>
              </div>

              <div className="bos-ho-dry-slider">
                <div className="bos-ho-dry-slider-head">
                  <label htmlFor={`dry-limit-${title}`}>{t('ho.dry.limit')}</label>
                  <strong className="bos-ho-num">
                    {t('ho.dry.limitValue', { amount: '' }).trim()} <Money value={limitMinor} />
                  </strong>
                </div>
                <input
                  id={`dry-limit-${title}`}
                  type="range"
                  className="bos-ho-dry-range"
                  min={minMinor}
                  max={maxMinor}
                  step={stepMinor}
                  value={limitMinor}
                  disabled={readOnly}
                  onChange={(e) => {
                    setLimitMinor(Number(e.target.value))
                    setHasAdjusted(true)
                  }}
                />
              </div>

              <div className="bos-ho-dry-reasons">
                <h4>{t('ho.dry.reasonsTitle')}</h4>
                {!result.reasons.length ? (
                  <p className="bos-ho-muted" style={{ margin: 0 }}>{t('ho.dry.noReasons')}</p>
                ) : (
                  result.reasons.map((group) => {
                    const isOpen = openReason === group.reason
                    const rowLabel = (n: number) => (n === 1 ? t('ho.dry.rowOne') : t('ho.dry.rowsCount', { count: formatNumber(n) }))

  return (
                      <div key={group.reason} className="bos-ho-dry-acc">
                        <button
                          type="button"
                          className="bos-ho-dry-acc-btn"
                          aria-expanded={isOpen}
                          onClick={() => setOpenReason(isOpen ? null : group.reason)}
                        >
                          <span className="bos-ho-banner-text">
                            {isOpen ? <ChevronDown size={15} aria-hidden="true" /> : <ChevronRight size={15} aria-hidden="true" />}
                            <span>{group.reason}</span>
                          </span>
                          <StatusBadge tone="warn">{rowLabel(group.count)}</StatusBadge>
                        </button>
                        {isOpen ? (
                          <ul className="bos-ho-dry-rows">
                            {group.rows.slice(0, 8).map((row) => (
                              <li key={row.id}>
                                <span><Trunc>{row.label}</Trunc></span>
                                <span className="bos-ho-num">
                                  {row.amountMinor != null ? <Money value={row.amountMinor} /> : null}
                                </span>
                              </li>
                            ))}
                          </ul>
                        ) : null}
                      </div>
                    )
                  })
                )}

                {result.wrong.length > 0 ? (
                  <div className="bos-ho-dry-acc">
                    <button
                      type="button"
                      className="bos-ho-dry-acc-btn"
                      aria-expanded={openWrong}
                      onClick={() => setOpenWrong((v) => !v)}
                    >
                      <span className="bos-ho-banner-text">
                        {openWrong ? <ChevronDown size={15} aria-hidden="true" /> : <ChevronRight size={15} aria-hidden="true" />}
                        <span>{t('ho.dry.wrongTitle')}</span>
                      </span>
                      <StatusBadge tone="crit">{rowLabel(result.wrong.length)}</StatusBadge>
                    </button>
                    {openWrong ? (
                      <ul className="bos-ho-dry-rows">
                        {result.wrong.slice(0, 8).map((row) => (
                          <li key={row.id}>
                            <span><Trunc>{row.label}</Trunc></span>
                            <span className="bos-ho-faint">
                              {row.actual ? t('ho.dry.actual', { state: t(`ho.dry.verdict.${row.actual}`) }) : '—'}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </div>
                ) : null}
              </div>

              {!readOnly && onToggle ? (
                <footer className="bos-ho-dry-switch">
                  <div>
                    <strong>{isOn ? t('ho.dry.enabled') : t('ho.dry.off')}</strong>
                    <div className="bos-ho-faint">{t('ho.dry.confirmNote')}</div>
                  </div>
                  <Switch
                    checked={isOn}
                    disabled={busy || (!hasAdjusted && !isOn)}
                    label={t('ho.dry.enable')}
                    onCheckedChange={(checked) => void handleToggle(Boolean(checked))}
                  />
                </footer>
              ) : null}
            </>
          )}
        </section>
      )}
    </BosFrame>
  )
}
