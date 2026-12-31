// uihub: arc:money-input (MoneyInput wraps ./arc/money-input; Money is a siso build on the vnd() rule)
// Money, the kit's way: whole minor units of the region's one currency, which is đồng unless the host names another. For đồng: vi-VN grouping (7.500.000 ₫), never a float. MoneyInput is Arc's money field set to
// VND: digits group as typed, paste "150.000" or "1.250.000 ₫" and it reads 150000 / 1250000, arrow keys step 1.000 (the
// old till's number boxes), at most 999.999.999.999 ₫ (the source app's rule). One currency, so no currency menu, and no
// "VND" beside the digits unless `showCode` (the ₫ already names it: say it once). Money shows an amount, CEO-only
// amounts masked.
import { getLocale, intlLocale } from '../i18n/i18n.ts'
import { useLocale } from '../i18n/i18n.ts'
import type { ComponentPropsWithoutRef } from 'react'
import { MoneyInput as ArcMoneyInput, type MoneyInputProps as ArcMoneyInputProps } from '../arc/money-input/money-input.tsx'
import { formatDong, formatDongShort } from '../format/format.ts'
import { currencyDigits, getRegion } from '../region/region.ts'
import './money.css'
import { kitT, useKitT } from '../i18n/kit.ts'

export type MoneyInputProps = Omit<ArcMoneyInputProps, 'currency' | 'defaultCurrency' | 'currencies' | 'onCurrencyChange' | 'locale' | 'onValueChange' | 'messages' | 'showCode'> & {
  /** Integer đồng, or null when the field is empty. */
  onValueChange?: (value: number | null) => void
  /** Show the code "VND" beside the digits (default false: the ₫ already names the currency). */
  showCode?: boolean
  /** The size and label of a plain Input, for a money box in a row of other boxes (default false: the tall field). */
  compact?: boolean
  /** Where the amount sits in the box: "end" right-aligns it (a money column in a table). Default "start". */
  align?: 'start' | 'end'
}

/** The field's one currency: one code draws no menu. Set after the host's props, so a `currencies` passed outside
 *  the type changes nothing. */
const ONE = new Map<string, string[]>()
const only = (currency: string) => { const known = ONE.get(currency) ?? [currency]; ONE.set(currency, known); return known }

const MESSAGES = {
  range: (min: string, max: string) => kitT('money.range', { min, max }),
  upTo: (max: string) => kitT('money.upTo', { max }),
  atLeast: (min: string) => kitT('money.atLeast', { min }),
  minimum: (min: string) => kitT('money.minimum', { min }),
  maximum: (max: string) => kitT('money.maximum', { max }),
}

/** A money field in the region's currency. Value in and out is whole minor units (đồng has none). The range hint shows only when
 *  `showRange` is set; the limits still hold and a value past them says so in Vietnamese. No currency menu; the code
 *  shows only with `showCode`. `placeholder` is the amount that stands while the field is empty, drawn faint; null: none
 *  stands, so no digit is drawn (without it a faint 0). */
export function MoneyInput({ step = currencyDigits() ? 10 ** currencyDigits() : 1000, max = 999_999_999_999, min = 0, showRange = false, showCode = false, quickAdd = [], compact = false, align = 'start', onValueChange, ...props }: MoneyInputProps) {
  useLocale()
  const { currency } = getRegion()
  return (
    <div className="kit-money-input" data-row={props.hideLabel || undefined} data-compact={compact ? '' : undefined} data-align={align === 'end' ? 'end' : undefined}>
      <ArcMoneyInput
        {...props}
        currency={currency}
        currencies={only(currency)}
        showCode={showCode}
        quickAdd={quickAdd}
        locale={intlLocale(getLocale())}
        step={step}
        max={max}
        min={min}
        showRange={showRange}
        messages={MESSAGES}
        onValueChange={(value) => onValueChange?.(value)}
      />
    </div>
  )
}

export type MoneyTone = 'auto' | 'plain' | 'muted'

/** An amount in đồng, tabular so columns line up. `hidden` masks it for roles without the money right (cost, margin). */
export function Money({ value, short, sign, tone = 'plain', hidden, className, ...rest }: {
  value: number | null | undefined
  /** Glance form: 1,25 tr, 3,4 tỷ. The full amount is the title. */
  short?: boolean
  /** Show + on positive amounts (changes, debt movements). */
  sign?: boolean
  /** auto: negative in the crit ink, positive in the ok ink; muted: faint ink (subtotals, zero rows). */
  tone?: MoneyTone
  /** The viewer may not see this amount (server already stripped it): draws a mask, never a zero. */
  hidden?: boolean
} & Omit<ComponentPropsWithoutRef<'span'>, 'children'>) {
  const t = useKitT()
  if (hidden) {
    return <span className={['kit-money', className].filter(Boolean).join(' ')} data-hidden="" title={t('money.hidden.title')} {...rest}>•••<span className="sr-only">{t('money.hidden.sr')}</span></span>
  }
  const full = formatDong(value, { sign })
  const polarity = value == null || value === 0 ? 'zero' : value < 0 ? 'neg' : 'pos'
  return (
    <span className={['kit-money', className].filter(Boolean).join(' ')} data-tone={tone} data-polarity={polarity} title={short ? full : undefined} {...rest}>
      {short ? formatDongShort(value) : full}
    </span>
  )
}
