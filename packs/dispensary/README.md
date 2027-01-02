# Dispensary pack

A licensed cannabis shop on the SISO Agency OS base: lots on sale and on hold, checked sales, customers and their
prescriptions, returns and waste destroyed with a witness. Six pages (Today, Stock, Sales, Customers, Returns, Team),
four roles, three agents, demo records only.

Why this industry first: of the three SISO-owned industries (cannabis dispensaries, a shop front for one, cafes),
cannabis has the most real material by far: a working till engine with its own types, role rules and demo seed
(about 2,160 files), where cafes has about 100 and no pack material yet.

## In the Agency OS

`node packs/build.mjs packs/dispensary/extension.ts <folder>`, then start the server with `OWN_BUNDLES=<folder>`. That gives it the
pack's roles (`GET .../may/<action>`), the lot check (`POST .../lots/check`, and the agent tool `lot_check`) and a page for the team.
It works where the business counts in baht. Proof: `bos/test/dispensary-extension.test.ts`.

## What it took, and from where

The paths below refer to the original dispensary till.

| Here | Taken from |
|---|---|
| capabilities `dispensary.sell`, `refuse`, `take-return`, `approve-return`, `void`, `recall`, `destroy`, `witness`, `notify`, `set-pin` | `os/core/access.ts` `ACTION_TEXT` (the till's actions and their English labels) |
| roles Budtender, Manager, Shop owner, and what each holds | `os/core/access.ts` `ROLE_ACTIONS` (budtender; manager adds approve, void, recall, destroy; owner adds set PINs) and `ROLE_TEXT` |
| object `lot` (strain, product, type, THC, grams, price per gram, COA, sell-by date, supplier) and its stages on sale / on hold | `os/core/types.ts` `Lot`, `os/core/stock.ts` (a lot is sellable or held) and `os/core/rules.ts` (`LOT_NO_COA`, `LOT_NO_GACP`) |
| object `sale` | `os/core/types.ts` `Dispense` (lines, total, payment, voided) and the 15-minute void window in `os/core/rules.ts` |
| object `customer` (ID masked, never stored whole; consent; prescription) and refused | `os/core/types.ts` `Customer`, `Prescription`, `Refusal`; `os/core/rules.ts` (`MIN_AGE` 20, the vulnerable-customer check) |
| object `return`, stages in quarantine / destroyed with a witness | `os/core/returns.ts` and the waste move in `os/core/seed.ts` |
| pages Today, Stock, Sales, Customers, Returns | the till's tabs (`os/app/src/shell.tsx`) and screens (Today, Customers, Sell, Stock, Returns, Report) |
| agents Ask the shop, Lot check, Recall notice | `system/MODULES.md` M11 Agent (the answer engine) and M6 Compliance; `RecallNotice` in `os/core/types.ts` |
| every demo record | `os/core/seed.ts` (`seedDemo`, `seedTills`, `seedExpired`): the made-up shop Demo Buds, its staff Nok, Beam, Ploy and Tom, its customers "(demo)" and its Demo Farm lots |

New here: the lot stages "past its date" and "recalled" as board columns, the "Shop agent" role the agents act as,
and the refund-approved return. Nothing in this pack is any real shop's, person's or farm's.
