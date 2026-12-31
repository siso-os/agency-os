# Period Revenue-Share Invoicing

Pure domain calculator for period revenue-share invoices using integer minor units (`bigint`), explicit basis points (`0..10000`), and fail-closed FX rate freshness enforcement.

The rules (exported by [index.ts](index.ts)) hold no routes, FX feed HTTP clients, databases or system clocks. The host supplies settled sales, FX quotes, and `issuedAtMs`. The page stands on top of it.

## In the app

- **Page**: `#/revshare`. It is one of the pages a business picks in Settings.
- **Records**: `sharesale`, `fxrate`, `shareinvoice` (`kinds.ts`), in the same database as everything else.
- **How**: Write down what a client sold, in the money it was paid in, by hand or from an agreed sale claim. Write down an exchange rate where one is needed. Pick the client, the month and the share: the invoice works itself out. Only owners and whoever pays wages see it.
- **The server refuses** (`server.ts`, by the same rules through `kept.ts`): an invoice on a rate older than 24 hours, or without one; a figure that is not what the ledger comes to; the same days billed twice; a sale changed after it was billed.

## Guarantees

- **Fail-closed FX freshness**: Refuses to issue an invoice whenever a required foreign-currency FX quote is missing, currency-mismatched, non-positive, future-dated (`asOfMs > issuedAtMs`), ambiguous at the latest timestamp, or strictly older than `fxPolicy.maxAgeMs` (`issuedAtMs - asOfMs > maxAgeMs`).
- **Integer money & exact rational FX**: All amounts are non-negative `bigint` minor units and FX rates are exact integer ratios (`rateNumerator / rateDenominator`). Zero floating-point arithmetic is used.
- **Deterministic rounding & line reconciliation**: Uses `half_even` (default), `half_up`, or `floor` integer rounding, then allocates `totalShareMinor` across invoice lines via largest remainders (tie-broken lexically by `saleId`) so `sum(lines.shareAmountMinor) === totalShareMinor` always holds.
- **Strict period & settlement guards**: Refuses unsettled sales, duplicate `saleId`s, and sales outside the half-open period `[startMs, endMs)`.

## Usage

```ts
import { issueRevshareInvoice } from './index.ts'

const invoice = issueRevshareInvoice({
  invoiceId: 'inv-2026-12',
  partnerId: 'partner-north',
  period: { startMs: 1_700_000_000_000, endMs: 1_702_592_000_000 },
  issuedAtMs: 1_702_600_000_000,
  invoiceCurrency: 'USD',
  shareBps: 2500, // 25.00%
  sales: [
    {
      saleId: 'sale-1',
      settledAtMs: 1_700_100_000_000,
      status: 'settled',
      currency: 'EUR',
      netAmountMinor: 100_000n,
    },
  ],
  fxQuotes: [
    {
      quoteId: 'fx-eur-usd-1',
      baseCurrency: 'EUR',
      quoteCurrency: 'USD',
      rateNumerator: 10850n,
      rateDenominator: 10000n,
      asOfMs: 1_702_599_000_000,
      source: 'central-feed',
    },
  ],
  fxPolicy: { maxAgeMs: 86_400_000, roundingMode: 'half_even' },
})
```

## Verification

From the package root:

```sh
npx vitest run bos/test/workspace-intake-claims-revshare.test.ts bos/test/module.test.ts bos/test/modular-swaps.test.ts
```

## MIT License

Copyright (c) 2026 Agency OS contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

Rates: an invoice takes the rate fetched that day (switch on under Exchange rates, an owner's) and shows its day and source. A rate somebody typed in the last day wins. No rate for the day, no invoice.
