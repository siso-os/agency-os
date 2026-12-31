// The import contract: a base's tables, columns and rows from CSV, Excel, Google Sheets or Airtable.
// Where it came from: PROVENANCE.md.
import { z } from "zod";
import { sheetBaseSchema, sheetColumnConfigSchema, sheetColumnOptionSchema } from "./sheets.ts";
import { sheetValueProblem } from "./sheet-fields.ts";

export const SHEET_IMPORT_MAX_BYTES = 20 * 1024 * 1024;
export const SHEET_IMPORT_MAX_ROWS = 50_000;
export const SHEET_IMPORT_MAX_CELLS = 1_000_000;
export const sheetImportTypes = ["text", "longText", "number", "currency", "boolean", "date", "dateTime", "select", "multiSelect", "links", "email", "phone", "recordLink"] as const;
export const sheetImportColumnSchema = z.object({
  label: z.string().trim().min(1).max(120), type: z.enum(sheetImportTypes),
  options: z.array(sheetColumnOptionSchema).max(200).default([]),
  config: sheetColumnConfigSchema.default({}),
  linkedTable: z.string().max(100).optional(),
}).strict();
export const sheetImportTableSchema = z.object({
  sourceId: z.string().min(1).max(100), name: z.string().trim().min(1).max(120),
  columns: z.array(sheetImportColumnSchema).min(1).max(200),
  rows: z.array(z.object({ sourceId: z.string().min(1).max(100), cells: z.array(z.unknown()).max(200) }).strict()).max(SHEET_IMPORT_MAX_ROWS),
}).strict();
export const sheetImportDataSchema = z.object({
  source: z.enum(["csv", "excel", "google", "airtable"]), name: z.string().trim().min(1).max(120),
  tables: z.array(sheetImportTableSchema).min(1).max(100),
}).strict().superRefine((data, ctx) => {
  const issue = (message: string) => ctx.addIssue({ code: "custom", message });
  if (new TextEncoder().encode(JSON.stringify(data)).byteLength > SHEET_IMPORT_MAX_BYTES) issue("Import exceeds 20 MB. Split it into smaller files or bases.");
  if (data.tables.reduce((n, t) => n + t.rows.length, 0) > SHEET_IMPORT_MAX_ROWS) issue("Import exceeds 50,000 rows. Split it into smaller files or bases.");
  if (data.tables.reduce((n, t) => n + t.rows.length * t.columns.length, 0) > SHEET_IMPORT_MAX_CELLS) issue("Import exceeds 1,000,000 cells. Split it into smaller files or bases.");
  const tables = new Map(data.tables.map(t => [t.sourceId, t]));
  if (tables.size !== data.tables.length) issue("Table identifiers must be unique.");
  for (const table of data.tables) {
    const ids = new Set(table.rows.map(r => r.sourceId));
    if (ids.size !== table.rows.length) issue("Row identifiers must be unique within a table.");
    for (const [i, column] of table.columns.entries()) {
      if (column.type !== "recordLink" && (column.linkedTable || column.config.linkedTableId)) issue("Only a link field can name a target table.");
      if (column.type === "recordLink" && (!column.linkedTable || !tables.has(column.linkedTable))) issue("A linked table is missing from this import.");
      const linkedIds = new Set(tables.get(column.linkedTable ?? "")?.rows.map(r => r.sourceId));
      for (const row of table.rows) {
        if (row.cells.length !== table.columns.length) { issue("A row does not match its headers."); break; }
        const value = row.cells[i];
        if (column.type === "recordLink") {
          if (value != null && (!Array.isArray(value) || value.length > 200 || value.some(id => typeof id !== "string" || !linkedIds.has(id)))) { issue(`“${column.label}” links to a missing record.`); break; }
        } else {
          const problem = sheetValueProblem(column, value);
          if (problem) { issue(`“${column.label}” ${problem}.`); break; }
        }
      }
    }
  }
});
export type SheetImportData = z.infer<typeof sheetImportDataSchema>;
export type SheetImportColumn = z.infer<typeof sheetImportColumnSchema>;
export type SheetImportTable = z.infer<typeof sheetImportTableSchema>;
export const sheetImportResultSchema = z.object({ base: sheetBaseSchema, tableIds: z.array(z.string().uuid()) }).strict();
export type SheetImportResult = z.infer<typeof sheetImportResultSchema>;
export const sheetImportGoogleSchema = z.object({ url: z.string().max(2000) }).strict();
export const sheetImportAirtableSchema = z.object({ token: z.string().trim().min(1).max(1000), baseId: z.string().regex(/^app[A-Za-z0-9]+$/).optional(), dollarCurrency: z.enum(["USD", "CAD", "AUD", "NZD", "SGD", "HKD"]).optional() }).strict();
export const sheetImportBasesSchema = z.array(z.object({ id: z.string().regex(/^app[A-Za-z0-9]+$/), name: z.string().min(1).max(120) }).strict()).max(1000);

/** Only unambiguous ISO calendar dates are inferred; local date strings stay text. */
export function importDate(value: unknown): string | null {
  if (value instanceof Date) return Number.isFinite(value.getTime()) ? value.toISOString().slice(0, 10) : null;
  const text = String(value).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
  const date = new Date(text);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === text ? text : null;
}
export function detectImportType(values: unknown[]): SheetImportColumn["type"] {
  const present = values.filter(v => v !== null && v !== undefined && v !== "");
  if (!present.length) return "text";
  if (present.every(v => typeof v === "boolean" || /^(true|false)$/i.test(String(v).trim()))) return "boolean";
  if (present.every(v => typeof v === "number" ? Number.isFinite(v) : /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(String(v).trim()) && Number.isFinite(Number(v)))) return "number";
  if (present.every(v => importDate(v))) return "date";
  if (present.every(v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v)) && String(v).length <= 320)) return "email";
  if (present.every(v => /^https?:\/\/\S+$/i.test(String(v)) && String(v).length <= 2000)) return "links";
  return "text";
}
export function matrixImportTable(name: string, matrix: unknown[][], sourceId: string): SheetImportTable {
  const width = Math.max(1, ...matrix.map(row => row.length));
  if (width > 200) throw new Error("Import exceeds 200 columns per table.");
  const body = matrix.slice(1).filter(row => row.some(v => v !== null && v !== undefined && v !== ""));
  const columns = Array.from({ length: width }, (_, i): SheetImportColumn => ({
    label: String(matrix[0]?.[i] ?? "").trim().slice(0, 120) || (width === 1 ? "Name" : `Column ${i + 1}`),
    type: detectImportType(body.map(row => row[i])), options: [], config: {},
  }));
  return { sourceId, name: name.trim().slice(0, 120) || "Table", columns,
    rows: body.map((row, r) => ({ sourceId: String(r), cells: columns.map((column, i) => {
      const v = row[i]; if (v === undefined || v === null || v === "") return null;
      switch (column.type) {
        case "number": return Number(v);
        case "boolean": return typeof v === "boolean" ? v : String(v).trim().toLowerCase() === "true";
        case "date": return importDate(v);
        case "links": return { primaryLinkUrl: String(v), primaryLinkLabel: "", secondaryLinks: [] };
        default: return v instanceof Date ? v.toISOString() : String(v);
      }
    }) })),
  };
}
