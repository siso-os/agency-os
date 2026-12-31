// An invoice for a share of a period's sales in several currencies, and its settlement. The arithmetic is `revshare`'s own:
// whole minor units, exact fractions. Added here: a rate has to be fresh twice, when the invoice is made and again when it is
// settled, because the days between the two are where money goes missing without a word.
import { issueRevshareInvoice, RevshareError, type FxQuote, type IssueRevshareInvoiceInput, type RevshareInvoice } from '../revshare/index.ts'
import { clock, must, Refusal } from './refusal.ts'

export type { FxQuote, RevshareInvoice } from '../revshare/index.ts'

const stale = (pair: string, ageMs: number, maxAgeMs: number) =>
  new Refusal('STALE_FX_RATE', `The rate for ${pair} is ${Math.floor(ageMs / 60_000)} minutes old, and ${Math.floor(maxAgeMs / 60_000)} is the most. Get a new one`)

/** The invoice, or no invoice. Every refusal of `revshare` keeps its code; an old rate is STALE_FX_RATE here and at settlement. */
export function invoicePeriodShare(input: IssueRevshareInvoiceInput): RevshareInvoice {
  try { return issueRevshareInvoice(input) } catch (error) {
    if (error instanceof RevshareError) throw new Refusal(error.code === 'FX_RATE_STALE' ? 'STALE_FX_RATE' : error.code, error.message)
    throw error
  }
}

export type Settlement = Readonly<{ invoiceId: string; currency: string; amountMinor: bigint; settledAtMs: number; quoteIds: readonly string[] }>

/** Settles the invoice as it was made. Each rate in it is measured again at this moment: an old one is refused, never quietly
 *  used and never quietly replaced. Make the invoice again with a new rate instead. */
export function settleInvoice(invoice: RevshareInvoice, at: { settledAtMs: number; maxAgeMs: number }): Settlement {
  const now = clock(at.settledAtMs, 'settledAtMs'), max = clock(at.maxAgeMs, 'maxAgeMs')
  must(now >= invoice.issuedAtMs, 'BAD_CLOCK', 'Settled before it was made')
  const quotes = new Set<string>()
  let share = 0n
  for (const line of invoice.lines) {
    must(typeof line.shareAmountMinor === 'bigint' && line.shareAmountMinor >= 0n, 'BAD_MONEY', 'A line is not in whole minor units')
    share += line.shareAmountMinor
    if (line.fx.kind === 'identity') {
      must(line.sourceCurrency === invoice.invoiceCurrency, 'FX_RATE_MISSING', `${line.saleId} has no rate`)
      continue
    }
    const age = now - line.fx.asOfMs
    must(age >= 0, 'FX_QUOTE_IN_FUTURE', `The rate for ${line.saleId} is from the future`)
    if (age > max) throw stale(`${line.fx.baseCurrency}/${line.fx.quoteCurrency}`, age, max)
    quotes.add(line.fx.quoteId)
  }
  must(share === invoice.totalShareMinor, 'TOTAL_MISMATCH', 'The lines do not add up to the total')
  return Object.freeze({ invoiceId: invoice.invoiceId, currency: invoice.invoiceCurrency, amountMinor: share, settledAtMs: now, quoteIds: Object.freeze([...quotes].sort()) })
}

/** Rates that will be too old at `atMs`, so a page can ask for new ones before somebody is refused. */
export const staleQuotes = (quotes: readonly FxQuote[], atMs: number, maxAgeMs: number): FxQuote[] => quotes.filter(one => atMs - one.asOfMs > maxAgeMs)
