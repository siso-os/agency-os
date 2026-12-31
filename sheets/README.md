# Sheets: typed records with Excel formulas

## Existing storage and lossless adoption

Cells are stored in Postgres `sheets.sheet_row.values` as a JSONB object keyed by
`sheet_column.key`. Field definitions and settings live in `sheets.sheet_column`;
formula fields keep their expression in `config.expression` and are projected on
read. Currency keeps the integer micros shape
`{ amountMicros, currencyCode }`; VND 80,000 is `80000000000` micros. Records have
an optimistic version, and the existing change journal holds raw values for undo.

No existing values, keys, IDs, timestamps, versions, or expressions are rewritten.
The read adapter adopts existing sheets directly, so there is no SQL data migration
and no second workbook database. Legacy Airtable expressions, including date and
text functions, keep their original evaluator. A literal string beginning `=` in
an existing sheet remains literal. Tests cover legacy preservation and remounting
the block against the same database.

## Excel support

The Apache-2.0 **dream-num/univer 1.4.0** core, sheets and formula plugins run
headlessly on the server under the existing Glide grid. No Univer Pro service or
licence is required. Upstream: https://github.com/dream-num/univer ; public
headless/facade APIs: https://docs.univer.ai/guides/sheets/getting-started/node .
Package licences and notices ship with the pinned npm dependencies.

- Type `=SUM(B1:B10)` in a text, long-text, number, currency, or percent cell, or
  select that cell and use the formula bar. The API saves `{ formula: "=…" }` at
  its normal field key. The read response contains the evaluated scalar (currency
  remains integer micros), plus `_formulas: { fieldKey: "=…" }` for editing.
- A formula field whose expression starts `=` uses Univer. Its expression is a
  row-1 template: relative references fill down; `$B$1` stays anchored. `{Field
  label}` or `{fieldKey}` references address that field in the current row.
- `SUM`, `IF`, `ROUND`, `SUMIFS`, `VLOOKUP` and `XLOOKUP` use Excel syntax. For
  example `=VLOOKUP(A1,'Nhà cung cấp'!A1:B20,2,FALSE)` reads a table in this base.
- Row 1 is the **first saved record**, with no header row. Column letters follow
  saved field order. Filtering, grouping, hidden fields, sorting and pagination
  do not change calculation addresses; the bar displays the saved address.
- Formula field settings accept `numberFormat: "number" | "vnd" | "percent"`
  and `decimals`. `vnd` displays `100.000 ₫`. Presentation does not change results.
- Pricing: `=ROUND({Giá vốn}/(1-{Biên mục tiêu}),0)`; actual margin:
  `=IF({Giá bán}>0,({Giá bán}-{Giá vốn})/{Giá bán},0)`.
- Stock cover: `=IF({Bán / ngày}>0,ROUND({Tồn kho}/{Bán / ngày},1),0)`.
- Purchase quantity: `=MAX(0,ROUNDUP(F1*14-E1,0))` when E is stock and F daily sales.

Every calculation uses the complete saved rows of only the caller-visible tables
in the same base. Workspace, role, and profile ownership checks remain on the
server. A restricted table is absent from the caller's workbook, so a reference
produces an error instead of revealing values. Put cost/margin sheets behind a
table access limit. Unknown references, division errors and circular
references display as cell errors. Unsafe currency-micros results display `#NUM!`.

Writes, version conflicts, batch limits, idempotency, undo, import, export and the
other grid layouts use the existing API. The browser uses one SSE connection for
its workbook and reloads dependent results after edits, including sibling edits.
New formula controls use the host kit's EN/VI locale catalog.

## Bounds

- References are positional in the current saved order. Inserting/deleting fields
  or deleting rows does not rewrite saved A1 formulas; review formulas after such
  structural edits. Renaming a table does not rewrite cross-table names.
- Cross-base/external workbooks and structured table references are not supported.
  Excel spill arrays are not materialized as saved records. CSV/XLSX exports keep
  the existing safe contract: evaluated values, not executable formulas.
- Legacy Airtable expressions are evaluated before Excel; a legacy expression
  depending on a new Excel result is not supported. Use an `=` formula for that
  dependency. Existing legacy expressions and their dependencies are preserved.
- The adapter rebuilds an isolated workbook per read/write response; very large
  formula workbooks have not been load-tested. Calculation waits at most 10 seconds.
- The screen speaks Vietnamese (the kit's default) or English when the host asks
  (`lang`, `<html lang="en">`): every word goes through `web/words.ts` (keyed by the
  Vietnamese) or `web/i18n.ts`, and `test/web/words.test.ts` fails on a word that
  does not. The screen sends its language on every call (`x-lang`; the older `x-siso-lang` is still read), so what
  the server names when it makes a table (the first view, a blank table's first
  field) is in it. A cell's own format (VND, dates) stays Vietnamese; the data
  people type is never translated.

The checks are in `test/univer.test.ts` and `test/sheets-narrative.test.ts`.

## Settings

The host's own words are settings, never code. Pass them to `createSheetsBlock(options)` or set the env var; an
option wins over the env, and the defaults are neutral. A bad value stops the block mounting, naming the setting.

| Option | Env | Default | What it is |
|---|---|---|---|
| `lookupKind` | `SHEETS_LOOKUP_KIND` | `product` | the `BlockHost.lookup` kind a new ERP record field reads |
| `erp.kinds` | `SHEETS_ERP_KINDS` | `stock,price_list,suppliers` | the `BlockHost.datasets` lists the ERP base copies, in order |
| `erp.baseName` | `SHEETS_ERP_BASE_NAME` | `Kho, giá, nhà cung cấp (ERP)` | the ERP base's name, set when it is first made |
| `erp.currency` | `SHEETS_CURRENCY` | `USD` | the ISO 4217 code of a NEW ERP base, and of a new money column that names none. An existing column keeps the code it records (change it in the field's settings). A host in Vietnam sets `VND` before its first ERP sync |
| `demoBaseName` | `SHEETS_DEMO_BASE_NAME` | `Cửa hàng mẫu` (`Sample shop` for a screen in English) | the demo base's name; the demo is found by it, so it is made once |
| `workspaceOf` | - | one workspace, `default` | the tenant a user's sheets live in |

`GET /api/b/sheets/me` tells the page which lookup kind and base names are in force. The demo base
(`POST /api/b/sheets/demo`, "Cửa hàng mẫu"; with `?lang=en` "Sample shop", in English) is a made-up stationery shop with placeholder suppliers and competitors.
The web entry takes `signInPath` (default `/login`) for the host's sign-in page. A host with no web build serves the
release's built screen at `/b/sheets` (`sheets/dist`, `mountScreen` in `@siso-blocks/host`).
The home has at most one filled button: "Base mới" once a base exists, the empty state's "Tạo base mẫu" when there
are none, and none while loading (`test/web/home.test.tsx`).
