import { calendarDay } from "./vat-vn.ts";
import { binOfGateway } from "./vn-banks.ts";

export const bankLayouts = {
  VCB: ["Ngày giao dịch", "Số tham chiếu", "Nội dung", "Ghi nợ", "Ghi có"],
  TCB: ["Ngày hạch toán", "Mã giao dịch", "Diễn giải", "Phát sinh nợ", "Phát sinh có"],
  MB: ["Transaction Date", "Transaction ID", "Description", "Debit", "Credit"],
  ACB: ["Ngày", "Số GD", "Nội dung giao dịch", "Tiền ra", "Tiền vào"],
} as const;
export const maxStatementBytes = 700_000;
const maxRows = 2000;
type Problem = "file" | "size" | "header" | "rows" | "reference" | "date" | "amount" | "duplicate";
export interface StatementPreview {
  lines: { row: number; externalId: string; day: string; amount: bigint; note: string; raw: string[] }[];
  errors: { row: number; reason: Problem }[];
}
const error = (reason: Problem, row = 0): StatementPreview => ({ lines: [], errors: [{ row, reason }] });
const label = (cell: string) => cell.normalize("NFC").trim().toLowerCase().replace(/\s+/g, " ");

function whole(cell: string) {
  if (!cell) return 0n;
  if (cell.length > 32 || !/^(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,3}(?:\.\d{3})+)(?:\.00)?$/.test(cell)) return;
  const value = BigInt(cell.replace(/\.00$/, "").replace(/[.,]/g, ""));
  if (value < 2n ** 63n) return value;
}

export function previewStatementVn(layout: string, rows: readonly string[][]): StatementPreview {
  if (!Object.hasOwn(bankLayouts, layout)) return error("header");
  const names = bankLayouts[layout as keyof typeof bankLayouts].map(label);
  const head = rows.findIndex(row => {
    const labels = row.map(label);
    return names.every(name => labels.includes(name));
  });
  if (head < 0) return error("header");
  const headers = rows[head]!.map(label);
  if (names.some(name => headers.indexOf(name) !== headers.lastIndexOf(name))) return error("header", head + 1);
  const indices = names.map(name => headers.indexOf(name));
  const result: StatementPreview = { lines: [], errors: [] }, seen = new Set<string>();
  let count = 0;
  for (let i = head + 1; i < rows.length; i++) {
    const raw = rows[i]!, row = i + 1;
    if (!raw.some(cell => cell.trim())) continue;
    if (++count > maxRows) return error("rows", row);
    const [date, externalId, note, debit, credit] = indices.map(index => raw[index]?.trim() ?? "") as [string, string, string, string, string];
    const out = whole(debit), incoming = whole(credit);
    if (!externalId || externalId.length > 120 || /[\p{Cc}\p{Cf}]/u.test(externalId)) result.errors.push({ row, reason: "reference" });
    else if (seen.has(externalId)) result.errors.push({ row, reason: "duplicate" });
    else if (out === undefined || incoming === undefined || Boolean(out) === Boolean(incoming) || raw.slice(headers.length).some(Boolean))
      result.errors.push({ row, reason: "amount" });
    else {
      try {
        const day = calendarDay(date.replace(/^(\d\d)\/(\d\d)\/(\d{4})$/, "$3-$2-$1"));
        result.lines.push({ row, externalId, day, amount: incoming - out, note, raw });
      } catch { result.errors.push({ row, reason: "date" }); }
    }
    seen.add(externalId);
  }
  return count ? result : error("rows");
}

// Inject the host's SheetJS reader. This keeps workbook code out of the webhook and the offline pack dependency-free.
type Cell = { v?: unknown; w?: string; t?: string };
type Workbook = { SheetNames: string[]; Sheets: Record<string, Record<string, unknown>> };
type Reader = (bytes: Uint8Array, options: { type: "array"; raw: true; codepage: number; dateNF: string; cellDates: true; sheetRows: number; sheets: number }) => Workbook;

export function vietnamStatements(read: Reader) {
  return {
    currency: "VND", layouts: Object.keys(bankLayouts), maxBytes: maxStatementBytes, binOfGateway,
    preview(layout: string, bytes: Uint8Array): StatementPreview {
      if (bytes.byteLength > maxStatementBytes) return error("size");
      try {
        const book = read(bytes, { type: "array", raw: true, codepage: 65001, dateNF: "yyyy-mm-dd", cellDates: true, sheetRows: maxRows + 2, sheets: 0 });
        const sheet = book.Sheets[book.SheetNames[0] ?? ""];
        if (!sheet) return error("file");
        if (sheet["!fullref"] && sheet["!fullref"] !== sheet["!ref"]) return error("rows");
        const rows: string[][] = [];
        for (const [address, value] of Object.entries(sheet)) {
          const pos = /^([A-Z]+)(\d+)$/.exec(address);
          if (!pos) continue;
          const r = Number(pos[2]) - 1;
          if (r < 0 || r > maxRows + 1) return error("rows");
          const c = [...pos[1]!].reduce((n, char) => n * 26 + char.charCodeAt(0) - 64, 0) - 1;
          if (c > 255) return error("file");
          const cell = value as Cell;
          const text = cell.v instanceof Date ? [cell.v.getFullYear(), String(cell.v.getMonth()+1).padStart(2,"0"), String(cell.v.getDate()).padStart(2,"0")].join("-")
            : cell.t === "n" && typeof cell.v === "number" && Number.isSafeInteger(cell.v) && /^0\d+$/.test(cell.w ?? "") ? cell.w!
            : String(cell.v ?? "");
          (rows[r] ??= [])[c] = text;
        }
        return previewStatementVn(layout, Array.from(rows, row => row ?? []));
      } catch { return error("file"); }
    },
  };
}
export { binOfGateway, vietnamBanks } from "./vn-banks.ts";
