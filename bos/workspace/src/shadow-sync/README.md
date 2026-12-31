# Daily Shadow Sync & VND Parity Diff

Pure white-label domain unit for scheduling automated daily side-by-side shadow sync runs against a legacy retail ledger, comparing daily snapshots in exact integer VND (`bigint`), and enforcing a fail-closed N-consecutive-clean-day cutover gate.

No cron daemons, database connections, network calls, or system clocks live in this unit: the host hands in `nowMs`, the books and the daily snapshots. Its door is [index.ts](index.ts). Two places use it: the server's day figures and the comparison command.

## Compare a day

1. Once the day is over, an owner reads this system's side from the real books: `GET /api/pack/figures/2026-12-28`. Save the answer as `agency-os-2026-12-28.json`. It needs a mounted regional pack and books kept in VND. Anyone but an owner gets 403, a day that is not over 409, a day that cannot be compared 422 with the reason.
2. Save the old system's side in the same shape as `legacy-2026-12-28.json` in the same folder, with `"source": "legacy"` and the same `businessId` (the name of the house). Amounts and pieces are whole numbers, as text or as numbers. `totals` may be left out; give them when the old system prints its own.
3. Compare, from the kit:

```sh
node bos/bin/before-after.mjs --shadow <folder> --days 7 [--as-of 2026-12-28] [--json]
```

It opens no browser and writes nothing. `--as-of` is the last day that counts; left out, it is yesterday, so an old folder is never ready. Only exit code 0 means switch over:

| Exit | Meaning |
|---|---|
| 0 | That many days in a row match, to the đồng and the piece |
| 1 | A day differs, or one is missing. Each difference names the order, total or SKU, the figure, and both sides |
| 2 | A file cannot be read, or the command is wrong |
| 3 | Every day so far matches, and there are not enough of them yet |

What a figure means here, so the old system's export can say the same:

- A line is named by the number of the sale. A sale counts on the day it was sold, a return on the day it came back, money on the day it came in (or the day it was at the bank). An older order paid today is therefore in today's ledger with nothing sold.
- `grossSalesVnd` is before discounts, and gross less discounts is what the customer owes, tax in it. `netRevenueVnd` is gross less discounts less returns.
- `codCollectedVnd` is money for a sale after it went out with a carrier who collects. Other cash is `cashCollectedVnd`; transfer, card and everything else is `bankCollectedVnd`. Money paid back is taken off. A payment that was reversed counts nowhere, and neither does a debt set off without money.
- Stock is what was on the shelf when that day closed. A good without a code is listed as `row:<id>`, so it shows up instead of going missing. One never counted by then is left out. Fractions of a piece are refused.

## Guarantees

- **Deterministic daily planning**: Resolves IANA timezone cutoffs (`resolveTargetShadowDay`) and issues idempotent run keys per `(businessId, localDay)` with fail-closed state transitions (`scheduled -> running -> matched | drifted | failed`) and deterministic exponential retry backoff.
- **VND-exact integer parity diff**: Compares legacy vs Agency OS daily snapshots using `bigint` minor units across order count, gross sales, discounts, returns, net revenue, cash/bank/COD collected, per-order presence/amounts, and stock-on-hand counts by SKU. Detects even a `1n` VND discrepancy.
- **Structured diagnostics**: Emits typed discrepancies (`missing_in_new`, `extra_in_new`, `amount_mismatch`, `stock_mismatch`) in deterministic lexical order.
- **Fail-closed cutover gate**: `evaluateCutoverReadiness` returns `cutoverSafe: true` **only** when `N` contiguous calendar days pass with `status === 'matched'`, `0n` VND drift, `0` missing/extra orders, and `0` stock mismatches.

## Usage

```ts
import {
  buildDailyLedgerSnapshot,
  compareDailySnapshots,
  completeShadowSyncRun,
  emptyShadowSyncState,
  evaluateCutoverReadiness,
  planDailyShadowSync,
  startShadowSyncRun,
} from './index.ts'

const planned = planDailyShadowSync(
  emptyShadowSyncState(),
  {
    businessId: 'shop-sample-01',
    timeZone: 'Asia/Ho_Chi_Minh',
    cutoffHour: 23,
    cutoffMinute: 0,
  },
  1_798_556_400_000,
)

const started = startShadowSyncRun(planned.state, planned.run.runKey, 1_798_556_405_000)

const legacy = buildDailyLedgerSnapshot({
  source: 'legacy',
  businessId: 'shop-sample-01',
  localDay: planned.targetLocalDay,
  orders: [
    {
      orderId: 'ord-001',
      grossSalesVnd: 500_000n,
      discountVnd: 50_000n,
      returnsVnd: 0n,
      netRevenueVnd: 450_000n,
      cashCollectedVnd: 450_000n,
      bankCollectedVnd: 0n,
      codCollectedVnd: 0n,
    },
  ],
  stockBySku: [{ sku: 'SKU-A', onHandQty: 14n }],
})

const current = buildDailyLedgerSnapshot({
  ...legacy,
  source: 'agency_os',
})

const report = compareDailySnapshots(legacy, current)
const completed = completeShadowSyncRun(started.state, planned.run.runKey, report, 1_798_556_410_000)
const verdict = evaluateCutoverReadiness({
  businessId: 'shop-sample-01',
  requiredConsecutiveDays: 1,
  runs: Object.values(completed.state.runs),
})
```

## Verification

From the package root:

```sh
npx vitest run bos/test/shadow-sync.test.ts bos/test/module.test.ts bos/test/modular-swaps.test.ts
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
