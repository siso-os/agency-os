// uihub: siso:bos-customer-card
// A customer as a thing (house rule 7: cards are for things): name, code, phone, optional address/tax ID supplied by
// the host with no country assumed, tier, what they owe (or their credit, plus optional two-way payable), last order
// and order count, and one button that opens the record in place. Long names cut with … in either direction.
import { portraitOf } from '@siso-blocks/ui'
import { ChevronRight } from 'lucide-react'
import { Money, formatNumber, getLocale, intlLocale } from '@siso-blocks/ui'
import { BosFrame, Trunc } from '../core/frame.tsx'
import { useBosT } from './say.ts'
import type { BosCommon } from '../core/types.ts'
import './customers.css'

/** Format a civil YYYY-MM-DD calendar date without timezone shift across UTC-12..UTC+14. */
export function formatCivilDate(value: string, locale = intlLocale(getLocale())): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim())
  if (!m) return value
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3])
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return value
  const utc = new Date(Date.UTC(y, mo - 1, d))
  if (utc.getUTCFullYear() !== y || utc.getUTCMonth() !== mo - 1 || utc.getUTCDate() !== d) return value
  return new Intl.DateTimeFormat(locale, { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' }).format(utc)
}

/** Fold diacritics and Vietnamese đ/Đ to plain ASCII lowercase for customer/supplier search. */
export function foldCustomerName(text: string): string {
  return text
    .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '')
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

/** Normalise a phone string for comparison without assuming any country prefix or length. */
export function normalizePhone(raw: string): string {
  const trimmed = raw.trim()
  const plus = trimmed.startsWith('+') ? '+' : ''
  return plus + trimmed.replace(/\D+/g, '')
}

/** Placeholder buyer names refused on requested tax invoices. */
export const PLACEHOLDER_BUYER_NAMES = new Set([
  'null', 'none', 'n/a', 'na', 'unknown', 'tbd', 'test', 'customer', 'walk-in', 'walkin',
  'no name', 'no name yet', 'khong co ten', 'chua co ten', 'khach le', 'khach vang lai', 'khong ro',
])

export interface TaxBuyerCheckInput {
  name?: string | null
  isBusiness?: boolean
  companyName?: string | null
  taxId?: string | null
  address?: string | null
}

export interface TaxBuyerCheckResult {
  ok: boolean
  errors: Array<{ field: 'name' | 'companyName' | 'taxId' | 'address'; reason: 'required' | 'placeholder' }>
}

/** Validate buyer fields for a requested tax invoice without assuming a country's tax-ID regex. */
export function checkTaxInvoiceBuyer(input: TaxBuyerCheckInput): TaxBuyerCheckResult {
  const errors: TaxBuyerCheckResult['errors'] = []
  const name = (input.name ?? '').trim()
  const foldedName = foldCustomerName(name)
  if (input.isBusiness) {
    const company = (input.companyName ?? '').trim()
    if (!company) errors.push({ field: 'companyName', reason: 'required' })
    else if (PLACEHOLDER_BUYER_NAMES.has(foldCustomerName(company))) errors.push({ field: 'companyName', reason: 'placeholder' })
    if (!(input.taxId ?? '').trim()) errors.push({ field: 'taxId', reason: 'required' })
    if (!(input.address ?? '').trim()) errors.push({ field: 'address', reason: 'required' })
  } else {
    if (!name) errors.push({ field: 'name', reason: 'required' })
    else if (PLACEHOLDER_BUYER_NAMES.has(foldedName)) errors.push({ field: 'name', reason: 'placeholder' })
  }
  return { ok: errors.length === 0, errors }
}

/** Refuse hard-delete when retained ledger/invoice references exist; require soft archive instead. */
export function canDeleteCustomer(retainedRefs: number): { allowDelete: boolean; action: 'delete' | 'archive' } {
  return retainedRefs > 0 ? { allowDelete: false, action: 'archive' } : { allowDelete: true, action: 'delete' }
}

/** Drop phone numbers or email addresses accidentally pasted into an ad/campaign ID field. */
export function sanitizeAdTouch(raw: string | null | undefined): string | null {
  const value = (raw ?? '').trim()
  if (!value) return null
  if (value.includes('@')) return null
  const digits = value.replace(/\D+/g, '')
  if (digits.length >= 7 && /^[+\d\s().-]+$/.test(value)) return null
  return value
}

export interface AttributionTouch {
  source: string
  at: string
}

/** Keep earliest first-touch and strictly newer last-touch when events arrive out of order. */
export function mergeAttribution(
  current: { first?: AttributionTouch | null; last?: AttributionTouch | null },
  incoming: AttributionTouch,
): { first: AttributionTouch; last: AttributionTouch } {
  const inMs = Date.parse(incoming.at)
  const first = !current.first
    ? incoming
    : (Number.isFinite(inMs) && inMs < Date.parse(current.first.at) ? incoming : current.first)
  const last = !current.last
    ? incoming
    : (Number.isFinite(inMs) && inMs > Date.parse(current.last.at) ? incoming : current.last)
  return { first, last }
}

export interface CustomerCardProps extends BosCommon {
  /** Host-supplied customer code, e.g. CUST-00042. */
  code: string
  name: string
  /** Phone number displayed verbatim unless `formatPhone` is passed. */
  phone?: string
  /** Optional host formatter for phone numbers (no country format assumed). */
  formatPhone?: (phone: string) => string
  /** Optional host-formatted address string or lines (no country structure assumed). */
  address?: string | readonly string[]
  /** Optional tax identifier supplied by the host (no country length or pattern assumed). */
  taxId?: string
  /** Optional label for the tax identifier. */
  taxIdLabel?: string
  /** Tier in words: Retail, Dealer tier 1, VIP. */
  tier?: string
  /** What they owe, integer minor units; negative is credit (they paid ahead). */
  debt?: number
  /** Optional payable balance when the counterparty is also a supplier (two-way netting). */
  payable?: number
  /** Last order day, civil yyyy-mm-dd (formatted timezone-free). */
  lastOrderAt?: string
  /** Optional host formatter for date-only values. */
  formatDate?: (dateKey: string) => string
  orders?: number
  /** Opens the record in place (a drawer). Leave out for no button. */
  onOpen?: () => void
}

export function CustomerCard({
  code, name, phone, formatPhone, address, taxId, taxIdLabel, tier, debt = 0, payable, lastOrderAt, formatDate, orders = 0, onOpen, status, why, onRetry, readOnly, className,
}: CustomerCardProps) {
  const t = useBosT()
  const shownPhone = phone ? (formatPhone ? formatPhone(phone) : phone) : null
  const addressText = Array.isArray(address) ? address.filter(Boolean).join(', ') : (typeof address === 'string' ? address : '')
  const net = payable != null ? debt - payable : null
  const shownDate = lastOrderAt ? (formatDate ? formatDate(lastOrderAt) : formatCivilDate(lastOrderAt)) : null
  return (
    <BosFrame status={status} why={why} onRetry={onRetry} label={t('customer.label')} height={132}>
      {() => (
        <article className={['bos bos-panel bos-customer', className].filter(Boolean).join(' ')} aria-label={name}>
          <header className="bos-customer-head">
            <span className="bos-customer-avatar" aria-hidden="true"><img src={portraitOf(name)} alt="" /></span>
            <div className="bos-customer-id">
              <h3 className="bos-title"><Trunc>{name}</Trunc></h3>
              <p className="bos-sub bos-num"><span dir="ltr">{code}</span>{' · '}{shownPhone ? <span dir="ltr">{shownPhone}</span> : t('customer.noPhone')}</p>
            </div>
            {tier ? <span className="bos-chip" data-tone="info"><Trunc>{tier}</Trunc></span> : null}
          </header>
          <dl className="bos-customer-facts">
            <div>
              <dt>{debt < 0 ? t('customer.credit') : t('customer.debt')}</dt>
              <dd>{debt === 0 ? <span className="bos-muted">{t('customer.noDebt')}</span> : <Money value={Math.abs(debt)} className={debt > 0 ? 'bos-customer-owes' : 'bos-customer-credit'} />}</dd>
            </div>
            <div>
              <dt>{t('customer.lastOrder')}</dt>
              <dd className="bos-num">{shownDate ?? <span className="bos-muted">{t('customer.never')}</span>}</dd>
            </div>
            {payable != null ? (
              <>
                <div>
                  <dt>{t('customer.payable')}</dt>
                  <dd><Money value={Math.abs(payable)} /></dd>
                </div>
                <div>
                  <dt>{t('customer.net')}</dt>
                  <dd><Money value={net ?? 0} tone="auto" /></dd>
                </div>
              </>
            ) : null}
            {taxId ? (
              <div>
                <dt>{taxIdLabel ?? t('customer.taxId')}</dt>
                <dd className="bos-num"><span dir="ltr">{taxId}</span></dd>
              </div>
            ) : null}
            {addressText ? (
              <div className="bos-customer-wide">
                <dt>{t('customer.address')}</dt>
                <dd dir="auto"><Trunc>{addressText}</Trunc></dd>
              </div>
            ) : null}
          </dl>
          <p className="bos-sub bos-num bos-customer-orders">{t('customer.orders', { count: orders, shown: formatNumber(orders) })}</p>
          {onOpen && !readOnly ? (
            <button type="button" className="bos-customer-open" onClick={onOpen} aria-label={t('customer.open', { name })}>
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          ) : null}
        </article>
      )}
    </BosFrame>
  )
}
