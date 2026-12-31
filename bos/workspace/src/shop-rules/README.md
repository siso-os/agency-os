# Shop rules for Agency OS

Pure in-memory commerce and landed-cost rules wired through the official `index.ts` runtime door into Agency OS (`order-rules`, `prices`, `buying`, `deliver`, `shop`, and `server/shop.ts`). The app still owns the single business database; this directory has no startup code, storage adapter, route, external package import or network call. The seven Postgres commerce packages remain untouched outside this kit pending final retirement approval.

Run from `packages/siso-blocks` with the workspace dependencies installed.

```sh
npx vitest run --project blocks --maxWorkers=1 bos/test/workspace-shop-rules-port.test.ts bos/test/shop-rules-runtime.test.ts bos/test/shop-rules-g3-g5-g6-g7.test.ts bos/test/module.test.ts bos/test/modular-swaps.test.ts
```

## Contract

Use bigint minor units, including whole đồng. Pass zoned instants and a business day explicitly. Use `signedMinor` for signed postings, `minor` for unsigned fields and `units` for canonical unsigned decimal strings. Use SQLite STRICT INTEGER with bigint reads and validate timestamp text on input. Allocation and currency conversion retain arbitrary precision for intermediate products and analytical amounts. Check signed range on persistence.

```ts
import { Receipt, receiptFloor, returnCost } from "./index.ts"

const receipt = new Receipt({
  lines: [{ lineId: "a", valueMinor: 300n, quantity: 3n }],
  charges: [{ kind: "freight", basis: "quantity", amountMinor: 2n }],
})
const lot = receipt.post().lots[0]!
const floor = receiptFloor(receipt, "a", "item", "VND", 0n) // 101 per unit
const first = returnCost(lot, 0n, 1n) // 101 removed, 100 credited
```

- `stockDocument` and `changeSale` return the next snapshot. Publish only after success. Keep the returned refusal record even when no order was created. Use `MemoryBook.read/publish` to reject concurrent stale decisions and recompute from a fresh snapshot. These examples and the tests operate on small snapshots.
- A future SQLite caller must read facts, enforce unique business keys and commit all affected rows together in one write transaction. Never save a second copy of the books. Use stable, unique movement IDs across operations, reserving the hold, release, commit and credit prefixes for sales. Persist dated receipts, payment evidence, approval history and idempotency records. Keep invoice records append-only.
- Inputs are trusted domain facts. Resolve access, supplier counts, accounting boundaries, live prices, delivery options, bank evidence and the demand mapping on the host. Check `authorize` before privileged stock or approval commands, and `project` each output row. Sale commands check access internally. Stock, promises and supplier purchase drafts can be used independently. A supplier promise needs a current count and is separate from an issue of local stock.
- Persist the pending dispatch **before** I/O. After a timeout, probe independently using the stable sale ID. The host controls pause and writer epochs. No issuer, bank or carrier runs here.

## Source inventory

IDs follow [the shop checklist](../../../../inside/shop-rules.md). Its 18 fixes are marked **fix**. Four safeguards already passed upstream. Rows 11 and 19 were explicitly outside the engines and have no port. Row 21 covers sale day only. The web and regional rules identified by the checklist are included alongside the seven packages in ADR-0032. Every implemented row has a numbered case in [the port suite](../../../test/workspace-shop-rules-port.test.ts).

| ID | Status | Source under packages | Rule and local entry |
|---|---|---|---|
| 01 | fix | inventory / supplier, accounts, corrections | Opt-in supplier shortage, provisional cost, oldest cover, open-period correction and newest-first return via stockDocument |
| 02 | kept | inventory / ledger, holds, commands | Only one sale or hold can take the last piece via stockDocument and MemoryBook |
| 03 | fix | orders-pos / invoicing, inventory / lots | Distinct line costs for repeated products and intact lots on SKU merge via priceQuote, creditNote and stockDocument |
| 04 | fix | inventory / lots, ledger | Bounded display and opened units retain SKU, serial, own price and cost via stockDocument |
| 05 | fix | shop / pay tests, pack-vn-sea / vat-vn | Round inclusive net first, half up, via inclusiveVat |
| 06 | fix | orders-pos / lifecycle, store, read-back-outbox / outbox | Immutable unique invoice and independent verification after uncertain dispatch via changeSale, restoreWriter and dispatch |
| 07 | fix | orders-pos / tenders | Only confirmed transfers pay, cash alone gives change via capturePayment |
| 08 | fix | treasury-recon / review | Exact settlement of named invoices for a single customer or review via match |
| 09 | fix | orders-pos / tenders | Trade-in pays without affecting tax or cash via settlement |
| 10 | fix | orders-pos / lifecycle, store | Preorder invoice and stock commit preserve original deposits atomically via changeSale |
| 11 | outside | none | Shift register and close |
| 12 | kept | treasury-recon / treasury | Dated document and unambiguous evidence via match |
| 13 | fix | pack-vn-sea / cod-carriers | COD less deposit plus delivery, fee and collection variances via codDue and reconcileCod |
| 14 | fix | purchasing / sync_drafts, orders-pos / lifecycle | One draft per supplier follows amendments and cancellation via syncDrafts and changeSale |
| 15 | fix | purchasing / extractor | Blank availability is unknown, missing codes above 20% trigger review via supplierSheet |
| 16 | fix | pricing / pricing, receipt, orders-pos / invoicing, store | Recheck live floors, conserve discounts and retain refusals via quotePrice, receiptFloor and changeSale |
| 17 | kept | inventory, pricing, purchasing, orders-pos / veil | Flat allowlists and separate cost grants via project |
| 18 | fix | shop / pay tests, inventory / holds | Exact expiry, late payment review and current delivery and item prices via levels and changeSale |
| 19 | outside | none | Marketplace buffer and payout variance |
| 20 | fix | orders-pos / migration guard, treasury-recon and read-back-outbox / range tests | Signed 64-bit postings, zoned instants and SQLite column checks via signedMinor, instant and checkColumns |
| 21 | fix | shop / pay tests | Business-local sale day without moving the instant via saleDay |
| 22 | fix | purchasing / extractor | Predecode UTF-8 TSV limits of 1 MiB, 10,000 rows and two columns via supplierSheet |
| 23 | kept | inventory, pricing, purchasing, orders-pos / server | Independent session, grants and step-up checks via authorize and changeSale |
| 24 | fix | treasury-recon / review | Read-only daily customer drift in both directions via dailyBalances |

Related inventory rules from ledger, counts, transfers and reorder use FIFO or earliest expiry, track transfers in transit until receipt or cancellation, exclude unknown cost from value, weight lifetime receipt costs by quantity and alert at or below available-stock thresholds. Purchasing follows independent approval, dispatch, partial receipt, completion and close.

## Shop controls

Four controls that refuse by default. Each has its working case and its planted violations in [the controls suite](../../../test/shop-rules-g3-g5-g6-g7.test.ts). They are exported from `index.ts`; a page or route is covered only once it calls them.

| ID | Rule | Entry |
|---|---|---|
| G3 | A bulk supplier row more than 30% above or below its active cost is `held_for_review`, as is one with no comparable cost. Held rows change no cost or stock. Someone other than the importer, holding `purchasing.approve`, releases it with a reason. | `stageCostImport`, `reviewHeldCost`, `applyCostImport` |
| G5 | Available stock is `onHand - reserved - damagedHold`. A sale or quote beyond it throws `StockShortage`, listing each shortage. | `stockPosition`, `requireAvailable` |
| G5 / D52 | A line must bring in its landed cost plus a floor in basis points of that cost, rounded up per unit. A manager override needs a reason and returns audit rows. It never reaches below landed cost, as in row 16. | `minAllowedPrice`, `enforceMarginFloor` |
| G6 | A refund, return or void above its threshold (zero unless set) needs an approver who is neither requester nor cashier, nor the order's creator when `separateCreator` is on. Earlier reversals of the same sale count toward the threshold. A used key is refused. | `approveReversal`, `reverseSale` |
| G7 / D53 | Customer and supplier debt is `invoiced - paid - credited + reversed`, from posted events only. A saved balance off by one minor unit throws `DebtDriftError`. | `deriveDebts`, `verifyDebtConservation` |

```ts
const staged = stageCostImport({ id, maker, at, rows }, costs)
const { costs: next, batch, applied } = applyCostImport(staged, costs) // held rows stay in batch

requireAvailable([stockPosition(stock, place, at, damagedHold)], lines)
const audit = enforceMarginFloor(saleId, priced, 1000n) // 10% over landed cost

const { shop, approvals } = reverseSale(current, log, saleId, { action: "void" }, ctx, request, approver)
verifyDebtConservation(events, savedBalances)
```

Save each result with the records it came from in one write transaction: `costs` with `batch`, `audit` with the sale, `approvals` with the reversal. For a void or credit note call `reverseSale`; `changeSale` alone checks one person's grant, not a second person.

## Landed cost

| ID | Source | Rule |
|---|---|---|
| LC1 | landed-cost / allocator | Positive whole line totals and measures. Split freight, customs duty, insurance, brokerage, handling and optional import VAT separately by value, quantity, total weight or total volume. Largest remainders win, then lexical line ID. Recoverable VAT stays outside stock. |
| LC2 | landed-cost / fx-ledger | Directed minor-unit rates, UTC as-of lookup, seven-day default age, audited line overrides, explicit chronological corrections and signed half-even conversion. |
| LC3 | landed-cost / receipt | Recompute drafts from original amounts. Freeze the posted lot and rate. Separate proposer and approver, apply late invoices once, stack overlays in margin only. |
| LC4 | pricing / receipt | Round current unit cost up before adding minimum margin. Unit displays use half-even rounding. |
| LC5 | siso-blocks / bin/transaction-invariants.mjs | Return cumulative half-up shares of exact totals. Goods credit and freight expense reconcile. Revised charges split between expense and stock without rewriting prior returns. Sales credits separately telescope net and tax as in orders-pos. |

Adapted from SISO's MIT commerce sources in this repository. Web checkout behavior follows the shop tests.

## MIT License

Copyright (c) 2026 SISO contributors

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
