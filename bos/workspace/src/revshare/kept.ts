// origin: siso build. Between what is kept (plain numbers, a rate as it was written) and the rules (`invoice.ts`, `fx.ts`, whole amounts as bigint). The page and the server
// both make an invoice here, out of the same ledger and rates, so one that says something else was not made by the rules.
import { minorDigits, parseDecimal, roundHalfUpDiv } from '@siso-blocks/bos'
import type { Bill, Rate } from '../base/model.ts'
import { newBill } from '../money/index.ts'
import { assertCurrency, assertNonNegativeMinor, validateFxQuote } from './fx.ts'
import { issueRevshareInvoice, selectSettledPeriodSales } from './invoice.ts'
import type { FxRate, ShareInvoice, ShareSale } from './kinds.ts'
import { DEFAULT_MAX_FX_AGE_MS, RevshareError, type FxQuote, type RevshareErrorCode, type SettledSaleInput } from './model.ts'

const whole = (amount: number): bigint => { if (!Number.isSafeInteger(amount)) throw new RevshareError('INVALID_MONEY', 'amount must be a whole number of the smallest unit'); return BigInt(amount) }
const plain = (amount: bigint): number => { const n = Number(amount); if (!Number.isSafeInteger(n)) throw new RevshareError('INVALID_MONEY', 'amount is too large to keep exactly'); return n }

/** "1.0825" as an exact fraction between the smallest units of both kinds of money. */
export function quoteOf(one: FxRate): FxQuote {
  const said = /^(\d{1,12})(?:\.(\d{1,10}))?$/.exec(one.rate); if (!said) throw new RevshareError('FX_RATE_NON_POSITIVE', `rate "${one.rate}" is not a plain number`)
  const [, head = '0', tail = ''] = said
  return { quoteId: one.id, baseCurrency: assertCurrency(one.from), quoteCurrency: assertCurrency(one.into), rateNumerator: BigInt(head + tail) * 10n ** BigInt(minorDigits(one.into)), rateDenominator: 10n ** BigInt(tail.length + minorDigits(one.from)), asOfMs: one.asOf, source: one.source }
}
export const checkRate = (one: FxRate) => { validateFxQuote(quoteOf(one)) }
export const saleOf = (one: ShareSale): SettledSaleInput => ({ saleId: one.id, settledAtMs: one.on, status: one.state, currency: one.currency, netAmountMinor: whole(one.net), ...(one.words ? { description: one.words } : {}) })
export const checkSale = (one: ShareSale) => { assertCurrency(one.currency); assertNonNegativeMinor(whole(one.net)); selectSettledPeriodSales([saleOf(one)], { startMs: one.on, endMs: one.on + 1 }) }

/** A rate to bill with: typed by somebody, or `auto`, fetched for the day. */
export type Offered = FxRate & { auto?: true }
const inverse = (rate: string) => { const { value, scale } = parseDecimal(rate, { maxDecimals: 10 }), all = roundHalfUpDiv(scale * 10n ** 10n, value).toString().padStart(11, '0'); return `${all.slice(0, -10)}.${all.slice(-10)}`.replace(/\.?0+$/, '') }
/** What an invoice in `into` may be worked out with: every typed rate and, for a money nobody typed a fresh one for, the one fetched for that day (`server/rates.ts`).
 * One of another day is never taken. */
export function ratesFor(typed: readonly FxRate[], fetched: readonly Rate[], home: string, into: string, at: number): Offered[] {
  const day = new Date(at).toISOString().slice(0, 10), have = new Set(typed.filter((one) => one.into === into && one.asOf <= at && at - one.asOf <= DEFAULT_MAX_FX_AGE_MS).map((one) => one.from))
  const out: Offered[] = [...typed]
  for (const one of fetched.filter((each) => each.source && each.from === day).sort((a, z) => z.at - a.at)) {
    const from = into === home ? one.currency : into === one.currency ? home : undefined
    if (!from || have.has(from)) continue
    have.add(from)
    out.push({ id: one.id, from, into, rate: (into === home) === (one.per === 'theirs') ? one.rate : inverse(one.rate), asOf: Date.parse(day), source: one.source!, by: one.by, at: one.at, auto: true })
  }
  return out
}

export interface Asked { id: string; client: string; from: number; until: number; currency: string; bps: number; by: string; at: number }
/** The invoice for what is asked. Throws a `RevshareError` when a rate is missing, or older than a day at the moment it is made: it never falls back to an old one. */
export function made(sales: readonly ShareSale[], rates: readonly Offered[], asked: Asked): ShareInvoice {
  const theirs = sales.filter((one) => one.client === asked.client).sort((a, z) => a.on - z.on || (a.id < z.id ? -1 : 1)).map(saleOf), some = selectSettledPeriodSales(theirs, { startMs: asked.from, endMs: asked.until })
  if (!some.length) throw new RevshareError('INVALID_PERIOD', 'nothing was settled in that time')
  const invoice = issueRevshareInvoice({ invoiceId: asked.id, partnerId: asked.client, period: { startMs: asked.from, endMs: asked.until }, issuedAtMs: asked.at, invoiceCurrency: asked.currency, shareBps: asked.bps, sales: some, fxQuotes: rates.filter((one) => one.into === asked.currency).map(quoteOf), fxPolicy: { maxAgeMs: DEFAULT_MAX_FX_AGE_MS } })
  const used = new Set(invoice.byCurrency.flatMap(({ fx }) => (fx.kind === 'quoted' ? [fx.quoteId] : [])))
  return {
    id: asked.id, client: asked.client, from: asked.from, until: asked.until, currency: asked.currency, bps: asked.bps, gross: plain(invoice.totalConvertedGrossMinor), share: plain(invoice.totalShareMinor),
    lines: invoice.lines.map((one) => ({ sale: one.saleId, on: one.settledAtMs, currency: one.sourceCurrency, net: plain(one.sourceAmountMinor), converted: plain(one.convertedGrossMinor), share: plain(one.shareAmountMinor), ...(one.description ? { words: one.description } : {}), ...(one.fx.kind === 'quoted' ? { fx: one.fx.quoteId } : {}) })),
    rates: rates.filter((one) => used.has(one.id)).sort((a, z) => (a.id < z.id ? -1 : 1)).map(({ id, from, into, rate, asOf, source, auto }) => ({ id, from, into, rate, asOf, source, ...(auto ? { auto } : {}) })),
    state: 'issued', by: asked.by, at: asked.at,
  }
}
/** Another one of theirs, not taken back, that covers some of the same days. */
export const overlaps = (all: readonly ShareInvoice[], one: Pick<ShareInvoice, 'id' | 'client' | 'from' | 'until'>) => all.find((had) => had.id !== one.id && had.client === one.client && had.state !== 'void' && had.from < one.until && one.from < had.until)
/** Each invoice stands in Money as one bill under this name, so it can never have two. */
export const billId = (one: Pick<ShareInvoice, 'id'>) => `rs-${one.id}`
/** The invoice as it stands now: paid or cancelled is read off its bill, whichever page it was done on. */
export function standing(one: ShareInvoice, bill: Pick<Bill, 'state'> | undefined): ShareInvoice {
  if (!bill) return one
  const state = one.state === 'void' || bill.state === 'void' ? 'void' : bill.state === 'paid' ? 'paid' : 'issued'
  return state === one.state ? one : { ...one, state }
}
/** The bill an invoice stands as: one line, of exactly our share, owed by the client. */
export const billFor = (one: ShareInvoice, who: string, words: string, bills: Bill[], sent: string, due: string): Bill => newBill(bills, 'in', one.currency, one.by, {
  id: billId(one), who, row: one.client, lines: [{ id: `${billId(one)}-line`, words, count: 1, price: one.share }], tax: '0', sent, due, state: 'sent', at: one.at,
})
/** The invoice a sale already stands on. */
export const billedOn = (all: readonly ShareInvoice[], sale: string) => all.find((one) => one.state !== 'void' && one.lines.some((line) => line.sale === sale))

/** The app's one-word reasons (`base/kind.ts`) for what the rules refuse. Every trouble with a rate is "count it again". */
export const WHY = {
  INVALID_INPUT: 'unfilled', INVALID_CLOCK: 'unfilled', INVALID_PERIOD: 'unfilled', INVALID_MONEY: 'unfilled', INVALID_CURRENCY: 'unfilled', INVALID_SHARE_BPS: 'unfilled', INVALID_FX_POLICY: 'recount', DUPLICATE_SALE_ID: 'said', UNSETTLED_SALE: 'recount', SALE_OUTSIDE_PERIOD: 'recount',
  FX_RATE_MISSING: 'recount', FX_RATE_NON_POSITIVE: 'unfilled', FX_CURRENCY_MISMATCH: 'recount', FX_QUOTE_IN_FUTURE: 'recount', FX_RATE_STALE: 'recount', FX_QUOTE_AMBIGUOUS: 'recount',
} as const satisfies Record<RevshareErrorCode, string>
