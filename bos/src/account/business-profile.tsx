// uihub: siso:bos-business-profile
// The business's name, mark (light and dark), brand colour (using the kit's looks by default, or custom colour data),
// address, tax number, working days, currency and invoice language — shown live on a small invoice beside the form.
import { useState, type ReactNode } from 'react'
import { Check, Upload } from 'lucide-react'
import { Button, Field, Input, SaveBar, SegmentedControl, Textarea } from '@siso-blocks/ui'
import { BosFrame } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { LOOKS, type Look } from '../frame/looks.ts'
import { ServiceMark, formatAcctMoney } from './shared.tsx'
import './account.css'

export type WorkDay = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun'

export interface BusinessProfileValue {
  name: string
  /** Optional light-ground mark node (logo SVG/img). */
  markLight?: ReactNode
  /** Optional dark-ground mark node. */
  markDark?: ReactNode
  /** Look id from the kit (e.g. 'harbour', 'moss', 'claret'). */
  look: Look
  address: string
  taxNumber: string
  workDays: readonly WorkDay[]
  currency: string
  currencyDigits?: number
  language: 'vi' | 'en'
}

export interface CurrencyOption {
  code: string
  label: string
  digits: number
}

export interface BusinessProfileProps extends BosCommon {
  value: BusinessProfileValue
  currencies?: readonly CurrencyOption[]
  /** Sample invoice rules passed in as data (never hardcoded to one country). */
  previewTaxRate?: number
  previewSubtotal?: number
  previewCustomer?: string
  previewInvoiceNo?: string
  /** Optional country-specific tax ID validator; returns an error message string or null when valid. */
  validateTaxNumber?: (value: string) => string | null
  onSave?: (next: BusinessProfileValue) => void | Promise<void>
  onUploadMark?: (slot: 'light' | 'dark') => void
}

const DEFAULT_CURRENCIES: CurrencyOption[] = [
  { code: 'VND', label: 'VND (₫)', digits: 0 },
  { code: 'USD', label: 'USD ($)', digits: 2 },
  { code: 'EUR', label: 'EUR (€)', digits: 2 },
  { code: 'GBP', label: 'GBP (£)', digits: 2 },
  { code: 'JPY', label: 'JPY (¥)', digits: 0 },
]

const ALL_DAYS: WorkDay[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
const PICK_LOOKS: Look[] = LOOKS.slice(0, 8) as Look[]

export function BusinessProfile({
  value,
  currencies = DEFAULT_CURRENCIES,
  previewTaxRate = 10,
  previewSubtotal = 2_400_000,
  previewCustomer = 'Oakwood Cafe',
  previewInvoiceNo = 'INV-0104',
  validateTaxNumber,
  onSave,
  onUploadMark,
  status,
  why,
  onRetry,
  readOnly,
  className,
}: BusinessProfileProps) {
  const t = useBosT()
  const [draft, setDraft] = useState<BusinessProfileValue>(value)
  const [previewMode, setPreviewMode] = useState<'light' | 'dark'>('light')
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')

  const taxError = draft.taxNumber.trim() && validateTaxNumber ? validateTaxNumber(draft.taxNumber) : null
  const dirty = JSON.stringify({ ...draft, markLight: undefined, markDark: undefined }) !== JSON.stringify({ ...value, markLight: undefined, markDark: undefined })

  const update = <K extends keyof BusinessProfileValue>(key: K, next: BusinessProfileValue[K]) => {
    setSaveState('idle')
    setDraft((prev) => ({ ...prev, [key]: next }))
  }

  const toggleDay = (day: WorkDay) => {
    if (readOnly) return
    const exists = draft.workDays.includes(day)
    update('workDays', exists ? draft.workDays.filter((d) => d !== day) : ALL_DAYS.filter((d) => d === day || draft.workDays.includes(d)))
  }

  const dayLabel = (day: WorkDay) => {
    if (day === 'mon') return t('acctBiz.dayMon')
    if (day === 'tue') return t('acctBiz.dayTue')
    if (day === 'wed') return t('acctBiz.dayWed')
    if (day === 'thu') return t('acctBiz.dayThu')
    if (day === 'fri') return t('acctBiz.dayFri')
    if (day === 'sat') return t('acctBiz.daySat')
    return t('acctBiz.daySun')
  }

  const currOpt = currencies.find((c) => c.code === draft.currency) ?? currencies[0]
  const digits = draft.currencyDigits ?? currOpt?.digits ?? 0
  const money = (v: number) => formatAcctMoney(v, draft.currency, digits)
  const taxAmt = Math.round(previewSubtotal * (previewTaxRate / 100))
  const totalAmt = previewSubtotal + taxAmt

  const handleSave = async () => {
    if (taxError) {
      setSaveState('error')
      return
    }
    setSaveState('saving')
    try {
      await onSave?.(draft)
      setSaveState('saved')
    } catch {
      setSaveState('error')
    }
  }

  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('acctBiz.label')} height={480}>
      {() => (
        <div className={['bos bos-biz', className].filter(Boolean).join(' ')}>
          <div className="bos-biz-form">
            <h2 className="bos-acct-h2">{t('acctBiz.title')}</h2>

            <Field label={t('acctBiz.name')}>
              {(ctl) => (
                <Input {...ctl} value={draft.name} disabled={readOnly} onChange={(e) => update('name', e.target.value)} />
              )}
            </Field>

            <div className="bos-biz-marks">
              <span className="bos-acct-h3">{t('acctBiz.marks')}</span>
              <div className="bos-biz-mark-row">
                <div className="bos-biz-mark-slot" data-ground="light">
                  <ServiceMark name={draft.name || 'B'} mark={draft.markLight} size={44} />
                  <div>
                    <small>{t('acctBiz.markLight')}</small>
                    {!readOnly && onUploadMark ? (
                      <Button size="xs" variant="ghost" onClick={() => onUploadMark('light')}>
                        <Upload size={12} aria-hidden="true" />
                        {t('acctBiz.uploadMark')}
                      </Button>
                    ) : null}
                  </div>
                </div>
                <div className="bos-biz-mark-slot" data-ground="dark">
                  <ServiceMark name={draft.name || 'B'} mark={draft.markDark ?? draft.markLight} size={44} />
                  <div>
                    <small>{t('acctBiz.markDark')}</small>
                    {!readOnly && onUploadMark ? (
                      <Button size="xs" variant="ghost" onClick={() => onUploadMark('dark')}>
                        <Upload size={12} aria-hidden="true" />
                        {t('acctBiz.uploadMark')}
                      </Button>
                    ) : null}
                  </div>
                </div>
              </div>
            </div>

            <fieldset className="bos-biz-colours">
              <legend>{t('acctBiz.colours')}</legend>
              <div className="bos-biz-swatches" role="radiogroup" aria-label={t('acctBiz.colours')}>
                {PICK_LOOKS.map((lookId) => {
                  const on = draft.look === lookId
                  return (
                    <button
                      key={lookId}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      aria-label={lookId}
                      disabled={readOnly}
                      data-look={lookId}
                      className="bos-biz-swatch"
                      onClick={() => update('look', lookId)}
                    >
                      {on ? <Check size={14} aria-hidden="true" /> : null}
                    </button>
                  )
                })}
              </div>
            </fieldset>

            <Field label={t('acctBiz.address')}>
              {(ctl) => (
                <Textarea {...ctl} rows={2} value={draft.address} disabled={readOnly} onChange={(e) => update('address', e.target.value)} />
              )}
            </Field>

            <Field label={t('acctBiz.taxNo')} error={taxError ?? undefined}>
              {(ctl) => (
                <Input {...ctl} value={draft.taxNumber} disabled={readOnly} onChange={(e) => update('taxNumber', e.target.value)} />
              )}
            </Field>

            <fieldset className="bos-biz-days">
              <legend>{t('acctBiz.workDays')}</legend>
              <div className="bos-biz-day-row">
                {ALL_DAYS.map((day) => {
                  const on = draft.workDays.includes(day)
                  return (
                    <button
                      key={day}
                      type="button"
                      aria-pressed={on}
                      disabled={readOnly}
                      onClick={() => toggleDay(day)}
                    >
                      {dayLabel(day)}
                    </button>
                  )
                })}
              </div>
            </fieldset>

            <div className="bos-biz-pair">
              <label className="bos-biz-sel">
                <span>{t('acctBiz.currency')}</span>
                <select
                  className="bos-acct-select"
                  value={draft.currency}
                  disabled={readOnly}
                  onChange={(e) => {
                    const next = currencies.find((c) => c.code === e.target.value)
                    setSaveState('idle')
                    setDraft((prev) => ({ ...prev, currency: e.target.value, currencyDigits: next?.digits ?? 0 }))
                  }}
                >
                  {currencies.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
                </select>
              </label>

              <label className="bos-biz-sel">
                <span>{t('acctBiz.language')}</span>
                <select
                  className="bos-acct-select"
                  value={draft.language}
                  disabled={readOnly}
                  onChange={(e) => update('language', e.target.value as 'vi' | 'en')}
                >
                  <option value="vi">Tiếng Việt</option>
                  <option value="en">English</option>
                </select>
              </label>
            </div>

            {!readOnly ? (
              <SaveBar
                dirty={dirty}
                state={saveState}
                placement="inline"
                savedText={t('acctBiz.saved')}
                saveLabel={t('acctBiz.save')}
                resetLabel={t('acctBiz.reset')}
                onSave={() => void handleSave()}
                onReset={() => { setDraft(value); setSaveState('idle') }}
              />
            ) : null}
          </div>

          <aside className="bos-biz-preview" aria-label={t('acctBiz.previewTitle')}>
            <div className="bos-biz-preview-head">
              <span className="bos-acct-h3">{t('acctBiz.previewTitle')}</span>
              <SegmentedControl
                label={t('acctBiz.previewTitle')}
                value={previewMode}
                onValueChange={(v) => setPreviewMode(v as 'light' | 'dark')}
                options={[
                  { value: 'light', label: t('acctBiz.previewLight') },
                  { value: 'dark', label: t('acctBiz.previewDark') },
                ]}
              />
            </div>

            <div className="bos-biz-invoice" data-look={draft.look} data-look-mode={previewMode}>
              <div className="bos-biz-inv-top">
                <div className="bos-biz-inv-brand">
                  <ServiceMark name={draft.name || 'B'} mark={previewMode === 'dark' ? (draft.markDark ?? draft.markLight) : draft.markLight} size={36} />
                  <div>
                    <b>{draft.name || '—'}</b>
                    {draft.taxNumber ? <small className="bos-acct-pill-mono">{draft.taxNumber}</small> : null}
                  </div>
                </div>
                <span className="bos-biz-inv-word">{t('acctBiz.invoiceWord')}</span>
              </div>

              <div className="bos-biz-inv-meta">
                <div>
                  <small>{t('acctBiz.invoiceTo')}</small>
                  <span>{previewCustomer}</span>
                </div>
                <div className="bos-biz-inv-right">
                  <small>{t('acctBiz.invoiceNo')}</small>
                  <span className="bos-acct-pill-mono">{previewInvoiceNo}</span>
                </div>
              </div>

              <p className="bos-biz-inv-addr">{draft.address || '—'}</p>

              <div className="bos-biz-inv-lines">
                <div>
                  <span>{t('acctBiz.invoiceItem')}</span>
                  <span className="bos-num">{money(previewSubtotal)}</span>
                </div>
                {previewTaxRate > 0 ? (
                  <div className="bos-muted">
                    <span>{t('acctBiz.invoiceTax', { rate: previewTaxRate })}</span>
                    <span className="bos-num">{money(taxAmt)}</span>
                  </div>
                ) : null}
                <div className="bos-biz-inv-total">
                  <b>{t('acctBiz.invoiceTotal')}</b>
                  <b className="bos-num">{money(totalAmt)}</b>
                </div>
              </div>

              <div className="bos-biz-inv-bar" aria-hidden="true" />
            </div>
          </aside>
        </div>
      )}
    </BosFrame>
  )
}
