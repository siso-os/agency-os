# Ad Spend Ingestion & Attribution

Pure domain engine for daily multi-channel ad spend ingestion (`meta`, `google`, `tiktok`), chat-inbox `ad_id` attribution joins to settled retail invoices, per-ad ROAS/CPA metrics, and deterministic marketing-vs-sales commission splits with returning-buyer policy.

No live ad-network HTTP clients, OAuth tokens, databases, or system clocks live in the pure domain files (`model.ts`, `ingestion.ts`, `attribution.ts`, `lead-sla.ts`). The host supplies exported CSV/JSON rows, chat touch records, settled invoices, and explicit ISO-8601 timestamps. Workspace consumers open the unit through [api.ts](api.ts) (server handlers + pure engine) and [door.tsx](door.tsx) (bilingual EN/VI `LeadAttributionSla` view mounted in Marketing Adverts); pure tests may also import [index.ts](index.ts).

## Lead Assignment & Seller EOD/SLA Reporting

- **First-touch / last-touch UTM & channel attribution** (`lead-sla.ts`): Parses `utm_*`, `ad_id`, click IDs, and workspace `Came` touches with PII stripping (emails and phone numbers redacted).
- **Deterministic SLA & Seller EOD rollups**: Classifies leads as `on_time`, `at_risk`, `breached`, `unassigned`, or `converted` against an injectable UTC `nowIso` clock and computes integer-exact `slaHitRateBps`, `conversionRateBps`, `medianResponseSec`, and minor-unit `attributedRevenueMinor` per seller and per channel/campaign.
- **Role-gated workspace API** (`/api/modules/marketing/lead-sla`, `/capture`, `/assign`, `/reply` via `marketing/requests.ts`): Owner/Manager/Marketing editors can assign leads and inspect full team EOD/SLA; sellers receive strictly their own assigned slice with zero house costs or other sellers' data; unauthorized callers receive `401`/`403`; customer phone/email PII is never returned.

## Guarantees

- **Strict integer minor-unit spend & idempotent ingestion**: Validates ISO dates (`YYYY-MM-DD`), ISO-4217 currencies, non-negative integer `bigint` minor units (rejecting negative numbers, floats, `NaN`, and `Infinity`), and deduplicates deterministically by `(channel, date, adId)`. Identical replays are skipped; conflicting duplicates with different spend, currency, or campaign fail closed with `CONFLICTING_DUPLICATE_SPEND`.
- **Currency-safe rollups**: Summarizes daily and range spend by `(channel, campaignId, adId)`, campaign, channel, and date. Refuses to sum across mixed currencies (`MIXED_CURRENCY_SUM`).
- **Settled-only last-touch attribution**: Links inbound chat threads `(customerId, adId, channel, touchedAtIso)` strictly to `settled` invoices, excluding `draft`, `cancelled`, `refunded`, `void`, and fully refunded invoices. Enforces `touchedAtIso < settledAtIso` (never attributes a post-settlement touch) within the configured `windowDays`.
- **Safe ROAS & CPA**: Returns explicit `null` for `roas`, `roasBps`, and `cpaMinor` when spend is `0n` (and `cpaMinor: null` when conversions are `0`). Never produces `Infinity` or `NaN`.
- **Integer-exact commission splitting**: Classifies each settled invoice as `new_customer_marketing`, `returning_buyer_sales`, or `organic_sales`, validates `marketingBps + salesBps <= 10000`, and conserves `marketingCommissionMinor + salesCommissionMinor + unallocatedPoolMinor === commissionPoolMinor`.

## Usage

```ts
import {
  emptyAdSpendLedger,
  evaluateAdAttribution,
  ingestAdSpendRows,
} from './index.ts'

const ingested = ingestAdSpendRows(
  emptyAdSpendLedger(),
  [
    {
      channel: 'meta',
      date: '2026-12-20',
      campaignId: 'cmp-winter',
      adId: 'ad-101',
      spendMinor: 500_000n,
      currency: 'VND',
    },
  ],
  { ingestedAtIso: '2026-12-21T01:00:00Z' },
)

const report = evaluateAdAttribution({
  ledger: ingested.state,
  touches: [
    {
      customerId: 'cust-01',
      adId: 'ad-101',
      channel: 'meta',
      touchedAtIso: '2026-12-20T09:00:00Z',
    },
  ],
  invoices: [
    {
      invoiceId: 'inv-001',
      customerId: 'cust-01',
      settledAtIso: '2026-12-21T10:00:00Z',
      netRevenueMinor: 2_500_000n,
      currency: 'VND',
      status: 'settled',
      salesRepId: 'rep-01',
    },
  ],
  policy: {
    windowDays: 14,
    commissionPoolBps: 1_000,
    newCustomerMarketing: { marketingBps: 6_000, salesBps: 4_000 },
    returningBuyerSales: { marketingBps: 1_000, salesBps: 9_000 },
    organicSales: { marketingBps: 0, salesBps: 10_000 },
  },
  evaluatedAtIso: '2026-12-22T00:00:00Z',
})
```

## Verification

From the package root:

```sh
npx vitest run bos/test/ad-attribution.test.ts bos/test/module.test.ts bos/test/modular-swaps.test.ts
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
