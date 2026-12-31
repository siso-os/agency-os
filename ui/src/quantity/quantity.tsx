// uihub: arc:number-field (wraps ./arc/number-field)
// A quantity stepper: − and + either side of the number, hold to repeat, type a number, arrow keys step, PageUp/Down
// step by ten. Whole units by default; `step={0.1}` sells by weight, and 0.1 three times is 0.3. vi-VN grouping. `max` is the stock you can sell (on hand − held for pre-orders),
// and pushing past it says so in place. `hideLabel` keeps the label for screen readers only (a POS line, a table cell).
import { NumberField, type NumberFieldProps } from '../arc/number-field/number-field.tsx'
import './quantity.css'
import { useKitT } from '../i18n/kit.ts'

import { getLocale, intlLocale } from '../i18n/i18n.ts'
import { formatNumber } from '../format/format.ts'

export type QuantityStepperProps = Omit<NumberFieldProps, 'locale'> & {
  /** Keep the label for screen readers only. */
  hideLabel?: boolean
}

export function QuantityStepper({ hideLabel, min = 0, step = 1, largeStep = 10, size = 'sm', limitHint, ...props }: QuantityStepperProps) {
  const t = useKitT()
  return (
    <div className="kit-qty" data-hide-label={hideLabel || undefined}>
      <NumberField
        {...props}
        min={min}
        step={step}
        largeStep={largeStep}
        size={size}
        locale={intlLocale(getLocale())}
        formatOptions={{ maximumFractionDigits: 0 }}
        limitHint={limitHint ?? ((edge, limit) => (edge === 'max' ? t('qty.max', { limit: formatNumber(limit) }) : t('qty.min', { limit: formatNumber(limit) })))}
      />
    </div>
  )
}
