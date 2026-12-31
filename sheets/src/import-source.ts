// Fetching an import from Google Sheets or Airtable (a VND currency symbol maps to VND). Where it came from:
// PROVENANCE.md.
import { z } from "zod";
import { sheetImportBasesSchema, sheetImportDataSchema, SHEET_IMPORT_MAX_BYTES, SHEET_IMPORT_MAX_ROWS, type SheetImportColumn, type SheetImportData } from "./contracts/sheet-import.ts";
import { parseSheetImportFile } from "./contracts/sheet-import-file.ts";

export class SheetsImportError extends Error {}
const GOOGLE_HELP = "Share it as Anyone with the link, or download it as .xlsx and use Excel.";
const fieldSchema = z.object({ id: z.string(), name: z.string(), type: z.string(), options: z.object({ choices: z.array(z.object({ id: z.string(), name: z.string(), color: z.string().optional() })).optional(), linkedTableId: z.string().optional(), precision: z.number().optional(), symbol: z.string().optional() }).passthrough().optional() }).passthrough();
type AirtableField = z.infer<typeof fieldSchema>;
const basePageSchema = z.object({ bases: sheetImportBasesSchema, offset: z.string().optional() });
const tablesSchema = z.object({ tables: z.array(z.object({ id: z.string(), name: z.string(), primaryFieldId: z.string(), fields: z.array(fieldSchema).max(200) })).min(1).max(100) });
const recordsSchema = z.object({ records: z.array(z.object({ id: z.string(), fields: z.record(z.string(), z.unknown()) })).max(100), offset: z.string().optional() });

/** A process-wide queue: parallel callers still stay below Airtable's five requests/second. */
let airtableQueue = Promise.resolve();
let nextAirtableAt = 0;
async function paceAirtable(signal: AbortSignal) {
  const prior = airtableQueue;
  let release = () => {};
  airtableQueue = new Promise<void>(resolve => { release = resolve; });
  await prior;
  try {
    signal.throwIfAborted();
    const delay = Math.max(0, nextAirtableAt - Date.now());
    if (delay) await new Promise(resolve => setTimeout(resolve, delay));
    signal.throwIfAborted();
    nextAirtableAt = Date.now() + 220;
  } finally { release(); }
}

export function createSheetsImportSource(fetcher: typeof fetch = fetch) {
  const read = async (url: URL, signal: AbortSignal, token?: string): Promise<Uint8Array> => {
    if (url.protocol !== "https:" || url.port || url.username || url.password || !["docs.google.com", "api.airtable.com"].includes(url.hostname)) throw new SheetsImportError("That import host is not allowed.");
    if (url.hostname === "api.airtable.com") await paceAirtable(signal);
    const response = await fetcher(url, { headers: token ? { Authorization: `Bearer ${token}` } : {}, redirect: "error", signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]) });
    if (!response.ok) { await response.body?.cancel(); throw new SheetsImportError(url.hostname === "docs.google.com" ? GOOGLE_HELP : "Airtable could not be read. Check the token, its scopes and base access, or try again later."); }
    if (Number(response.headers.get("content-length") ?? 0) > SHEET_IMPORT_MAX_BYTES) { await response.body?.cancel(); throw new SheetsImportError("Import exceeds 20 MB."); }
    const reader = response.body?.getReader();
    if (!reader) throw new SheetsImportError("The import source returned no data.");
    const chunks: Uint8Array[] = []; let size = 0;
    try {
      while (true) {
        const result = await reader.read(); if (result.done) break;
        size += result.value.byteLength;
        if (size > SHEET_IMPORT_MAX_BYTES) throw new SheetsImportError("Import exceeds 20 MB.");
        chunks.push(result.value);
      }
    } finally { await reader.cancel().catch(() => undefined); }
    const bytes = new Uint8Array(size); let at = 0;
    for (const chunk of chunks) { bytes.set(chunk, at); at += chunk.length; }
    return bytes;
  };
  const json = async (path: string, token: string, signal: AbortSignal): Promise<unknown> => JSON.parse(new TextDecoder().decode(await read(new URL(path, "https://api.airtable.com"), signal, token)));
  return {
    async google(link: string): Promise<SheetImportData> {
      try {
        const url = new URL(link);
        const id = url.pathname.match(/^\/spreadsheets\/d\/([A-Za-z0-9_-]+)(?:\/|$)/)?.[1];
        if (url.protocol !== "https:" || url.hostname !== "docs.google.com" || url.port || url.username || url.password || !id) throw new SheetsImportError("Paste a Google Sheets link starting https://docs.google.com/spreadsheets/d/.");
        const bytes = await read(new URL(`https://docs.google.com/spreadsheets/d/${id}/export?format=xlsx`), AbortSignal.timeout(30_000));
        return parseSheetImportFile(bytes, "Google Sheets import", "google");
      } catch (error) {
        if (error instanceof SheetsImportError) throw error;
        if (error instanceof Error && /^(Import exceeds|Spreadsheet expands)/.test(error.message)) throw new SheetsImportError(error.message);
        throw new SheetsImportError(GOOGLE_HELP);
      }
    },
    async bases(token: string) {
      const signal = AbortSignal.timeout(60_000);
      try {
        const bases: z.infer<typeof sheetImportBasesSchema> = []; let offset: string | undefined;
        const seen = new Set<string>();
        do {
          const page = basePageSchema.parse(await json(`/v0/meta/bases${offset ? `?offset=${encodeURIComponent(offset)}` : ""}`, token, signal));
          bases.push(...page.bases); offset = page.offset;
          if (bases.length > 1000 || offset && seen.has(offset)) throw new SheetsImportError("Too many Airtable bases. Limit this token to the bases you want to import.");
          if (offset) seen.add(offset);
        } while (offset);
        return sheetImportBasesSchema.parse(bases);
      } catch (error) { if (error instanceof SheetsImportError) throw error; throw new SheetsImportError("Airtable could not be read. Check the token, its scopes and base access."); }
    },
    async airtable(token: string, baseId: string, dollarCurrency?: string): Promise<SheetImportData> {
      const signal = AbortSignal.timeout(180_000);
      try {
        if (!/^app[A-Za-z0-9]+$/.test(baseId)) throw new SheetsImportError("Choose an Airtable base.");
        const schema = tablesSchema.parse(await json(`/v0/meta/bases/${baseId}/tables`, token, signal));
        const tables: SheetImportData["tables"] = []; let count = 0; let size = 0;
        for (const table of schema.tables) {
          const fields = [...table.fields].sort((a, b) => Number(b.id === table.primaryFieldId) - Number(a.id === table.primaryFieldId));
          const columns = fields.map(field => mapAirtableField(field, schema.tables.map(t => t.id), dollarCurrency));
          const rows: SheetImportData["tables"][number]["rows"] = []; let offset: string | undefined; const seen = new Set<string>();
          do {
            const page = recordsSchema.parse(await json(`/v0/${baseId}/${encodeURIComponent(table.id)}?pageSize=100&returnFieldsByFieldId=true${offset ? `&offset=${encodeURIComponent(offset)}` : ""}`, token, signal));
            count += page.records.length;
            size += new TextEncoder().encode(JSON.stringify(page)).byteLength;
            if (count > SHEET_IMPORT_MAX_ROWS) throw new SheetsImportError("Import exceeds 50,000 rows. Import a smaller base.");
            if (size > SHEET_IMPORT_MAX_BYTES) throw new SheetsImportError("Import exceeds 20 MB. Import a smaller base.");
            rows.push(...page.records.map(record => ({ sourceId: record.id, cells: fields.map((field, i) => mapAirtableValue(field, columns[i]!, record.fields[field.id])) })));
            offset = page.offset;
            if (offset && seen.has(offset)) throw new SheetsImportError("Airtable returned a repeated page. Try again.");
            if (offset) seen.add(offset);
          } while (offset);
          tables.push({ sourceId: table.id, name: table.name, columns, rows });
        }
        return sheetImportDataSchema.parse({ source: "airtable", name: "Airtable import", tables });
      } catch (error) {
        if (error instanceof SheetsImportError) throw error;
        // Never propagate provider response, parser issues or fetch exception details (may contain credentials).
        throw new SheetsImportError("Airtable could not be imported. Check field values, token scopes and base access, or download CSV instead.");
      }
    },
  };
}
export function mapAirtableField(field: AirtableField, tables: string[], dollarCurrency?: string): SheetImportColumn {
  const types: Record<string, SheetImportColumn["type"]> = { singleLineText: "text", multilineText: "longText", richText: "longText", number: "number", currency: "currency", checkbox: "boolean", date: "date", dateTime: "dateTime", singleSelect: "select", multipleSelects: "multiSelect", url: "links", email: "email", phoneNumber: "phone", multipleAttachments: "longText" };
  const linkedTable = field.options?.linkedTableId;
  const type = field.type === "multipleRecordLinks" && linkedTable && tables.includes(linkedTable) ? "recordLink" : types[field.type] ?? "text";
  const choices = field.options?.choices ?? [];
  if (choices.length > 200) throw new SheetsImportError("A select field exceeds 200 options.");
  const config: SheetImportColumn["config"] = {};
  if (type === "currency") {
    const currencies: Record<string, string> = { "€": "EUR", "£": "GBP", "USD": "USD", "EUR": "EUR", "GBP": "GBP", "₫": "VND", "đ": "VND", "VND": "VND" };
    const code = field.options?.symbol === "$" ? dollarCurrency : currencies[field.options?.symbol ?? ""];
    if (!code) throw new SheetsImportError(`Choose the dollar currency for “${field.name}” before importing, or export it as CSV.`);
    config.currencyCode = code; config.decimals = field.options?.precision ?? 2;
  }
  return { label: field.name, type, options: type === "select" || type === "multiSelect" ? choices.map((choice, i) => ({ value: `OPTION_${i + 1}`, label: choice.name, color: "gray" })) : [], config, ...(type === "recordLink" ? { linkedTable } : {}) };
}
export function mapAirtableValue(field: AirtableField, column: SheetImportColumn, value: unknown): unknown {
  if (value === undefined || value === null) return column.type === "boolean" ? false : null;
  if (column.type === "currency") {
    const match = /^(-?)(\d+)(?:\.(\d{1,6}))?$/.exec(String(value));
    if (!match) throw new SheetsImportError("A currency value cannot be converted exactly.");
    const amount = (BigInt(match[2]!) * 1_000_000n + BigInt((match[3] ?? "").padEnd(6, "0"))) * (match[1] ? -1n : 1n);
    if (amount > BigInt(Number.MAX_SAFE_INTEGER) || amount < BigInt(Number.MIN_SAFE_INTEGER)) throw new SheetsImportError("A currency value exceeds the supported amount.");
    return { amountMicros: Number(amount), currencyCode: column.config.currencyCode };
  }
  if (column.type === "select" || column.type === "multiSelect") {
    const option = (name: unknown) => column.options.find(o => o.label === name)?.value ?? String(name);
    return column.type === "select" ? option(value) : Array.isArray(value) ? value.map(option) : value;
  }
  if (column.type === "links") return { primaryLinkUrl: String(value), primaryLinkLabel: "", secondaryLinks: [] };
  if (field.type === "multipleAttachments") return Array.isArray(value) ? value.map(v => z.object({ url: z.string() }).parse(v).url).join("\n") : "";
  if (["number", "boolean", "date", "dateTime", "email", "phone", "recordLink"].includes(column.type)) return value;
  return typeof value === "object" ? JSON.stringify(value) : String(value);
}
