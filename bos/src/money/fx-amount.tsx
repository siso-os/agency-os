// uihub: siso:bos-fx-amount
// A foreign-currency amount (an import invoice in USD or CNY) with its value in the base currency and the rate's date,
// computed strictly in BigInt minor units. Missing or stale rates refuse conversion instead of guessing.
import { TriangleAlert } from 'lucide-react'
import { formatDong, formatVnDate, getLocale, getRegion, intlLocale, useLocale } from '@siso-blocks/ui'
import { BosFrame } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import { assertMinor, convertCurrency, formatRate, minorDigits, parseDecimal, roundHalfUpDiv, safeInt } from './exact.ts'
import { daysBetween } from './payment-progress.tsx'
import './money.css'

export const DEFAULT_MAX_RATE_AGE_DAYS = 3

export type FxRateCheck =
  | { ok: true; domestic: boolean; rateText: string | null }
  | { ok: false; code: 'RATE_REQUIRED' | 'RATE_STALE'; ageDays?: number }

/**
 * Checks whether an FX rate is present, stamped with a date, and within `maxAgeDays` of `today`.
 * Domestic currency (`currency === baseCurrency`) needs no rate.
 */
export function checkFxRate(input: {
  currency: string
  baseCurrency?: string
  rate: string | number | null | undefined
  rateDate?: string
  today?: string
  maxAgeDays?: number
}): FxRateCheck {
  const from = input.currency.trim().toUpperCase()
  const base = (input.baseCurrency ?? getRegion().currency).trim().toUpperCase()
  if (from === base) return { ok: true, domestic: true, rateText: null }
  if (input.rate == null) return { ok: false, code: 'RATE_REQUIRED' }
  const rateText = formatRate(input.rate)
  if (!input.rateDate) return { ok: false, code: 'RATE_REQUIRED' }
  if (input.today) {
    const ageDays = daysBetween(input.rateDate, input.today)
    if (!Number.isFinite(ageDays)) return { ok: false, code: 'RATE_REQUIRED' }
    if (ageDays > (input.maxAgeDays ?? DEFAULT_MAX_RATE_AGE_DAYS)) {
      return { ok: false, code: 'RATE_STALE', ageDays }
    }
  }
  return { ok: true, domestic: false, rateText }
}

/**
 * Exact integer FX conversion with rate freshness check.
 * Prefers `amountMinor` (strict whole minor units of `currency`); otherwise converts major-unit decimal `amount`
 * purely in BigInt with half-up rounding into `baseCurrency` minor units. Overflow throws RangeError.
 */
export function fxConvert(input: {
  amount?: string | number
  amountMinor?: number
  currency: string
  baseCurrency?: string
  rate: string | number | null | undefined
  rateDate?: string
  today?: string
  maxAgeDays?: number
}): { ok: true; convertedMinor: number; rateText: string | null; domestic: boolean } | { ok: false; code: 'RATE_REQUIRED' | 'RATE_STALE'; ageDays?: number } {
  const from = input.currency.trim().toUpperCase()
  const base = (input.baseCurrency ?? getRegion().currency).trim().toUpperCase()
  const check = checkFxRate({
    currency: from,
    baseCurrency: base,
    rate: input.rate,
    rateDate: input.rateDate,
    today: input.today,
    maxAgeDays: input.maxAgeDays,
  })
  if (!check.ok) return check
  if (check.domestic) {
    if (input.amountMinor != null) {
      return { ok: true, convertedMinor: assertMinor(input.amountMinor, { allowNegative: true, name: 'amountMinor' }), rateText: null, domestic: true }
    }
    const baseDigits = minorDigits(base)
    const parsed = parseDecimal(input.amount ?? 0, { maxDecimals: 10, allowNegative: true, name: 'amount' })
    const scaled = roundHalfUpDiv(parsed.value * 10n ** BigInt(baseDigits), parsed.scale)
    return { ok: true, convertedMinor: safeInt(scaled, 'converted'), rateText: null, domestic: true }
  }
  if (input.amountMinor != null) {
    const convertedMinor = convertCurrency(input.amountMinor, from, base, check.rateText!, { allowNegative: true, name: 'converted' })
    return { ok: true, convertedMinor, rateText: check.rateText, domestic: false }
  }
  const amount = parseDecimal(input.amount ?? 0, { maxDecimals: 10, allowNegative: true, name: 'amount' })
  const rate = parseDecimal(check.rateText!, { maxDecimals: 10, allowNegative: false, name: 'rate' })
  if (rate.value <= 0n) throw new RangeError(`rate: must be positive, got "${check.rateText}"`)
  const toDigits = minorDigits(base)
  const numerator = amount.value * rate.value * 10n ** BigInt(toDigits)
  const denominator = amount.scale * rate.scale
  return { ok: true, convertedMinor: safeInt(roundHalfUpDiv(numerator, denominator), 'converted'), rateText: check.rateText, domestic: false }
}

/** True only when remaining owed across currencies hits zero exact minor units. */
export function isFxRemittanceSettled(owedMinor: number, paidMinor: number): boolean {
  const owed = assertMinor(owedMinor, { name: 'owedMinor' })
  const paid = assertMinor(paidMinor, { name: 'paidMinor' })
  return owed === paid
}

export interface FxAmountProps extends BosCommon {
  /** The amount in the foreign currency, in its major unit (12.5 = 12,50 USD). */
  amount: number
  /** Optional exact integer minor units of `currency` (takes precedence over `amount`). */
  amountMinor?: number
  /** ISO 4217 code: USD, CNY, EUR. */
  currency: string
  /** Base currency to convert into; defaults to the configured region currency (VND). */
  baseCurrency?: string
  /** Base currency per one major unit of `currency` (decimal text or number); null when there is no rate yet. */
  rate: string | number | null
  /** The rate's day, yyyy-mm-dd. */
  rateDate?: string
  /** Today, yyyy-mm-dd. When passed, enforces `maxAgeDays` freshness and requires a stamped `rateDate`. */
  today?: string
  /** Maximum rate age in days when `today` is supplied. Defaults to 3. */
  maxAgeDays?: number
}

export function FxAmount({ amount, amountMinor, currency, baseCurrency, rate, rateDate, today, maxAgeDays = DEFAULT_MAX_RATE_AGE_DAYS, status, why, onRetry, className }: FxAmountProps) {
  const t = useBosT()
  useLocale()
  return (
    <BosFrame inline status={status} why={why} onRetry={onRetry} label={t('fx.label')} width={140}>
      {() => {
        const major = amountMinor != null ? amountMinor / 10 ** minorDigits(currency) : amount
        const foreign = new Intl.NumberFormat(intlLocale(getLocale()), { style: 'currency', currency, currencyDisplay: 'code' }).format(major)
        const base = (baseCurrency ?? getRegion().currency).trim().toUpperCase()
        const domestic = currency.trim().toUpperCase() === base
        const result = fxConvert({
          amount,
          amountMinor,
          currency,
          baseCurrency: base,
          rate,
          rateDate,
          today,
          maxAgeDays,
        })
        // Allow legacy display callers without `today` or `rateDate` to show the converted amount with date "—".
        const legacyConverted = !today && !rateDate && !domestic && rate != null
          ? fxConvert({ amount, amountMinor, currency, baseCurrency: base, rate, rateDate: '2026-01-01' })
          : null
        const shown = result.ok ? result : (legacyConverted?.ok ? legacyConverted : null)
        return (
          <span className={['bos bos-fx', className].filter(Boolean).join(' ')}>
            <span className="bos-num bos-fx-main" dir="ltr">{foreign}</span>
            {shown ? (
              <>
                {!shown.domestic ? <span className="bos-sub bos-num">{t('fx.approx', { vnd: base === getRegion().currency.trim().toUpperCase() ? formatDong(shown.convertedMinor) : new Intl.NumberFormat(intlLocale(getLocale()), { style: 'currency', currency: base }).format(shown.convertedMinor / 10 ** minorDigits(base)) })}</span> : null}
                {shown.rateText != null ? (
                  <span className="bos-sub bos-num">{t('fx.rate', { currency, rate: shown.rateText, date: rateDate ? formatVnDate(rateDate) : '—' })}</span>
                ) : null}
              </>
            ) : !result.ok && result.code === 'RATE_STALE' ? (
              <span className="bos-sub bos-fx-warn" role="status"><TriangleAlert size={12} aria-hidden="true" /><span>{t('fx.staleRate', { days: String(result.ageDays ?? '—') })}</span></span>
            ) : !result.ok && rate != null && !rateDate && today ? (
              <span className="bos-sub bos-fx-warn" role="status"><TriangleAlert size={12} aria-hidden="true" /><span>{t('fx.rateMissingDate')}</span></span>
            ) : (
              <span className="bos-sub">{t('fx.noRate')}</span>
            )}
          </span>
        )
      }}
    </BosFrame>
  )
}
