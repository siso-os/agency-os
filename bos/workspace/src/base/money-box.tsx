// origin: a partner's screen, taken over as code and set on the box. An amount to type in whatever money the business counts in: its sign stands in
// the box, whole-unit currencies (like đồng) group digits as you type, and decimals format on blur.
import { useId } from 'react'
import { minorDigits } from '@siso-blocks/bos'
import { Input, getLocale, intlLocale } from '@siso-blocks/bos/ui'
import { major, typedCents } from './money-say.ts'
import './money-box.css'

export const signOf = (currency: string) => { try { return new Intl.NumberFormat(intlLocale(getLocale()), { style: 'currency', currency, currencyDisplay: 'narrowSymbol' }).formatToParts(0).find((one) => one.type === 'currency')?.value ?? currency } catch { return currency } }
/** Whole cents as somebody would type them. */
export const typedOf = (amount: number | undefined, currency: string) => { if (amount === undefined) return ''; const text = major(amount, currency), [, part = ''] = text.split('.'); return new Intl.NumberFormat(intlLocale(getLocale()), { minimumFractionDigits: Number(part) ? part.length : 0, maximumFractionDigits: part.length }).format(Number(text)) }

/** Live thousands grouping for zero-decimal currencies (e.g. VND: 300000000 -> 300.000.000) while preserving decimal typing for others. */
export function groupMoneyLive(raw: string, currency: string): string {
  if (minorDigits(currency) > 0) return raw
  const digits = raw.replace(/\D/g, '')
  if (!digits) return ''
  if (digits.length > 15) return digits
  return new Intl.NumberFormat(intlLocale(getLocale()), { maximumFractionDigits: 0 }).format(Number(digits))
}

function caretAfterDigits(text: string, digitsBefore: number): number {
  if (digitsBefore <= 0) return 0
  let seen = 0
  for (let i = 0; i < text.length; i += 1) {
    if (/\d/.test(text.charAt(i))) {
      seen += 1
      if (seen >= digitsBefore) return i + 1
    }
  }
  return text.length
}

export function MoneyBox({ label, hideLabel, disabled, value, onValueChange, currency, className, autoFocus, placeholder, error }: {
  label: string
  hideLabel?: boolean
  disabled?: boolean
  value: string
  onValueChange: (value: string) => void
  currency: string
  className?: string
  autoFocus?: boolean
  placeholder?: string
  error?: string
}) {
  const id = useId(), sign = signOf(currency), errId = error ? `${id}-err` : undefined
  return (
    <span className={['ws-buy-money', className].filter(Boolean).join(' ')}>
      <label htmlFor={id} className={hideLabel ? 'sr-only' : undefined}>{label}</label>
      <span>
        <i aria-hidden="true">{sign}</i>
        <Input
          id={id}
          disabled={disabled}
          autoFocus={autoFocus}
          placeholder={placeholder}
          aria-invalid={error ? true : undefined}
          aria-describedby={errId}
          style={{ paddingInlineStart: `calc(${sign.length}ch + 18px)` }}
          value={value}
          inputMode={minorDigits(currency) === 0 ? 'numeric' : 'decimal'}
          autoComplete="off"
          onChange={(event) => {
            const el = event.target
            const pos = el.selectionStart
            const before = pos == null ? null : el.value.slice(0, pos).replace(/\D/g, '').length
            const next = groupMoneyLive(el.value, currency)
            onValueChange(next)
            if (before !== null && next !== el.value && typeof requestAnimationFrame === 'function') {
              requestAnimationFrame(() => {
                if (document.activeElement === el) {
                  const at = caretAfterDigits(next, before)
                  try { el.setSelectionRange(at, at) } catch { /* ignore unsupported inputs */ }
                }
              })
            }
          }}
          onBlur={() => {
            const amount = typedCents(value, currency)
            if (amount !== undefined) onValueChange(typedOf(amount, currency))
          }}
        />
      </span>
      {error ? <span id={errId} role="alert" className="ws-buy-money-err">{error}</span> : null}
    </span>
  )
}
