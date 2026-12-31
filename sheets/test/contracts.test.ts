// The contracts: field values, imports, base actions and record versions. Attachments are links, so any non-http path
// is refused; VND amounts, string person ids and the erpRecord field are covered. Where it came from: PROVENANCE.md.
import assert from "node:assert/strict";
import { test } from "vitest";
import * as XLSX from "xlsx";
import { buttonHref, convertSheetValue, formatDuration, optionsFromValues, parseDuration, sheetValueProblem, sheetValueText } from "../src/contracts/sheet-fields.ts";
import { sheetAttachmentSchema, sheetBaseDuplicateSchema, sheetBaseSchema, sheetBaseUpdateSchema, sheetDeleteResultSchema, sheetRecordSchema, sheetRecordVersionSchema, type SheetColumn } from "../src/contracts/sheets.ts";
import { evaluateFormula, FormulaError, formulaFieldNames, parseFormula } from "../src/contracts/sheet-formula.ts";
import { detectImportType, matrixImportTable, sheetImportDataSchema } from "../src/contracts/sheet-import.ts";
import { parseSheetImportFile } from "../src/contracts/sheet-import-file.ts";


const col = (type: SheetColumn["type"], options: SheetColumn["options"] = [], config: SheetColumn["config"] = {}) => ({ type, options, config });
const run = (expression: string, fields: Record<string, unknown> = {}) =>
  evaluateFormula(parseFormula(expression), { field: (name) => (name in fields ? fields[name] as never : undefined), now: () => new Date("2026-10-07T12:00:00Z") });

test("formulas evaluate arithmetic, text, IF and functions without eval", () => {
  assert.equal(run("{Price} * {Qty}", { Price: 2.5, Qty: 4 }), 10);
  assert.equal(run('{First} & " " & {Last}', { First: "Ana", Last: "Lee" }), "Ana Lee");
  assert.equal(run('IF({Status} = "Won", "yes", "no")', { Status: "Won" }), "yes");
  assert.equal(run("ROUND(10 / 3, 2)"), 3.33);
  assert.equal(run("1 / 0"), null);
  assert.equal(run("IF(0, 1 / 0, 7)"), 7);
  assert.equal(run('DATETIME_DIFF(NOW(), "2026-10-01T12:00:00Z", "days")'), 6);
  assert.equal(run("SUM({List})", { List: [1, 2, 3] }), 6);
  assert.deepEqual(formulaFieldNames("{A} + {B} * {A}"), ["A", "B"]);
});

test("a bad formula says what is wrong instead of running anything", () => {
  for (const bad of ["", "{A", "1 +", "alert(1)", "constructor.constructor('x')()", "(1", "FOO(1)", "1 ; 2"]) {
    assert.throws(() => parseFormula(bad), FormulaError, bad);
  }
  assert.throws(() => run("{Missing} + 1"), /not a field/);
  assert.throws(() => run("ROUND()"), /takes 1 to 2 arguments/);
});

test("type changes keep what converts and report what is lost", () => {
  assert.deepEqual(convertSheetValue(col("text"), { type: "number", options: [] }, "1,200.5"), { ok: true, value: 1200.5 });
  assert.deepEqual(convertSheetValue(col("text"), { type: "number", options: [] }, "lots"), { ok: false });
  assert.deepEqual(convertSheetValue(col("number"), { type: "text", options: [] }, 42), { ok: true, value: "42" });
  const options = optionsFromValues(col("text"), ["Won", "Lost", "won"]);
  assert.deepEqual(options.map((option) => option.label), ["Won", "Lost"]);
  assert.deepEqual(convertSheetValue(col("text"), { type: "select", options }, "won"), { ok: true, value: options[0]!.value });
  assert.deepEqual(convertSheetValue(col("select", options), { type: "multiSelect", options }, options[1]!.value), { ok: true, value: [options[1]!.value] });
  assert.deepEqual(convertSheetValue(col("text"), { type: "boolean", options: [] }, "yes"), { ok: true, value: true });
  assert.deepEqual(convertSheetValue(col("text"), { type: "currency", options: [], config: { currencyCode: "GBP" } }, "$12.34"), { ok: true, value: { amountMicros: 12_340_000, currencyCode: "GBP" } });
  assert.deepEqual(convertSheetValue(col("text"), { type: "date", options: [] }, "2026-10-07"), { ok: true, value: "2026-10-07" });
  assert.deepEqual(convertSheetValue(col("text"), { type: "email", options: [] }, "not an email"), { ok: false });
  assert.deepEqual(convertSheetValue(col("text"), { type: "formula", options: [] }, "anything"), { ok: true, value: null });
});

test("stored values are checked per type; money stays integer micros", () => {
  assert.equal(sheetValueProblem(col("currency"), { amountMicros: 1.5, currencyCode: "USD" }), "does not take that value");
  assert.equal(sheetValueProblem(col("rating", [], { max: 5 }), 6), "needs 0 to 5 stars");
  assert.equal(sheetValueProblem(col("attachment"), [{ url: "javascript:alert(1)", name: "x" }]) !== null, true);
  assert.equal(sheetValueProblem(col("formula"), "typed"), "is worked out by the sheet and cannot be typed in");
  assert.equal(sheetValueProblem(col("select", [{ value: "A", label: "A" }]), "B"), "is not one of its options");
  assert.equal(parseDuration("1:30"), 5400);
  assert.equal(parseDuration("90"), 5400);
  assert.equal(formatDuration(5415, "h:mm:ss"), "1:30:15");
});

test("an attachment cell takes http(s) links only: no path, no other scheme", () => {
  assert.equal(sheetValueProblem(col("attachment"), [{ url: "https://drive.google.com/x", name: "x" }]), null);
  assert.notEqual(sheetValueProblem(col("attachment"), [{ url: "/api/v1/uploads/workspaces/x/uploads/sheet_attachment/y/content", name: "x" }]), null, "the block stores no uploads");
  assert.notEqual(sheetValueProblem(col("attachment"), [{ url: "/api/b/sheets/tables", name: "x" }]), null);
  assert.notEqual(sheetValueProblem(col("attachment"), [{ url: "//evil.example/x", name: "x" }]), null);
  assert.equal(sheetAttachmentSchema.safeParse({ url: "https://example.com/brief.pdf", name: "brief.pdf" }).success, true);
  assert.equal(sheetAttachmentSchema.safeParse({ url: "ftp://x/y", name: "y" }).success, false);
});

test("a button opens an http(s) address, a same-site path, or an address typed without https://", () => {
  assert.equal(buttonHref("https://instagram.com/cam"), "https://instagram.com/cam");
  assert.equal(buttonHref("instagram.com/cam"), "https://instagram.com/cam");
  assert.equal(buttonHref("www.example.com"), "https://www.example.com");
  assert.equal(buttonHref("/sheets?base=1"), "/sheets?base=1");
  assert.equal(buttonHref("nig"), null, "a word is not an address");
  assert.equal(buttonHref("javascript:alert(1)"), null);
  assert.equal(buttonHref("//evil.example"), null);
  assert.equal(buttonHref(""), null);
});


test("detection preserves identifiers and ambiguous dates while detecting supported types", () => {
  assert.equal(detectImportType(["0012", "0013"]), "text");
  assert.equal(detectImportType(["1", "-2.5", null]), "number");
  assert.equal(detectImportType(["true", false, "FALSE"]), "boolean");
  assert.equal(detectImportType(["2026-10-08", new Date("2026-10-09")]), "date");
  assert.equal(detectImportType(["2026-02-30"]), "text");
  assert.equal(detectImportType(["10/08/2026"]), "text");
  assert.equal(detectImportType(["a@example.invalid"]), "email");
  assert.equal(detectImportType(["https://example.invalid"]), "links");
  assert.equal(detectImportType([1, "abc"]), "text");
});
test("CSV uses first-row headers, quoted cells, blank headers and stable duplicate field labels", () => {
  const data = parseSheetImportFile(new TextEncoder().encode('Name,Name,,Active,Email,Website,Date\n"Morgan, Alex",0012,12.5,true,a@example.invalid,https://example.invalid,2026-10-08\n'), "Roster.csv", "csv");
  assert.equal(data.tables.length, 1);
  const t = data.tables[0]!;
  assert.deepEqual(t.columns.map(c => c.type), ["text", "text", "number", "boolean", "email", "links", "date"]);
  assert.equal(t.columns[2]!.label, "Column 3");
  assert.equal(t.rows[0]!.cells[0], "Morgan, Alex");
  assert.equal(t.rows[0]!.cells[1], "0012");
  assert.deepEqual(t.rows[0]!.cells[5], { primaryLinkUrl: "https://example.invalid", primaryLinkLabel: "", secondaryLinks: [] });
});
for (const bookType of ["xlsx", "xls"] as const) test(`${bookType} retains every worksheet including empty tables and proper dates`, () => {
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([["Name", "Date"], ["Alex", new Date("2026-10-08")]], { cellDates: true }), "People");
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([]), "Empty");
  const result = parseSheetImportFile(XLSX.write(book, { type: "array", bookType }), `Example.${bookType}`, "excel");
  assert.deepEqual(result.tables.map(t => t.name), ["People", "Empty"]);
  assert.equal(result.tables[0]!.columns[1]!.type, "date");
  assert.equal(result.tables[1]!.rows.length, 0);
});
test("limits reject oversized bytes, fields, aggregate rows and dangling relationships", () => {
  assert.throws(() => parseSheetImportFile(new Uint8Array(20 * 1024 * 1024 + 1), "large.xlsx", "excel"), /20 MB/);
  assert.throws(() => matrixImportTable("Wide", [Array(201).fill("Header")], "wide"), /200 columns/);
  const table = matrixImportTable("People", [["Name"], ["Alex"]], "one");
  const many = Array.from({ length: 25_001 }, (_, i) => ({ sourceId: String(i), cells: ["Alex"] }));
  assert.throws(() => sheetImportDataSchema.parse({ source: "csv", name: "Too big", tables: [{ ...table, rows: many }, { ...table, sourceId: "two", rows: many }] }), /50,000/);
  assert.throws(() => sheetImportDataSchema.parse({ source: "airtable", name: "Broken link", tables: [{ ...table, columns: [{ label: "Link", type: "recordLink", linkedTable: "one" }], rows: [{ sourceId: "a", cells: [["missing"]] }] }] }), /missing record/);
  assert.throws(() => sheetImportDataSchema.parse({ source: "csv", name: "secret", tables: [table], token: "synthetic-secret" }), /Unrecognized/);
});

test("normalized payload and advertised XLSX row ranges refuse over-limit imports without truncation", () => {
  const table = matrixImportTable("Rows", [["Name"], ["Alex"]], "one");
  const rows = Array.from({ length: 2200 }, (_, i) => ({ sourceId: String(i), cells: ["x".repeat(9999)] }));
  assert.throws(() => sheetImportDataSchema.parse({ source: "csv", name: "Oversized", tables: [{ ...table, rows }] }), /20 MB/);
  const book = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet([["Name"], ["Alex"]]); sheet['!ref'] = 'A1:A50002';
  XLSX.utils.book_append_sheet(book, sheet, "Too many rows");
  assert.throws(() => parseSheetImportFile(XLSX.write(book, { type: "array", bookType: "xlsx" }), "large.xlsx", "excel"), /50,000/);
});

test("compressed workbook expansion is bounded before decompression", () => {
  const bytes = new Uint8Array(48); bytes[0] = 0x50; bytes[1] = 0x4b;
  const view = new DataView(bytes.buffer); view.setUint32(2, 0x02014b50, true); view.setUint32(26, 81 * 1024 * 1024, true);
  assert.throws(() => parseSheetImportFile(bytes, "bomb.xlsx", "excel"), /expands/);
});

test("base appearance is bounded and old API responses default to automatic initials", () => {
  assert.deepEqual(sheetBaseUpdateSchema.parse({ color: "blush", initials: " CP " }), { color: "blush", initials: "CP" });
  for (const input of [{ initials: "FOUR" }, { color: "neon" }, {}, { workspaceId: "other" }]) assert.equal(sheetBaseUpdateSchema.safeParse(input).success, false);
  const base = sheetBaseSchema.parse({ id: "22222222-2222-4222-8222-222222222222", name: "Content", color: "pink", tableCount: 0, starred: false, lastOpenedAt: null, createdAt: "2026-10-08" });
  assert.equal(base.initials, "");
  assert.equal(sheetBaseDuplicateSchema.safeParse({ workspaceId: "other" }).success, false);
});


test("a sheet row version is a positive Postgres integer, the same for an edit and a delete", () => {
  for (const version of [1, 2, 2_147_483_647]) assert.equal(sheetRecordVersionSchema.parse(version), version);
  for (const version of [0, -1, 1.5, 2_147_483_648, Number.NaN, "2", null]) {
    assert.equal(sheetRecordVersionSchema.safeParse(version).success, false, String(version));
  }
});

test("a record still carries its version, and a delete still answers only { deleted: true }", () => {
  assert.equal(sheetRecordSchema.parse({ id: "row-1", version: 3, name: "A" }).version, 3);
  assert.equal(sheetRecordSchema.safeParse({ id: "row-1", version: 0 }).success, false);
  assert.deepEqual(sheetDeleteResultSchema.parse({ deleted: true }), { deleted: true });
  assert.equal(sheetDeleteResultSchema.safeParse({ deleted: true, version: 3 }).success, false);
});


test("block additions: VND amounts, string person ids, ERP record codes", () => {
  assert.deepEqual(convertSheetValue(col("text"), { type: "currency", options: [], config: { currencyCode: "VND" } }, "1.250.000 ₫"), { ok: true, value: { amountMicros: 1_250_000_000_000, currencyCode: "VND" } });
  assert.deepEqual(convertSheetValue(col("text"), { type: "currency", options: [], config: { currencyCode: "VND" } }, "615000đ"), { ok: true, value: { amountMicros: 615_000_000_000, currencyCode: "VND" } });
  assert.deepEqual(convertSheetValue(col("text"), { type: "currency", options: [], config: { currencyCode: "VND" } }, "12.5"), { ok: true, value: { amountMicros: 12_500_000, currencyCode: "VND" } }, "one dot group is a decimal, not thousands");
  assert.equal(sheetValueProblem(col("user"), ["12", "u:7"]), null, "a host's ids are strings, not only uuids");
  assert.notEqual(sheetValueProblem(col("user"), ["has space"]), null);
  assert.equal(sheetValueProblem(col("erpRecord"), ["SP-001", "NC/24"]), null);
  assert.notEqual(sheetValueProblem(col("erpRecord"), ["two words"]), null);
  assert.notEqual(sheetValueProblem(col("erpRecord"), "SP-001"), null, "a list of codes, not one string");
  assert.notEqual(sheetValueProblem(col("erpRecord"), Array.from({ length: 51 }, (_, i) => "SP-" + i)), null);
  assert.deepEqual(convertSheetValue(col("text"), { type: "erpRecord", options: [] }, "SP-001, SP-002"), { ok: true, value: ["SP-001", "SP-002"] });
  assert.equal(sheetValueText(col("erpRecord"), [{ id: "SP-001", label: "Nồi cơm điện" }]), "Nồi cơm điện");
  assert.equal(sheetValueText(col("text"), "Bếp điện từ đôi — ưu đãi"), "Bếp điện từ đôi — ưu đãi");
  assert.equal(run('{Tên} & " " & UPPER({Họ})', { "Tên": "Tuấn", "Họ": "nguyễn" }), "Tuấn NGUYỄN", "Vietnamese field names and text");
});
