// uihub: siso:bos-doc-totals
// The foot of an invoice, quote, order or bill: goods, discount, tax (exclusive or inclusive), shipping, total,
// non-cash trade-in, paid and what is still to collect. All math uses exact BigInt minor-unit half-up arithmetic so
// net + tax === total to the last unit, per line and per document. Country-neutral: currency, tax rate, tax label and
// credit-note wording come from the host.
import { Money, StateNotice } from '@siso-blocks/ui'
import { BosFrame, formatPct } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import {
  assertNonNegativeMoney,
  assertSafeMoney,
  formatDocMoney,
  signedTaxFromExclusive,
  signedTaxFromInclusive,
  splitLargestRemainder,
} from './money-math.ts'
import './docs.css'

export type TaxMode = 'exclusive' | 'inclusive'

export interface DocTotalLineInput {
  id: string
  /** Line total before document-level discount (net when exclusive, gross when inclusive), whole minor units. */
  amount: number
}

export interface DocTotalLineResult {
  id: string
  /** Line amount after its share of document discount, before tax. */
  net: number
  /** Tax on this line (added when exclusive, extracted when inclusive). */
  tax: number
  /** Line total including tax: always net + tax === total. */
  total: number
}

export interface DocTotalsInput {
  /** Sum of the lines, whole minor units of the host currency. */
  subtotal: number
  /** Discount on the whole document, whole minor units (non-negative; cannot exceed a non-negative subtotal). */
  discount?: number
  /** Decimal tax rate (e.g. 0.05, 0.075, 0.1). Leave undefined when the document has no tax. */
  taxRate?: number
  /** Deprecated alias for taxRate. */
  vatRate?: number
  /** Whether prices already include tax ('inclusive') or tax is added on top ('exclusive', default). */
  taxMode?: TaxMode
  /** Shipping/delivery charge, whole minor units. */
  shipping?: number
  /** Cash/bank payments received so far, whole minor units. */
  paid?: number
  /** Non-cash trade-in deducted after total (never reduces taxable base or tax), whole minor units. */
  tradeIn?: number
}

export interface DocTotalsResult {
  /** Amount after discount before tax. Always satisfies net + tax + shipping === total. */
  net: number
  /** Subtotal minus discount (net when exclusive; tax-inclusive gross when inclusive). */
  base: number
  /** Tax amount (added in exclusive mode, extracted in inclusive mode). */
  tax: number
  /** Alias of tax for callers reading the older field name. */
  vat: number
  /** Grand total including tax and shipping. */
  total: number
  /** Remaining amount to collect: total - paid - tradeIn. */
  due: number
  taxMode: TaxMode
}

export interface DocTotalsProps extends BosCommon {
  /** Sum of the lines, whole minor units. Pass null/undefined to show an honest "No data" state (never fake 0). */
  subtotal: number | null | undefined
  /** Discount on the whole document, whole minor units (non-negative). */
  discount?: number
  /** Decimal tax rate from the host (e.g. 0.05, 0.075, 0.1). Leave undefined when untaxed. */
  taxRate?: number
  /** Deprecated alias for taxRate. */
  vatRate?: number
  /** Whether prices already include tax ('inclusive') or tax is added on top ('exclusive', default). */
  taxMode?: TaxMode
  /** Host-supplied tax name (e.g. "Tax", "VAT", "GST", "Sales tax"). Defaults to a neutral "Tax". */
  taxLabel?: string
  /** ISO 4217 currency code from the host (e.g. "USD", "GBP", "JPY"). Falls back to the kit region currency. */
  currency?: string
  /** Host-supplied credit-note line text when total is negative. */
  creditLabel?: string
  /** Period label shown when subtotal is missing (e.g. "October" -> "No records for October"). */
  periodLabel?: string
  shipping?: number
  /** Paid so far (cash/bank). */
  paid?: number
  /** Non-cash trade-in deducted after total, never as a discount. */
  tradeIn?: number
  /** Server's tax amount when it priced the document. */
  tax?: number
  /** Deprecated alias for server `tax`. */
  vat?: number
  /** Server's grand total (wins over the sum here). */
  total?: number
}

/** Exact integer minor-unit document totals for both exclusive and inclusive tax modes. */
export function docTotals({
  subtotal,
  discount = 0,
  taxRate,
  vatRate,
  taxMode = 'exclusive',
  shipping = 0,
  paid = 0,
  tradeIn = 0,
}: DocTotalsInput): DocTotalsResult {
  const checkedSubtotal = assertSafeMoney(subtotal, 'subtotal')
  const checkedDiscount = assertNonNegativeMoney(discount, 'discount')
  const checkedShipping = assertSafeMoney(shipping, 'shipping')
  const checkedPaid = assertNonNegativeMoney(paid, 'paid')
  const checkedTradeIn = assertNonNegativeMoney(tradeIn, 'tradeIn')
  if (checkedSubtotal >= 0 && checkedDiscount > checkedSubtotal) {
    throw new RangeError(`discount: ${checkedDiscount} exceeds subtotal ${checkedSubtotal}`)
  }
  const rate = taxRate ?? vatRate ?? 0
  const base = assertSafeMoney(checkedSubtotal - checkedDiscount, 'base')
  const split = taxMode === 'inclusive' ? signedTaxFromInclusive(base, rate) : signedTaxFromExclusive(base, rate)
  const total = assertSafeMoney(split.total + checkedShipping, 'total')
  if (checkedTradeIn > Math.max(0, total)) {
    throw new RangeError(`tradeIn: ${checkedTradeIn} exceeds total ${Math.max(0, total)}`)
  }
  const due = assertSafeMoney(total - checkedPaid - checkedTradeIn, 'due')
  return { net: split.net, base, tax: split.tax, vat: split.tax, total, due, taxMode }
}

/**
 * Per-line tax breakdown with optional document-level discount allocated via largest-remainder math.
 * Guarantees net + tax === total for every line AND sum(line.net/tax/total) equals the document totals.
 */
export function docLineTotals(
  lines: readonly DocTotalLineInput[],
  options: { taxRate?: number; taxMode?: TaxMode; discount?: number; shipping?: number } = {},
): { lines: DocTotalLineResult[]; net: number; tax: number; total: number; taxMode: TaxMode } {
  const rate = options.taxRate ?? 0
  const taxMode = options.taxMode ?? 'exclusive'
  const shipping = assertSafeMoney(options.shipping ?? 0, 'shipping')
  const discount = assertNonNegativeMoney(options.discount ?? 0, 'discount')

  const amounts = lines.map((line, i) => assertSafeMoney(line.amount, `lines[${i}].amount`))
  const subtotal = assertSafeMoney(amounts.reduce((acc, n) => acc + n, 0), 'subtotal')
  if (subtotal >= 0 && discount > subtotal) {
    throw new RangeError(`discount: ${discount} exceeds subtotal ${subtotal}`)
  }

  let discountShares = lines.map(() => 0)
  if (discount > 0) {
    const weights = amounts.map((a) => (a > 0 ? a : 0))
    discountShares = splitLargestRemainder(discount, weights)
  }

  let sumNet = 0
  let sumTax = 0
  let sumTotal = 0
  const resultLines = lines.map((line, i) => {
    const base = assertSafeMoney(amounts[i]! - discountShares[i]!, `lines[${i}].base`)
    const split = taxMode === 'inclusive' ? signedTaxFromInclusive(base, rate) : signedTaxFromExclusive(base, rate)
    sumNet = assertSafeMoney(sumNet + split.net, 'sumNet')
    sumTax = assertSafeMoney(sumTax + split.tax, 'sumTax')
    sumTotal = assertSafeMoney(sumTotal + split.total, 'sumTotal')
    return { id: line.id, net: split.net, tax: split.tax, total: split.total }
  })

  return { lines: resultLines, net: sumNet, tax: sumTax, total: assertSafeMoney(sumTotal + shipping, 'total'), taxMode }
}

function Amount({ value, currency, sign, tone = 'plain' }: { value: number; currency?: string; sign?: boolean; tone?: 'auto' | 'plain' | 'muted' }) {
  if (currency) {
    const polarity = value === 0 ? 'zero' : value < 0 ? 'neg' : 'pos'
    return (
      <span className="kit-money" data-tone={tone} data-polarity={polarity}>
        {formatDocMoney(value, currency, { sign })}
      </span>
    )
  }
  return <Money value={value} sign={sign} tone={tone} />
}

export function DocTotals({
  subtotal,
  discount = 0,
  taxRate,
  vatRate,
  taxMode = 'exclusive',
  taxLabel,
  currency,
  creditLabel,
  periodLabel,
  shipping = 0,
  paid = 0,
  tradeIn = 0,
  tax: serverTax,
  vat: serverVat,
  total: serverTotal,
  status,
  why,
  onRetry,
  className,
}: DocTotalsProps) {
  const t = useBosT()
  const rate = taxRate ?? vatRate
  const missingData = subtotal == null
  const effective = (status == null || status === 'ready') && missingData ? 'empty' : status
  return (
    <BosFrame
      status={effective}
      why={effective === 'empty' ? why ?? (periodLabel ? t('totals.noDataFor', { period: periodLabel }) : t('totals.noData')) : why}
      onRetry={onRetry}
      label={t('totals.label')}
      height={168}
    >
      {() => {
        if (subtotal == null) {
          return <StateNotice kind="empty" title={periodLabel ? t('totals.noDataFor', { period: periodLabel }) : t('totals.noData')} why={why ?? t('totals.noData')} />
        }
        let computed: DocTotalsResult
        try {
          computed = docTotals({ subtotal, discount, taxRate: rate, taxMode, shipping, paid, tradeIn })
        } catch (err) {
          const message = err instanceof Error ? err.message : ''
          const text = message.startsWith('discount:') ? t('totals.badDiscount') : message.startsWith('tradeIn:') ? t('totals.badTradeIn') : t('totals.invalid')
          return <p className={['bos bos-sub bos-totals-note', className].filter(Boolean).join(' ')} role="alert" data-tone="crit">{text}</p>
        }
        const tax = serverTax ?? serverVat ?? computed.tax
        const total = serverTotal ?? computed.total
        const due = total - paid - tradeIn
        const rateText = rate != null ? formatPct(rate, 2) : ''
        const taxLineLabel = rate != null
          ? taxMode === 'inclusive'
            ? t('totals.taxIncluded', { label: taxLabel ?? t('totals.tax', { rate: '' }).trim(), rate: rateText })
            : taxLabel ? t('totals.taxNamed', { label: taxLabel, rate: rateText }) : t('totals.tax', { rate: rateText })
          : ''
        return (
          <div className={['bos bos-totals-wrap', className].filter(Boolean).join(' ')}>
            <dl className="bos-totals" aria-label={t('totals.caption')}>
              <div><dt>{t('totals.subtotal')}</dt><dd><Amount value={subtotal} currency={currency} /></dd></div>
              {discount ? <div><dt>{t('totals.discount')}</dt><dd><Amount value={-discount} currency={currency} tone="auto" /></dd></div> : null}
              {rate != null && taxMode === 'inclusive' ? <div><dt>{t('totals.net')}</dt><dd><Amount value={computed.net} currency={currency} tone="muted" /></dd></div> : null}
              {rate != null ? <div><dt>{taxLineLabel}</dt><dd><Amount value={tax} currency={currency} tone={taxMode === 'inclusive' ? 'muted' : 'plain'} /></dd></div> : null}
              {shipping ? <div><dt>{t('totals.shipping')}</dt><dd><Amount value={shipping} currency={currency} /></dd></div> : null}
              <div data-strong=""><dt>{t('totals.total')}</dt><dd><Amount value={total} currency={currency} tone={total < 0 ? 'auto' : 'plain'} /></dd></div>
              {tradeIn ? <div><dt>{t('totals.tradeIn')}</dt><dd><Amount value={tradeIn} currency={currency} tone="muted" /></dd></div> : null}
              {paid ? <div><dt>{t('totals.paid')}</dt><dd><Amount value={paid} currency={currency} tone="muted" /></dd></div> : null}
              {(paid || tradeIn) && total >= 0 ? <div data-strong=""><dt>{due < 0 ? t('totals.overpaid') : t('totals.due')}</dt><dd><Amount value={Math.abs(due)} currency={currency} tone={due > 0 ? 'plain' : 'muted'} /></dd></div> : null}
            </dl>
            {total < 0 ? <p className="bos-sub bos-totals-note" data-tone="crit">{creditLabel ?? t('totals.credit')}</p> : null}
          </div>
        )
      }}
    </BosFrame>
  )
}
