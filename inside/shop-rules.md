| Rule | Before changes | On this branch | Test evidence |
| --- | --- | --- | --- |
| 1. Opt-in supplier shortage, provisional cost and receipt correction | broken | fixed | [workspace-shop-rules-port.test.ts](../bos/test/workspace-shop-rules-port.test.ts) • rule 1, [shop-rules-runtime.test.ts](../bos/test/shop-rules-runtime.test.ts) |
| 2. One sale wins the last unit | kept | kept | [workspace-shop-rules-port.test.ts](../bos/test/workspace-shop-rules-port.test.ts) • rule 2, [shop-rules-runtime.test.ts](../bos/test/shop-rules-runtime.test.ts) |
| 3. Separate costs on repeated products and intact lots on merge | broken | fixed | [workspace-shop-rules-port.test.ts](../bos/test/workspace-shop-rules-port.test.ts) • rule 3 |
| 4. Display and opened units share a SKU with bounded quantity and a separate price | broken | fixed | [workspace-shop-rules-port.test.ts](../bos/test/workspace-shop-rules-port.test.ts) • rule 4 |
| 5. Round net first on inclusive prices | broken | fixed | [shop / pay.test.mjs](../../shop/test/pay.test.mjs) • inclusive VAT, [pack-vn-sea / money.test.ts](../../pack-vn-sea/test/money.test.ts) • inclusive VAT, [workspace-shop-rules-port.test.ts](../bos/test/workspace-shop-rules-port.test.ts) • rule 5 |
| 6. One immutable invoice per sale and read back after timeout | broken | fixed | [workspace-shop-rules-port.test.ts](../bos/test/workspace-shop-rules-port.test.ts) • rule 6, [shop-rules-runtime.test.ts](../bos/test/shop-rules-runtime.test.ts) |
| 7. Promises cannot settle an order, verified transfers cannot overpay | broken | fixed | [workspace-shop-rules-port.test.ts](../bos/test/workspace-shop-rules-port.test.ts) • rule 7, [shop-rules-runtime.test.ts](../bos/test/shop-rules-runtime.test.ts) |
| 8. Exact multi-invoice bank allocation or human review | broken | fixed | [workspace-shop-rules-port.test.ts](../bos/test/workspace-shop-rules-port.test.ts) • rule 8 |
| 9. Trade-in pays without changing tax or cash | broken | fixed | [workspace-shop-rules-port.test.ts](../bos/test/workspace-shop-rules-port.test.ts) • rule 9 |
| 10. Atomic preorder invoice preserves deposit date and method | broken | fixed | [workspace-shop-rules-port.test.ts](../bos/test/workspace-shop-rules-port.test.ts) • rule 10 |
| 11. One box per shift, cash-only expectation and close guard | not our job yet | outside scope | No shift register or accounting close engine in these packages. Rule 9 tests the tender split. |
| 12. Match only with a dated source document | kept | kept | [workspace-shop-rules-port.test.ts](../bos/test/workspace-shop-rules-port.test.ts) • rule 12 |
| 13. COD excludes deposit, separates delivery and shows shortfalls | broken | fixed | [pack-vn-sea / adapters.test.ts](../../pack-vn-sea/test/adapters.test.ts) • COD due, opposite differences, [workspace-shop-rules-port.test.ts](../bos/test/workspace-shop-rules-port.test.ts) • rule 13 |
| 14. One draft per supplier follows sale changes | broken | fixed | [workspace-shop-rules-port.test.ts](../bos/test/workspace-shop-rules-port.test.ts) • rule 14 |
| 15. Blank availability and supplier sheet drift | broken | fixed | [workspace-shop-rules-port.test.ts](../bos/test/workspace-shop-rules-port.test.ts) • rule 15 |
| 16. Refuse below-cost discounts and preserve refusals | broken | fixed | [workspace-shop-rules-port.test.ts](../bos/test/workspace-shop-rules-port.test.ts) • rule 16, [shop-rules-runtime.test.ts](../bos/test/shop-rules-runtime.test.ts) |
| 17. Server omits restricted cost | kept | kept | [workspace-shop-rules-port.test.ts](../bos/test/workspace-shop-rules-port.test.ts) • rule 17 |
| 18. Expire web holds and recheck prices and delivery | broken | fixed | [shop / pay.test.mjs](../../shop/test/pay.test.mjs) • web hold, changed terms, [workspace-shop-rules-port.test.ts](../bos/test/workspace-shop-rules-port.test.ts) • rule 18 |
| 19. Marketplace buffer and payout variance | not our job yet | outside scope | No marketplace publisher or payout importer in these packages. |
| 20. Signed 64-bit money, zoned instants and migration checks | broken | fixed | [workspace-shop-rules-port.test.ts](../bos/test/workspace-shop-rules-port.test.ts) • rule 20, [shop / pay.test.mjs](../../shop/test/pay.test.mjs) • web money boundary |
| 21. Local sale day and inclusive leave | broken | sale day fixed | [shop / pay.test.mjs](../../shop/test/pay.test.mjs) • local midnight, [workspace-shop-rules-port.test.ts](../bos/test/workspace-shop-rules-port.test.ts) • rule 21. Leave has no owner in these packages. |
| 22. Limit sheet bytes and dimensions before parsing | broken | fixed | [workspace-shop-rules-port.test.ts](../bos/test/workspace-shop-rules-port.test.ts) • rule 22 |
| 23. Each permission check fails independently | kept | kept | [workspace-shop-rules-port.test.ts](../bos/test/workspace-shop-rules-port.test.ts) • rule 23 |
| 24. Read-only daily customer balance comparison | broken | fixed | [workspace-shop-rules-port.test.ts](../bos/test/workspace-shop-rules-port.test.ts) • rule 24 |

## What the tests cover

Four rules already held. Eighteen had failures in the original standalone engines
and now pass inside the workspace's own `bos/workspace/src/shop-rules/` unit, wired
into the single-file SQLite runtime (`business.db`). Two need engines outside this
set. The seven standalone Postgres commerce packages were retired under ADR-0032
once the load test passed and every rule and landed-cost invariant was ported and
proved inside Agency OS. The regional pack (`pack-vn-sea`) stays active without
Postgres. The web shop uses its own SQLite adapter for checkout and callback tests.

- The host must opt in to supplier sales, resolve posted costs and confirmed bank
  evidence, and connect the purchasing hook on the sale transaction. Missing
  supplier counts or bank evidence cannot authorize a sale or payment.
- External tax issuance needs a stable sale key and an independent outbox probe.
  The tested correction path is a credit note. The regional pack produces unsigned
  drafts. No live issuer, bank or carrier is contacted.
- The importer accepts two-column UTF-8 TSV. It reports changes against the last
  accepted code set. The host holds flagged rows for review. Binary workbook
  parsing is outside this importer.
- The host supplies the shop time zone, agreed COD amounts and daily balance
  extract. Run the comparison once per business day under a read-only role.
  The deposit test forbids changing historical payments during conversion.
  There is no general month-close or leave system in these packages.
