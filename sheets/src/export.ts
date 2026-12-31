// Export a table as CSV or XLSX: every row, the table's fields in order (or the ones asked for), values as a read
// shows them. CSV is UTF-8 with a BOM so Excel opens Vietnamese text right; a text cell that starts like a formula
// (= + - @, tab, CR) is prefixed with ' so a spreadsheet never runs it (CSV injection).
import * as XLSX from "xlsx";
import type { SheetColumn, SheetRecord, SheetTable } from "./contracts/sheets.ts";
import { sheetValueText } from "./contracts/sheet-fields.ts";

type Cell = string | number | boolean | null;
const NUMERIC = new Set(["number", "percent", "rating", "duration", "count", "autonumber"]);

/** One cell as a spreadsheet should hold it: numbers stay numbers, money is its amount, the rest is text. */
export function exportCell(column: SheetColumn, value: unknown): Cell {
  if (value === null || value === undefined) return null;
  if (NUMERIC.has(column.type) && typeof value === "number") return value;
  if (column.type === "currency" && typeof value === "object" && value && Number.isSafeInteger((value as { amountMicros?: unknown }).amountMicros)) {
    return ((value as { amountMicros: number }).amountMicros) / 1_000_000;
  }
  if (column.type === "boolean") return value === true;
  if (column.type === "erpRecord" && Array.isArray(value)) return value.map((entry) => String((entry as { id?: unknown }).id ?? entry)).join(", ");
  if ((column.type === "formula" || column.type === "rollup") && (typeof value === "number" || typeof value === "boolean")) return value;
  if (Array.isArray(value) && (column.type === "lookup" || column.type === "formula" || column.type === "rollup")) return value.map(String).join(", ");
  return sheetValueText(column, value);
}

export function exportColumns(table: SheetTable, fields?: string[]): SheetColumn[] {
  if (!fields?.length) return table.columns;
  const wanted = new Set(fields);
  return table.columns.filter((column) => wanted.has(column.key) || column.isLabel);
}

const csvText = (cell: Cell): string => {
  if (cell === null) return "";
  if (typeof cell === "number") return String(cell);
  if (typeof cell === "boolean") return cell ? "TRUE" : "FALSE";
  const safe = /^[=+\-@\t\r]/.test(cell) ? "'" + cell : cell;
  return /[",\n\r]/.test(safe) ? '"' + safe.replace(/"/g, '""') + '"' : safe;
};

export async function exportCsv(pages: AsyncIterable<{ table: SheetTable; records: SheetRecord[] }>, fields?: string[]): Promise<{ name: string; body: Uint8Array }> {
  const lines: string[] = [];
  let name = "sheet";
  let columns: SheetColumn[] | null = null;
  for await (const page of pages) {
    if (!columns) {
      columns = exportColumns(page.table, fields);
      name = page.table.labelPlural;
      lines.push(columns.map((column) => csvText(column.label)).join(","));
    }
    for (const record of page.records) lines.push(columns.map((column) => csvText(exportCell(column, record[column.key]))).join(","));
  }
  return { name, body: new TextEncoder().encode("﻿" + lines.join("\r\n") + "\r\n") };
}

export async function exportXlsx(pages: AsyncIterable<{ table: SheetTable; records: SheetRecord[] }>, fields?: string[]): Promise<{ name: string; body: Uint8Array }> {
  const rows: Cell[][] = [];
  let name = "sheet";
  let columns: SheetColumn[] | null = null;
  for await (const page of pages) {
    if (!columns) {
      columns = exportColumns(page.table, fields);
      name = page.table.labelPlural;
      rows.push(columns.map((column) => column.label));
    }
    for (const record of page.records) {
      // XLSX cells are typed, so a text cell is never read as a formula; no ' prefix needed.
      rows.push(columns.map((column) => exportCell(column, record[column.key])));
    }
  }
  const sheet = XLSX.utils.aoa_to_sheet(rows);
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, name.replace(/[\\/?*[\]:]/g, " ").slice(0, 31) || "Sheet1");
  const body = XLSX.write(book, { type: "buffer", bookType: "xlsx", compression: true }) as Uint8Array;
  return { name, body };
}

/** A file name a browser keeps: the table's name, diacritics kept, path and quote characters dropped. */
export function exportFileName(name: string, ext: "csv" | "xlsx"): string {
  const clean = name.replace(/[\\/:*?"<>|\r\n]+/g, " ").trim().slice(0, 100) || "sheet";
  return clean + "." + ext;
}
