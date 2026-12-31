# Sheets block API (for people's screens and for agents alike)

Every action the page does is one of these JSON routes. They sit under `/api/b/sheets/` behind the host's session guard
(no session 401, expired 401, deactivated 401; a host may refuse its bots with 403). An agent calls them with the same
session rules as a person.

- Answers: `{ "data": ..., "meta": { "nextCursor"?: "<row id>" } }`. Refusals: `{ "error": { "code", "message" }, "detail": message }`
  with 401 (no session), 403 `FORBIDDEN` (capability), 404 `NOT_FOUND` (not there or not yours to see; another workspace's
  ids are 404 too), 409 `SHEETS_VERSION_CONFLICT` / `SHEETS_IDEMPOTENCY_KEY_REUSED` / `SHEETS_IDEMPOTENCY_IN_PROGRESS` /
  `SHEETS_NOTHING_TO_UNDO`, 422 `INVALID_REQUEST` / `SHEETS_IMPORT_FAILED`.
- `Idempotency-Key` (optional, 1–200 chars) on any write: the same key with the same body answers what it answered
  before and changes nothing; with a different body it is 409. Without one, every call is new.
- `If-Match: <version>` (a row's `version`): required on a row edit, optional on a row delete. Stale → 409, nothing saved.
- Capabilities (the host maps its roles): `sheets.read`, `sheets.write`, `sheets.manage` (manage also sees every table
  whatever role limit it has). For example: an owner role manages; staff roles read and write; a viewer role reads.

| Method | Path | Needs | What |
|---|---|---|---|
| GET | `/me` | read | the caller as the block sees them: `{ id, name, roles, workspaceId, can: {read, write, manage}, erp, erpBase, lookupKind, erpBaseName, demoBaseName }` (`erp`: the host has a lookup; `erpBase`: it shares lists; the rest: the settings in force) |
| GET | `/bases` | read | bases with table count, star and last-opened for the caller |
| POST | `/bases` | manage | `{ name, color?, initials? }` → a base with one empty table |
| PATCH | `/bases/:baseId` | manage | `{ name?, color?, initials? }` |
| POST | `/bases/:baseId/duplicate` | manage | `{}` → a full copy (tables, fields, rows, views, role limits, links remapped) |
| DELETE | `/bases/:baseId` | manage | refused if it holds a table you cannot see or another base links to it |
| PUT | `/bases/:baseId/me` | read | `{ starred?, opened? }` — the caller's own star / last-opened |
| POST | `/demo` | manage | seeds the "Cửa hàng mẫu" base once (`?lang=en`: "Sample shop", in English): a made-up shop's supplier stock, competitor price watch and content calendar |
| GET | `/tables?baseId=` | read | tables (with their fields) the caller can see |
| POST | `/tables` | manage | `{ labelSingular, labelPlural, baseId? }` |
| GET | `/tables/:tableId` | read | one table with its fields |
| PATCH | `/tables/:tableId` | manage | `{ labelSingular?, labelPlural?, description? }` |
| DELETE | `/tables/:tableId` | manage | refused if another table links to it or it is the base's last |
| POST | `/tables/:tableId/columns` | manage | `{ label, type, options?, config?, description?, position?, duplicateOf?, copyValues? }` |
| PATCH | `/tables/:tableId/columns/:columnId` | manage | `{ label?, type?, options?, config?, description? }` — a type change converts what it can |
| DELETE | `/tables/:tableId/columns/:columnId` | manage | refused while a formula, lookup or rollup reads it |
| GET | `/tables/:tableId/columns/:columnId/conversion?type=` | manage | what a type change would keep and lose, changing nothing |
| GET | `/tables/:tableId/records?limit=&cursor=` | read | `{ records, totalCount }`, oldest first, 1–200 per page, `meta.nextCursor` for the next |
| GET | `/tables/:tableId/records/:recordId` | read | one row (what a live update re-reads) |
| POST | `/tables/:tableId/records` | write | `{ values: { fieldKey: value } }` |
| POST | `/tables/:tableId/records/batch` | write | `{ records: [{ values }] }` (1–500) — all or none, one undo |
| PATCH | `/tables/:tableId/records/:recordId` | write | `If-Match` + `{ values }` |
| PATCH | `/tables/:tableId/records` | write | `{ records: [{ id, version, values }] }` (1–500) — every row must be its version, or none is saved |
| DELETE | `/tables/:tableId/records/:recordId` | write | optional `If-Match` |
| POST | `/tables/:tableId/records/delete` | write | `{ records: [{ id, version? }] }` (1–500) |
| POST | `/tables/:tableId/undo` | write | undo the caller's own last change in this table (one edit, paste, add or delete); 409 if someone changed those rows since |
| GET | `/tables/:tableId/views` | read | saved views (sorts, hidden fields, filters, group by, and since 0.2.0 `layout` `grid\|kanban\|gallery\|calendar\|form` with `stackBy` (a single select), `dateField` (date, date-time, created/modified time), `coverField` (attachment); a wrong kind is 422) |
| POST | `/tables/:tableId/views` | write | `{ name, state?, duplicateOf? }` |
| PATCH | `/tables/:tableId/views/:viewId` | write | `{ name?, state? }` |
| DELETE | `/tables/:tableId/views/:viewId` | write | a table keeps at least one view |
| GET/PUT | `/tables/:tableId/view` | read | the caller's own fallback view state `{ sorts, hiddenFields }` |
| GET | `/tables/:tableId/access` | manage | roles and whether each may see the table |
| PUT | `/tables/:tableId/access` | manage | `{ roleIds: ["CEO", ...] }` (role names); `[]` lifts the limit; you must keep one of your own roles |
| GET | `/tables/:tableId/export?format=csv\|xlsx&fields=a,b` | read | every row; CSV is UTF-8 with BOM, formula-looking text prefixed with `'` |
| GET | `/tables/:tableId/events` | read | Server-Sent Events: `ready`, `change` `{ kind: "records"\|"table", by, mine, records: [{ id, op, version }], more }`, `reload`; ids only, re-read rows with your own rights |
| GET | `/people` | read | people the block has seen in this workspace (for User fields) |
| GET | `/erp/:kind?q=` | read | the host's records of that kind (by default `product`: SKU and name only) for the ERP field picker; `[]` when the host has no lookup |
| POST | `/erp/sync` | manage | 0.2.0: make or refresh the ERP base (named by the `erp.baseName` setting) from the host's lists (`BlockHost.datasets`, the kinds in the `erp.kinds` setting, by default `stock`, `price_list`, `suppliers`; the host decides what each list carries, and should never share cost) → `{ base, created, tables: [{ kind, name, tableId, rows, added, updated, removed }] }`; rows matched on each list's key, columns people added kept; 422 when the host shares none of those lists |
| POST | `/import` | manage | a parsed base `{ source, name, tables: [{ sourceId, name, columns, rows }] }` → `{ base, tableIds }` |
| POST | `/import/google` | manage | `{ url }` of a link-shared Google Sheet → parsed data (preview; nothing saved) |
| POST | `/import/airtable` | manage | `{ token }` → bases; `{ token, baseId, dollarCurrency? }` → parsed data (the token is never stored) |

Field types: `text longText email phone barcode number currency percent duration rating date dateTime boolean select
multiSelect links attachment user recordLink lookup rollup count formula createdTime lastModifiedTime createdBy
lastModifiedBy autonumber button erpRecord`. Stored shapes are in `src/contracts/sheet-fields.ts`; money is integer
micros `{ amountMicros, currencyCode }` (VND 615.000 ₫ is `615000000000`); `erpRecord` stores SKUs `["SP-001"]` and reads
back `[{ id, label, found }]` with the name fresh from the host.

Example (an agent adding a supplier row and linking it to a product):

```bash
curl -b "<host session cookie>" -H 'content-type: application/json' -H "Idempotency-Key: $(uuidgen)" \
  -d '{"values":{"field1":"A-SO-01","productSku":["SP-001"]}}' https://<host>/api/b/sheets/tables/<tableId>/records
```

### Excel formulas (0.3.0)

Existing values and routes retain their shapes. A writable `text`, `longText`,
`number`, `currency`, or `percent` cell additionally accepts an explicit object
`{ "formula": "=SUM(B1:B10)" }`. Literal strings starting `=` remain literal over
this API. The grid converts newly typed `=` expressions to the explicit object.
Read responses return evaluated values at the same field keys, with optional
`_formulas: { "fieldKey": "=SUM(B1:B10)" }` carrying raw source for editors. Never
send `_formulas` back as a field value. Writes still require the original version,
capability, scope and idempotency rules; undo restores raw formulas and literals.

A formula column accepts an Excel expression starting `=` in `config.expression`;
without `=` it retains the existing Airtable language. An Excel column expression
is a row-1 template (relative references fill down), with optional `{Field label}`
or `{fieldKey}` references for the current row. Optional formula config:
`numberFormat: "number" | "vnd" | "percent"`, `decimals: 0..8`.

A1 row 1 is the first saved record; columns follow saved field order. Calculation
uses complete rows, irrespective of a view or page. Cross-sheet references use
the table's `labelPlural`, e.g. `'Nhà cung cấp'!A1:B20`, within the same base and
only among tables the caller can see. Inaccessible names produce `#NAME?`.
Calculation errors remain cell values (`#DIV/0!`, `#N/A`, `#CYCLE!`, etc.). Currency
formula results retain integer micros; values outside safe integer micros give
`#NUM!`. Exports retain their safe evaluated-values contract.

`GET /tables/:tableId/events?workbook=1` includes `reload {}` notices for visible
sibling tables, over the same single connection. The default stream is unchanged.
Every result reload checks the caller's rights again. Structural edits do not
rewrite stored A1 references; other bounds are listed in README.md.
