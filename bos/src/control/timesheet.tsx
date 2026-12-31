// uihub: siso:bos-timesheet
// A week per person: over 24 hours in a day is refused before write/submit, the pay rate freezes when submitted,
// and sending a week back requires a reason and unlocks recalculation against the live rate.
import { useMemo, useState } from 'react'
import { Check, Lock, LockOpen, RotateCcw, Send, TriangleAlert } from 'lucide-react'
import { Button, Money, formatNumber, formatVnDate, formatVnDateTime } from '@siso-blocks/ui'
import { BosFrame, Trunc } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import {
  MAX_DAY_HOURS,
  checkTimesheetDays,
  effectivePayTotal,
  type PayPeriod,
  type PayPeriodState,
} from './timesheet-core.ts'
import './control.css'

export interface TimesheetProps extends BosCommon {
  period: PayPeriod
  /** Current live rate in whole minor units per hour. Used when draft; ignored once frozen on submit. */
  liveRatePerHour: number
  /** Current live commission in basis points (100 bps = 1%). Used when draft; ignored once frozen. */
  liveCommissionBps?: number
  /** Called when user changes hours on a day (host validates/saves; values > 24 are refused). */
  onChangeHours?: (dayId: string, hours: number) => void
  /** Submit the week (freezes rate and total). Disabled when any day exceeds 24h. */
  onSubmit?: () => void
  /** Approve a submitted week (keeps frozen rate). */
  onApprove?: () => void
  /** Send back a submitted week with a mandatory reason (unlocks rate recalculation). */
  onReject?: (reason: string) => void
}

const STATE_TONE: Record<PayPeriodState, 'quiet' | 'info' | 'ok' | 'money'> = {
  draft: 'quiet',
  submitted: 'info',
  approved: 'ok',
  paid: 'money',
}

export function Timesheet({
  period, liveRatePerHour, liveCommissionBps = 0,
  onChangeHours, onSubmit, onApprove, onReject,
  readOnly, status, why, onRetry, className,
}: TimesheetProps) {
  const t = useBosT()
  const [rejectOpen, setRejectOpen] = useState(false)
  const [rejectText, setRejectText] = useState('')

  const dayErrors = useMemo(() => checkTimesheetDays(period.days), [period.days])
  const badDays = useMemo(() => new Set(dayErrors.filter((e) => !e.ok).map((e) => e.day)), [dayErrors])
  const pay = useMemo(
    () => effectivePayTotal(period, liveRatePerHour, liveCommissionBps),
    [period, liveRatePerHour, liveCommissionBps],
  )
  const effective = (status ?? 'ready') === 'ready' && !period.days.length ? 'empty' : status

  const canEdit = !readOnly && period.state === 'draft' && !!onChangeHours
  const canSubmit = !readOnly && period.state === 'draft' && !!onSubmit && dayErrors.length === 0
  const canApprove = !readOnly && period.state === 'submitted' && !!onApprove && dayErrors.length === 0
  const canReject = !readOnly && period.state === 'submitted' && !!onReject

  const handleConfirmReject = () => {
    const trimmed = rejectText.trim()
    if (!trimmed || !onReject) return
    onReject(trimmed)
    setRejectText('')
    setRejectOpen(false)
  }

  return (
    <BosFrame status={effective} why={why} onRetry={onRetry} label={t('sheet.label')} height={340}>
      {() => (
        <section className={['bos bos-sheet', className].filter(Boolean).join(' ')} aria-label={t('sheet.label')}>
          <header className="bos-sheet-head">
            <div className="bos-sheet-who">
              <h1 className="bos-ctl-display"><Trunc>{period.personName}</Trunc></h1>
              <div className="bos-sheet-meta">
                <span className="bos-sub bos-num">{t('sheet.weekOf', { date: formatVnDate(period.weekStart) })}</span>
                <span className="bos-chip" data-tone={STATE_TONE[period.state]}>{t(`sheet.state.${period.state}`)}</span>
                <span className="bos-chip" data-tone={pay.frozen ? 'info' : 'quiet'}>
                  {pay.frozen ? <Lock size={12} aria-hidden="true" /> : <LockOpen size={12} aria-hidden="true" />}
                  <span>{pay.frozen && period.frozen ? t('sheet.frozenAt', { at: formatVnDateTime(period.frozen.frozenAt) }) : t('sheet.liveRate')}</span>
                </span>
              </div>
            </div>
            <div className="bos-sheet-total-box">
              <span className="bos-sub">{t('sheet.totalPay')}</span>
              <span className="bos-sheet-pay"><Money value={pay.totalMinor} tone="auto" /></span>
            </div>
          </header>

          {dayErrors.length > 0 ? (
            <div className="bos-sheet-error" role="alert">
              <TriangleAlert size={16} aria-hidden="true" />
              <span><strong>{t('sheet.over24')}.</strong> {t('sheet.over24Hint')}</span>
            </div>
          ) : null}

          {period.rejectReason && period.state === 'draft' ? (
            <div className="bos-sheet-reject-note" role="status">
              <RotateCcw size={14} aria-hidden="true" />
              <span>{t('sheet.rejectedNote', { reason: period.rejectReason })}</span>
            </div>
          ) : null}

          <div className="bos-sheet-grid" role="group" aria-label={t('sheet.hours')}>
            {period.days.map((day) => {
              const bad = badDays.has(day.day)
              return (
                <div key={day.id} className="bos-sheet-day" data-bad={bad ? 'true' : undefined}>
                  <div>
                    <div className="bos-sheet-day-label">{formatVnDate(day.day)}</div>
                    {day.note ? <div className="bos-sub"><Trunc>{day.note}</Trunc></div> : null}
                  </div>
                  {canEdit ? (
                    <input
                      type="number"
                      className="bos-sheet-hours-in"
                      min={0}
                      max={MAX_DAY_HOURS}
                      step={0.25}
                      value={day.hours}
                      aria-invalid={bad || undefined}
                      aria-label={`${formatVnDate(day.day)} ${t('sheet.hours')}`}
                      onChange={(e) => {
                        const next = Number(e.target.value)
                        if (Number.isFinite(next)) onChangeHours?.(day.id, next)
                      }}
                    />
                  ) : (
                    <div className="bos-sheet-hours-val">{formatNumber(day.hours)}h</div>
                  )}
                </div>
              )
            })}
          </div>

          {rejectOpen && canReject ? (
            <div className="bos-sheet-reject-form">
              <label className="bos-sub" htmlFor={`reject-${period.id}`}>{t('sheet.rejectReason')}</label>
              <input
                id={`reject-${period.id}`}
                type="text"
                className="bos-sheet-reject-in"
                value={rejectText}
                placeholder={t('sheet.rejectPlaceholder')}
                onChange={(e) => setRejectText(e.target.value)}
              />
              <div className="bos-actions">
                <Button variant="ghost" size="sm" onClick={() => setRejectOpen(false)}>{t('sheet.cancel')}</Button>
                <Button variant="default" size="sm" disabled={!rejectText.trim()} onClick={handleConfirmReject}>{t('sheet.rejectConfirm')}</Button>
              </div>
            </div>
          ) : null}

          <footer className="bos-sheet-summary">
            <div className="bos-sheet-figures">
              <span><small>{t('sheet.totalHours')}</small><strong className="bos-num">{formatNumber(pay.totalHours)}h</strong></span>
              <span><small>{t('sheet.rate')}</small><strong className="bos-num"><Money value={pay.ratePerHour} tone="auto" />/h</strong></span>
              {pay.commissionBps > 0 ? (
                <span><small>{t('sheet.commission')}</small><strong className="bos-num">{formatNumber(pay.commissionBps / 100)}%</strong></span>
              ) : null}
            </div>
            {!readOnly ? (
              <div className="bos-actions">
                {period.state === 'draft' && onSubmit ? (
                  <Button size="sm" disabled={!canSubmit} onClick={onSubmit}><Send size={14} aria-hidden="true" />{t('sheet.submit')}</Button>
                ) : null}
                {canReject && !rejectOpen ? (
                  <Button size="sm" variant="outline" onClick={() => setRejectOpen(true)}><RotateCcw size={14} aria-hidden="true" />{t('sheet.sendBack')}</Button>
                ) : null}
                {canApprove ? (
                  <Button size="sm" onClick={onApprove}><Check size={14} aria-hidden="true" />{t('sheet.approve')}</Button>
                ) : null}
              </div>
            ) : null}
          </footer>
        </section>
      )}
    </BosFrame>
  )
}
