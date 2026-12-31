// The sheet table helpers (field-type names in the page's language through words.ts, the erpRecord field, VND as the default currency; the grid is
// Glide Data Grid) plus the block's fetch client: same-origin /api/b/sheets with the host's session cookie, an
// Idempotency-Key on every write, If-Match versions. Where it came from: PROVENANCE.md.
import { getLocale } from "@siso-blocks/ui/i18n";
import { sheetWords, YES_WORDS } from "./words.ts";
import { DEFAULT_CURRENCY } from "../src/names.ts";
import { EXCEL_CELL_TYPES, isFormulaCell } from "../src/contracts/excel.ts";
import { isComputedSheetColumnType, type SheetColumn, type SheetColumnType, type SheetFilter, type SheetRecord, type SheetTable } from "../src/contracts/sheets.ts";
import { formatDuration, parseDuration, sheetValueText } from "../src/contracts/sheet-fields.ts";

export type FieldGroup = "basic" | "choice" | "number" | "date" | "linked" | "computed";
/** A field group's name in the page's language. */
export const fieldGroupName = (g: FieldGroup): string => ({
  basic: sheetWords("Cơ bản"), choice: sheetWords("Lựa chọn"), number: sheetWords("Số"), date: sheetWords("Ngày"),
  linked: sheetWords("Người và liên kết"), computed: sheetWords("Tự tính"),
})[g];
export const FIELD_TYPES: Array<{ type: SheetColumnType; label: string; group: FieldGroup; hint: string }> = [
  { type: "text", label: sheetWords("Văn bản ngắn"), group: "basic", hint: sheetWords("Một dòng chữ") },
  { type: "longText", label: sheetWords("Văn bản dài"), group: "basic", hint: sheetWords("Ghi chú nhiều dòng") },
  { type: "attachment", label: sheetWords("Tệp đính kèm (link)"), group: "basic", hint: sheetWords("Link tới tệp") },
  { type: "barcode", label: sheetWords("Mã vạch"), group: "basic", hint: sheetWords("Một mã, dạng chữ") },
  { type: "boolean", label: sheetWords("Ô đánh dấu"), group: "choice", hint: sheetWords("Có hoặc không") },
  { type: "select", label: sheetWords("Chọn một"), group: "choice", hint: sheetWords("Một lựa chọn trong danh sách") },
  { type: "multiSelect", label: sheetWords("Chọn nhiều"), group: "choice", hint: sheetWords("Nhiều lựa chọn") },
  { type: "rating", label: sheetWords("Đánh giá sao"), group: "choice", hint: sheetWords("Số sao") },
  { type: "erpRecord", label: sheetWords("Sản phẩm ERP (SKU)"), group: "linked", hint: sheetWords("Khớp dòng với một SKU trong ERP") },
  { type: "user", label: sheetWords("Người"), group: "linked", hint: sheetWords("Một người trong nhóm") },
  { type: "recordLink", label: sheetWords("Liên kết bảng khác"), group: "linked", hint: sheetWords("Dòng của bảng khác") },
  { type: "links", label: sheetWords("Đường dẫn (URL)"), group: "linked", hint: sheetWords("Địa chỉ web") },
  { type: "email", label: "Email", group: "linked", hint: sheetWords("Địa chỉ email") },
  { type: "phone", label: sheetWords("Số điện thoại"), group: "linked", hint: sheetWords("Số điện thoại") },
  { type: "number", label: sheetWords("Số"), group: "number", hint: sheetWords("Bất kỳ số nào") },
  { type: "currency", label: sheetWords("Tiền"), group: "number", hint: sheetWords("Tiền, giữ chính xác (đồng)") },
  { type: "percent", label: sheetWords("Phần trăm"), group: "number", hint: sheetWords("25 hiện là 25%") },
  { type: "duration", label: sheetWords("Thời lượng"), group: "number", hint: sheetWords("Giờ và phút") },
  { type: "date", label: sheetWords("Ngày"), group: "date", hint: sheetWords("Một ngày") },
  { type: "dateTime", label: sheetWords("Ngày giờ"), group: "date", hint: sheetWords("Ngày và giờ") },
  { type: "formula", label: sheetWords("Công thức"), group: "computed", hint: sheetWords("Tính từ các trường khác") },
  { type: "lookup", label: sheetWords("Tra cứu"), group: "computed", hint: sheetWords("Một trường của dòng liên kết") },
  { type: "rollup", label: sheetWords("Tổng hợp"), group: "computed", hint: sheetWords("Tổng, trung bình… của dòng liên kết") },
  { type: "count", label: sheetWords("Đếm liên kết"), group: "computed", hint: sheetWords("Bao nhiêu dòng được liên kết") },
  { type: "button", label: sheetWords("Nút"), group: "computed", hint: sheetWords("Mở link tạo từ dòng") },
  { type: "autonumber", label: sheetWords("Số tự tăng"), group: "computed", hint: sheetWords("1, 2, 3… khi thêm dòng") },
  { type: "createdTime", label: sheetWords("Thời điểm tạo"), group: "computed", hint: sheetWords("Khi dòng được thêm") },
  { type: "lastModifiedTime", label: sheetWords("Sửa lần cuối"), group: "computed", hint: sheetWords("Khi dòng đổi lần cuối") },
  { type: "createdBy", label: sheetWords("Người tạo"), group: "computed", hint: sheetWords("Ai thêm dòng") },
  { type: "lastModifiedBy", label: sheetWords("Người sửa cuối"), group: "computed", hint: sheetWords("Ai sửa lần cuối") },
];
export const fieldType = (type: SheetColumnType) => FIELD_TYPES.find((entry) => entry.type === type) ?? FIELD_TYPES[0]!;

export const FILTER_OPERATORS: Array<{ value: SheetFilter["operator"]; label: string; needsValue: boolean }> = [
  { value: "contains", label: sheetWords("có chứa"), needsValue: true },
  { value: "notContains", label: sheetWords("không chứa"), needsValue: true },
  { value: "is", label: sheetWords("là"), needsValue: true },
  { value: "isNot", label: sheetWords("không là"), needsValue: true },
  { value: "isEmpty", label: sheetWords("trống"), needsValue: false },
  { value: "isNotEmpty", label: sheetWords("không trống"), needsValue: false },
  { value: "gt", label: sheetWords("lớn hơn"), needsValue: true },
  { value: "lt", label: sheetWords("nhỏ hơn"), needsValue: true },
];

export type People = Map<string, string>;
const MONEY = new Intl.NumberFormat("vi-VN");

/** A cell's value as text: what the grid shows, what search and filters match, and what a group is named by. */
export function cellText(column: SheetColumn, value: unknown, people?: People): string {
  if (value === null || value === undefined) return "";
  if (isFormulaCell(value)) return value.formula;
  if (typeof value === "string" && /^#(?:REF!|NAME\?|DIV\/0!|N\/A|VALUE!|NUM!|CYCLE!|ERROR)/.test(value)) return value;
  if (column.type === "user" && Array.isArray(value)) return value.map((id) => people?.get(String(id)) ?? sheetWords("Người không rõ")).join(", ");
  if ((column.type === "recordLink" || column.type === "erpRecord") && Array.isArray(value)) {
    return value.map((entry) => {
      const e = entry as { id?: string; label?: string };
      return column.type === "erpRecord" && e.label && e.label !== e.id ? `${e.id} · ${e.label}` : String(e.label ?? e.id ?? "");
    }).join(", ");
  }
  if (column.type === "rating") return typeof value === "number" ? "★".repeat(value) : "";
  if (column.type === "button") return column.config.buttonLabel ?? sheetWords("Mở");
  if (column.type === "currency" && typeof value === "object") {
    const micros = (value as { amountMicros?: number }).amountMicros;
    const code = (value as { currencyCode?: string }).currencyCode ?? "";
    if (!Number.isSafeInteger(micros)) return "";
    return code === "VND" ? MONEY.format(micros! / 1_000_000) + " ₫" : sheetValueText(column, value) + (code ? " " + code : "");
  }
  if (column.type === "boolean") return value === true ? "✓" : "";
  if ((column.type === "createdTime" || column.type === "lastModifiedTime" || column.type === "dateTime") && typeof value === "string") {
    const date = new Date(value);
    return Number.isFinite(date.getTime()) ? date.toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" }) : value;
  }
  if (column.type === "date" && typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value)) {
    const [y, m, d] = value.slice(0, 10).split("-");
    return `${d}/${m}/${y}`;
  }
  if (isComputedSheetColumnType(column.type)) {
    if (typeof value === "number" && (column.type === "formula" || column.type === "rollup")) {
      const format = column.config.numberFormat;
      return new Intl.NumberFormat("vi-VN", { maximumFractionDigits: column.config.decimals ?? (format === "vnd" ? 0 : 8), ...(format === "percent" ? { style: "percent" } : {}) }).format(value) + (format === "vnd" ? " ₫" : "");
    }
    return Array.isArray(value) ? value.map(String).join(", ") : String(value);
  }
  return sheetValueText(column, value);
}

/** A sort key: numbers as numbers (money by amount), text by Vietnamese collation. */
export function sortValue(column: SheetColumn, value: unknown, people?: People): number | string {
  if (value === null || value === undefined || value === "") return "";
  if (typeof value === "number") return value;
  if (column.type === "currency" && typeof value === "object") return Number((value as { amountMicros?: number }).amountMicros ?? 0);
  if (column.type === "boolean") return value === true ? 1 : 0;
  return cellText(column, value, people);
}
const collator = new Intl.Collator("vi", { numeric: true, sensitivity: "base" });
export function compareValues(a: number | string, b: number | string): number {
  if (a === "" && b !== "") return 1;
  if (b === "" && a !== "") return -1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  return collator.compare(String(a), String(b));
}

const FILTER_NUMBER = /^-?\d+(\.\d+)?$/;
/** A view's filters, all of which a row must pass. */
export function filterRecords(records: SheetRecord[], table: SheetTable, filters: SheetFilter[], people?: People): SheetRecord[] {
  const active = filters.map((filter) => ({ filter, column: table.columns.find((column) => column.key === filter.fieldKey) })).filter((entry) => entry.column);
  if (!active.length) return records;
  return records.filter((record) => active.every(({ filter, column }) => {
    const raw = record[column!.key];
    const text = cellText(column!, raw, people).toLocaleLowerCase("vi");
    const needle = filter.value.trim().toLocaleLowerCase("vi");
    const number = typeof raw === "number" ? raw : column!.type === "currency" && raw && typeof raw === "object" ? Number((raw as { amountMicros?: number }).amountMicros) / 1_000_000 : Number(text);
    switch (filter.operator) {
      case "contains": return text.includes(needle);
      case "notContains": return !text.includes(needle);
      case "is": return text === needle;
      case "isNot": return text !== needle;
      case "isEmpty": return text === "";
      case "isNotEmpty": return text !== "";
      case "gt": return FILTER_NUMBER.test(needle) ? number > Number(needle) : text > needle;
      case "lt": return FILTER_NUMBER.test(needle) ? number < Number(needle) : text < needle;
      default: return true;
    }
  }));
}

/** Search what people see (labels, names), ignoring Vietnamese marks so "noi com" finds "Nồi cơm". */
export const fold = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLocaleLowerCase("vi");
export function searchRecords(records: SheetRecord[], table: SheetTable, search: string, people?: People): SheetRecord[] {
  const needle = fold(search.trim());
  if (!needle) return records;
  return records.filter((record) => table.columns.some((column) => fold(cellText(column, record[column.key], people)).includes(needle)));
}

export type Group = { key: string; label: string; records: SheetRecord[] };
/** Rows split by one field's value, in first-seen order (select fields in option order), the empty group last. */
export function groupRecords(records: SheetRecord[], column: SheetColumn, people?: People): Group[] {
  const groups = new Map<string, Group>();
  for (const record of records) {
    const label = cellText(column, record[column.key], people);
    const key = label || "\u0000empty";
    if (!groups.has(key)) groups.set(key, { key, label: label || sheetWords("(Trống)"), records: [] });
    groups.get(key)!.records.push(record);
  }
  const ordered = [...groups.values()];
  if (column.type === "select") ordered.sort((a, b) => column.options.findIndex((option) => option.label === a.label) - column.options.findIndex((option) => option.label === b.label));
  return [...ordered.filter((group) => group.key !== "\u0000empty"), ...ordered.filter((group) => group.key === "\u0000empty")];
}

/* ------------------------------------------------------------------ editing: text in, stored value out */

/** Parse an amount exactly, in integer micros, accepting Vietnamese thousands dots: "1.250.000" is 1250000. */
export function amountMicros(text: string): number | null {
  let cleaned = text.trim().replace(/[\s₫,]/g, "").replace(/(?:đ|vnd)$/i, "");
  if (!cleaned) return null;
  if (/^-?\d{1,3}(\.\d{3})+$/.test(cleaned)) cleaned = cleaned.replace(/\./g, "");
  const match = /^(-?)(\d+)(?:\.(\d{1,6}))?$/.exec(cleaned);
  if (!match) throw new Error(sheetWords("Nhập số tiền, ví dụ 1.250.000"));
  const micros = (BigInt(match[2]!) * 1_000_000n + BigInt((match[3] ?? "").padEnd(6, "0"))) * (match[1] ? -1n : 1n);
  if (micros > BigInt(Number.MAX_SAFE_INTEGER) || micros < BigInt(Number.MIN_SAFE_INTEGER)) throw new Error(sheetWords("Số tiền quá lớn"));
  return Number(micros);
}

/** What a person typed into a cell (or pasted) as the value the API stores, or an Error saying why not. */
export function parseTyped(column: SheetColumn, raw: string): unknown {
  const text = raw.trim();
  if (EXCEL_CELL_TYPES.has(column.type) && text.startsWith("=")) return { formula: text };
  switch (column.type) {
    case "number": case "percent": case "rating": {
      if (!text) return null;
      const n = Number(text.replace(/\s/g, "").replace(/%$/, "").replace(/^(-?\d{1,3}(\.\d{3})+)$/, (m) => m.replace(/\./g, "")).replace(",", "."));
      if (!Number.isFinite(n)) throw new Error(sheetWords('"{field}" cần một số', { field: column.label }));
      if (column.type === "percent") return n / 100;
      if (column.type === "rating") return Math.max(0, Math.min(column.config.max ?? 5, Math.round(n)));
      return n;
    }
    case "currency": {
      const micros = amountMicros(text);
      return micros === null ? null : { amountMicros: micros, currencyCode: column.config.currencyCode ?? DEFAULT_CURRENCY };
    }
    case "boolean": return ["1", "x", "✓", "true", "co", "yes", ...YES_WORDS].includes(text.toLocaleLowerCase("vi"));
    case "duration": {
      if (!text) return null;
      const seconds = parseDuration(text);
      if (seconds === null) throw new Error(sheetWords('"{field}" nhập dạng giờ:phút', { field: column.label }));
      return seconds;
    }
    case "date": {
      if (!text) return null;
      const vn = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
      if (vn) return `${vn[3]}-${vn[2]!.padStart(2, "0")}-${vn[1]!.padStart(2, "0")}`;
      if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(0, 10);
      throw new Error(sheetWords('"{field}" nhập ngày dạng 31/12/2026', { field: column.label }));
    }
    case "dateTime": {
      if (!text) return null;
      const date = new Date(text);
      if (!Number.isFinite(date.getTime())) throw new Error(sheetWords('"{field}" cần ngày giờ', { field: column.label }));
      return date.toISOString();
    }
    case "select": {
      if (!text) return null;
      const option = column.options.find((o) => fold(o.label) === fold(text) || o.value === text);
      if (!option) throw new Error(sheetWords('"{value}" không có trong lựa chọn của "{field}"', { value: text, field: column.label }));
      return option.value;
    }
    case "multiSelect": {
      const parts = text.split(/[,;\n]/).map((p) => p.trim()).filter(Boolean);
      return parts.map((part) => {
        const option = column.options.find((o) => fold(o.label) === fold(part) || o.value === part);
        if (!option) throw new Error(sheetWords('"{value}" không có trong lựa chọn của "{field}"', { value: part, field: column.label }));
        return option.value;
      });
    }
    case "links": return text ? { primaryLinkUrl: text, primaryLinkLabel: "", secondaryLinks: [] } : null;
    case "attachment": return text ? text.split(/\s+/).filter(Boolean).map((url) => ({ url, name: url.split("/").pop() || url })) : null;
    case "erpRecord": return text ? text.split(/[,;\s]+/).map((p) => p.split("·")[0]!.trim()).filter(Boolean) : null;
    case "email": case "phone": case "barcode": return text || null;
    default: return raw;
  }
}

/** The text an editor starts from (the inverse of parseTyped). */
export function editText(column: SheetColumn, value: unknown): string {
  if (isFormulaCell(value)) return value.formula;
  if (value === null || value === undefined) return "";
  switch (column.type) {
    case "number": case "rating": return typeof value === "number" ? String(value) : "";
    case "percent": return typeof value === "number" ? String(Math.round(value * 100 * 1e6) / 1e6) : "";
    case "currency": {
      const micros = (value as { amountMicros?: number }).amountMicros;
      return Number.isSafeInteger(micros) ? MONEY.format(micros! / 1_000_000) : "";
    }
    case "duration": return formatDuration(value, column.config.durationFormat);
    case "erpRecord": return Array.isArray(value) ? value.map((e) => String((e as { id?: string }).id ?? e)).join(", ") : "";
    case "attachment": return Array.isArray(value) ? value.map((e) => String((e as { url?: string }).url ?? "")).join(" ") : "";
    default: return cellText(column, value);
  }
}

/** Types the grid edits in place with a text box; the rest open the row's drawer (pickers) or are worked out. */
export const INLINE_TYPES = new Set<SheetColumnType>(["text", "longText", "email", "phone", "barcode", "number", "percent", "currency", "date", "dateTime", "duration", "rating", "select", "multiSelect", "links", "attachment", "erpRecord"]);
export const canType = (column: SheetColumn) => column.editable && !isComputedSheetColumnType(column.type) && column.type !== "recordLink" && column.type !== "user";

/* ------------------------------------------------------------------ the block's API client */

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/** Plain-Vietnamese words for the block's refusals (the API speaks English to agents). */
export function sayError(error: unknown): string {
  if (!(error instanceof ApiError)) return error instanceof Error ? error.message : sheetWords("Có lỗi, thử lại");
  if (error.status === 401) return sheetWords("Phiên đăng nhập đã hết. Đăng nhập lại.");
  if (error.status === 403) return sheetWords("Bạn không có quyền làm việc này.");
  if (error.status === 404) return sheetWords("Không còn thấy mục này (đã xoá hoặc bạn không có quyền xem).");
  if (error.code === "SHEETS_VERSION_CONFLICT") return sheetWords("Có người vừa sửa dòng này. Đã tải lại bản mới nhất.");
  if (error.code === "SHEETS_NOTHING_TO_UNDO") return sheetWords("Không còn thay đổi nào của bạn để hoàn tác.");
  if (error.status === 413) return sheetWords("Dữ liệu quá lớn cho một lần gửi.");
  return error.message;
}

export function createApi(base = "/api/b/sheets") {
  const call = async <T>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<{ data: T; meta: { nextCursor?: string } }> => {
    // The screen's language rides every call, so what the server names for us (a new view, a first field) is in it.
    const init: RequestInit = { method, credentials: "same-origin", headers: { accept: "application/json", "x-lang": getLocale(), ...headers } };
    if (method !== "GET") (init.headers as Record<string, string>)["idempotency-key"] = crypto.randomUUID();
    if (body !== undefined) {
      (init.headers as Record<string, string>)["content-type"] = "application/json";
      init.body = JSON.stringify(body);
    }
    let res: Response;
    try {
      res = await fetch(base + path, init);
    } catch {
      throw new ApiError(0, "OFFLINE", sheetWords("Mất kết nối mạng. Thử lại khi có mạng."));
    }
    const text = await res.text();
    let json: { data?: T; meta?: { nextCursor?: string }; error?: { code: string; message: string }; detail?: unknown } = {};
    try {
      json = text ? JSON.parse(text) : {};
    } catch {
      /* a proxy's HTML error page */
    }
    if (!res.ok) throw new ApiError(res.status, json.error?.code ?? String(res.status), json.error?.message ?? (typeof json.detail === "string" ? json.detail : sheetWords("Có lỗi, thử lại")));
    return { data: json.data as T, meta: json.meta ?? {} };
  };
  return {
    base,
    get: async <T>(path: string) => (await call<T>("GET", path)).data,
    page: <T>(path: string) => call<T>("GET", path),
    post: async <T>(path: string, body?: unknown) => (await call<T>("POST", path, body ?? {})).data,
    patch: async <T>(path: string, body: unknown, version?: number) => (await call<T>("PATCH", path, body, version ? { "if-match": String(version) } : {})).data,
    put: async <T>(path: string, body: unknown) => (await call<T>("PUT", path, body)).data,
    del: async <T>(path: string, version?: number) => (await call<T>("DELETE", path, undefined, version ? { "if-match": String(version) } : {})).data,
  };
}
export type Api = ReturnType<typeof createApi>;
