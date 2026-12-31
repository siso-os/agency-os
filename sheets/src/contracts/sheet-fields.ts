// Field values for every sheet field type (string person ids, the erpRecord field, link-only attachments, VND amounts).
// Where it came from: PROVENANCE.md.
import { EXCEL_CELL_TYPES, excelProblem, isFormulaCell } from "./excel.ts";
import { isComputedSheetColumnType, type SheetColumn, type SheetColumnOption, type SheetColumnType } from "./sheets.ts";

/**
 * Sheet field values: what each type stores, how a value reads as text, and how a value moves
 * when its field changes type. The API and the page share these, so the page's warning about
 * values that a type change would lose says exactly what the API will do.
 *
 * Stored shapes:
 *   text, longText, email, phone, barcode, date, dateTime, select  string
 *   number, percent (a fraction: 0.25 is 25%), rating, duration (seconds)  number
 *   currency  { amountMicros: integer, currencyCode }      boolean  boolean
 *   multiSelect, user (person ids), recordLink (row ids), erpRecord (host record keys, e.g. SKUs)  string[]
 *   links  { primaryLinkUrl, primaryLinkLabel, secondaryLinks }
 *   attachment  { url, name }[]  (url: https://…)
 * Computed types (sheetComputedColumnTypes) store nothing.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PERSON_ID = /^[A-Za-z0-9_.:@-]{1,64}$/;
const ERP_KEY = /^[^\s,;]{1,64}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^[+()0-9 .\-x]{3,40}$/i;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

type Row = Record<string, unknown>;
const isObject = (value: unknown): value is Row => Boolean(value) && typeof value === "object" && !Array.isArray(value);

/** Why a value does not fit a field, or null when it does. Null and undefined always fit (a blank cell). */
export function sheetValueProblem(column: Pick<SheetColumn, "type" | "options" | "config">, value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (isFormulaCell(value)) return EXCEL_CELL_TYPES.has(column.type) ? excelProblem(value.formula) : "does not accept cell formulas";
  const wrong = "does not take that value";
  switch (column.type) {
    case "text": case "barcode":
      return typeof value === "string" && value.length <= 10_000 ? null : wrong;
    case "longText":
      return typeof value === "string" && value.length <= 100_000 ? null : wrong;
    case "email":
      return typeof value === "string" && (value === "" || (value.length <= 320 && EMAIL.test(value))) ? null : "needs an email address";
    case "phone":
      return typeof value === "string" && (value === "" || PHONE.test(value)) ? null : "needs a phone number";
    case "number": case "percent":
      return typeof value === "number" && Number.isFinite(value) ? null : wrong;
    case "duration":
      return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 3_153_600_000 ? null : "needs a duration";
    case "rating": {
      const max = column.config?.max ?? 5;
      return Number.isInteger(value) && (value as number) >= 0 && (value as number) <= max ? null : `needs 0 to ${max} stars`;
    }
    case "currency": {
      if (!isObject(value)) return wrong;
      if (value.amountMicros !== null && value.amountMicros !== undefined && !Number.isSafeInteger(value.amountMicros)) return wrong;
      return typeof value.currencyCode === "string" && /^[A-Za-z]{3}$/.test(value.currencyCode) ? null : wrong;
    }
    case "date":
      return typeof value === "string" && (value === "" || (ISO_DATE.test(value.slice(0, 10)) && value.length <= 40)) ? null : "needs a date";
    case "dateTime":
      return typeof value === "string" && value.length <= 40 && (value === "" || Number.isFinite(Date.parse(value))) ? null : "needs a date and time";
    case "boolean":
      return typeof value === "boolean" ? null : wrong;
    case "select":
      if (typeof value !== "string" || value.length > 64) return wrong;
      return value === "" || column.options.some((option) => option.value === value) ? null : "is not one of its options";
    case "multiSelect":
      if (!Array.isArray(value) || value.length > 100 || value.some((entry) => typeof entry !== "string" || entry.length > 64)) return wrong;
      return value.every((entry) => column.options.some((option) => option.value === entry)) ? null : "is not one of its options";
    case "user":
      return Array.isArray(value) && value.length <= 200 && value.every((entry) => typeof entry === "string" && PERSON_ID.test(entry)) ? null : wrong;
    case "recordLink":
      return Array.isArray(value) && value.length <= 200 && value.every((entry) => typeof entry === "string" && UUID.test(entry)) ? null : wrong;
    case "erpRecord":
      return Array.isArray(value) && value.length <= 50 && value.every((entry) => typeof entry === "string" && ERP_KEY.test(entry)) ? null : "needs record codes (SKUs)";
    case "attachment":
      return Array.isArray(value) && value.length <= 50 && value.every((entry) => isObject(entry)
        && typeof entry.url === "string" && (/^https?:\/\//i.test(entry.url) || /^\/api\/b\/sheets\/files\/[0-9a-f-]{36}$/.test(entry.url)) && entry.url.length <= 2000
        && typeof entry.name === "string" && entry.name.length >= 1 && entry.name.length <= 200) ? null : "needs links starting http:// or https://";
    case "links": {
      if (!isObject(value)) return wrong;
      const url = value.primaryLinkUrl;
      const label = value.primaryLinkLabel;
      if (url !== null && url !== undefined && (typeof url !== "string" || url.length > 2_000)) return wrong;
      if (label !== null && label !== undefined && (typeof label !== "string" || label.length > 200)) return wrong;
      if (value.secondaryLinks !== undefined && value.secondaryLinks !== null && !Array.isArray(value.secondaryLinks)) return wrong;
      return null;
    }
    default:
      return isComputedSheetColumnType(column.type) ? "is worked out by the sheet and cannot be typed in" : wrong;
  }
}

/** Seconds as h:mm (or h:mm:ss). */
export function formatDuration(seconds: unknown, format: "h:mm" | "h:mm:ss" = "h:mm"): string {
  if (typeof seconds !== "number" || !Number.isFinite(seconds)) return "";
  const whole = Math.max(0, Math.round(seconds));
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const rest = whole % 60;
  return format === "h:mm:ss" ? `${hours}:${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}` : `${hours}:${String(minutes).padStart(2, "0")}`;
}

/** "1:30", "1:30:15", "90" (minutes) or "1.5h" as seconds; null when it is not a duration. */
export function parseDuration(text: string): number | null {
  const value = text.trim();
  if (!value) return null;
  const clock = /^(\d+):([0-5]?\d)(?::([0-5]?\d))?$/.exec(value);
  if (clock) return Number(clock[1]) * 3600 + Number(clock[2]) * 60 + Number(clock[3] ?? 0);
  const hours = /^(\d+(?:\.\d+)?)\s*h$/i.exec(value);
  if (hours) return Math.round(Number(hours[1]) * 3600);
  const minutes = /^(\d+(?:\.\d+)?)\s*m?$/i.exec(value);
  if (minutes) return Math.round(Number(minutes[1]) * 60);
  return null;
}

/** Integer micros as a decimal string, without floating point. */
function microsText(micros: number): string {
  const amount = BigInt(micros);
  const absolute = amount < 0n ? -amount : amount;
  const decimals = (absolute % 1_000_000n).toString().padStart(6, "0").replace(/0+$/, "");
  return `${amount < 0n ? "-" : ""}${absolute / 1_000_000n}${decimals ? `.${decimals}` : ""}`;
}

/** A decimal string as integer micros, exactly; null when it is not a plain amount. */
function textMicros(text: string): number | null {
  let cleaned = text.trim().replace(/[,$£€₫\s]/g, "").replace(/(?:đ|vnd)$/i, "");
  // Vietnamese money writes thousands with dots ("1.250.000"): three-digit groups are thousands, not decimals.
  if (/^-?\d{1,3}(\.\d{3}){2,}$/.test(cleaned)) cleaned = cleaned.replace(/\./g, "");
  const match = /^(-?)(\d+)(?:\.(\d{1,6}))?$/.exec(cleaned);
  if (!match) return null;
  const micros = (BigInt(match[2]!) * 1_000_000n + BigInt((match[3] ?? "").padEnd(6, "0"))) * (match[1] ? -1n : 1n);
  if (micros > BigInt(Number.MAX_SAFE_INTEGER) || micros < BigInt(Number.MIN_SAFE_INTEGER)) return null;
  return Number(micros);
}

/**
 * A stored value as plain text: what a search matches, what a conversion to text keeps, and
 * what a formula reads. `labelOf` names a user or a linked row; without it the id is used.
 */
export function sheetValueText(column: Pick<SheetColumn, "type" | "options" | "config">, value: unknown, labelOf?: (kind: "user" | "recordLink", id: string) => string | undefined): string {
  if (value === null || value === undefined) return "";
  const optionLabel = (entry: unknown) => column.options.find((option) => option.value === entry)?.label ?? String(entry);
  switch (column.type) {
    case "select": return optionLabel(value);
    case "multiSelect": return Array.isArray(value) ? value.map(optionLabel).join(", ") : "";
    case "boolean": return value === true ? "checked" : "";
    case "currency": return isObject(value) && Number.isSafeInteger(value.amountMicros) ? microsText(value.amountMicros as number) : "";
    case "percent": return typeof value === "number" ? `${Math.round(value * 100 * 1e6) / 1e6}%` : "";
    case "duration": return formatDuration(value, column.config?.durationFormat);
    case "links": return isObject(value) ? String(value.primaryLinkUrl ?? "") : "";
    case "attachment": return Array.isArray(value) ? value.map((entry) => (isObject(entry) ? String(entry.name ?? entry.url ?? "") : "")).filter(Boolean).join(", ") : "";
    case "user": case "recordLink": case "erpRecord":
      if (!Array.isArray(value)) return "";
      return value.map((entry) => {
        if (isObject(entry)) return String(entry.label ?? entry.id ?? "");
        return column.type === "erpRecord" ? String(entry) : labelOf?.(column.type as "user" | "recordLink", String(entry)) ?? String(entry);
      }).join(", ");
    default:
      if (Array.isArray(value)) return value.map((entry) => (isObject(entry) ? JSON.stringify(entry) : String(entry))).join(", ");
      return isObject(value) ? JSON.stringify(value) : String(value);
  }
}

export type SheetConversionTarget = { type: SheetColumnType; options: SheetColumnOption[]; config?: SheetColumn["config"] };
export type SheetConversion = { ok: true; value: unknown } | { ok: false };

const TRUE_WORDS = new Set(["true", "yes", "y", "1", "checked", "x", "✓", "done"]);
const FALSE_WORDS = new Set(["false", "no", "n", "0", "", "unchecked"]);

/** The option a piece of text names, by label or value, ignoring case. */
function optionFor(options: SheetColumnOption[], text: string): string | undefined {
  const needle = text.trim().toLowerCase();
  return options.find((option) => option.label.toLowerCase() === needle || option.value.toLowerCase() === needle)?.value;
}

/** Split a list-ish text ("a, b; c") into its parts. */
const parts = (text: string) => text.split(/[,;\n]/).map((part) => part.trim()).filter(Boolean);

/**
 * One value moved from its field's type to another. `{ ok: false }` means the value cannot be
 * kept and the change drops it. A blank stays blank. To a computed type nothing is kept, but
 * nothing counts as lost either: the field works its value out instead.
 */
export function convertSheetValue(from: Pick<SheetColumn, "type" | "options" | "config">, to: SheetConversionTarget, value: unknown): SheetConversion {
  if (value === null || value === undefined || value === "" || (Array.isArray(value) && value.length === 0)) return { ok: true, value: null };
  if (from.type === to.type && (to.type !== "select" && to.type !== "multiSelect")) return { ok: true, value };
  if (isComputedSheetColumnType(to.type)) return { ok: true, value: null };
  const text = sheetValueText(from, value).trim();
  const fits = (candidate: unknown): SheetConversion => (sheetValueProblem(to as SheetColumn, candidate) === null ? { ok: true, value: candidate } : { ok: false });

  switch (to.type) {
    case "text": case "longText": case "barcode":
      return fits(to.type === "text" ? text.replace(/\n+/g, " ").slice(0, 10_000) : text);
    case "email": return EMAIL.test(text) ? { ok: true, value: text } : { ok: false };
    case "phone": return PHONE.test(text) ? { ok: true, value: text } : { ok: false };
    case "number": case "rating": case "percent": {
      let number: number;
      if (typeof value === "number") number = from.type === "percent" && to.type !== "percent" ? value * 100 : value;
      else if (typeof value === "boolean") number = value ? 1 : 0;
      else if (from.type === "currency" && isObject(value) && Number.isSafeInteger(value.amountMicros)) number = (value.amountMicros as number) / 1_000_000;
      else {
        const cleaned = text.replace(/[,$£€\s]/g, "");
        const percent = /%$/.test(cleaned);
        number = Number(cleaned.replace(/%$/, ""));
        if (percent && to.type === "percent") number /= 100;
        else if (to.type === "percent" && Number.isFinite(number) && Math.abs(number) > 1) number /= 100;
      }
      if (!Number.isFinite(number)) return { ok: false };
      if (to.type === "rating") return fits(Math.round(Math.min(Math.max(number, 0), to.config?.max ?? 5)));
      return fits(number);
    }
    case "duration": {
      if (typeof value === "number") return fits(Math.max(0, Math.round(from.type === "number" ? value * 60 : value)));
      const seconds = parseDuration(text);
      return seconds === null ? { ok: false } : fits(seconds);
    }
    case "currency": {
      const code = to.config?.currencyCode ?? (isObject(value) && typeof value.currencyCode === "string" ? value.currencyCode : "USD");
      if (typeof value === "number") return fits({ amountMicros: Math.round(value * 1_000_000), currencyCode: code });
      const micros = textMicros(text);
      return micros === null ? { ok: false } : fits({ amountMicros: micros, currencyCode: code });
    }
    case "date": case "dateTime": {
      if (typeof value === "number" || !text) return { ok: false };
      const parsed = Date.parse(text);
      if (!Number.isFinite(parsed)) return { ok: false };
      const iso = new Date(parsed).toISOString();
      return { ok: true, value: to.type === "date" ? (ISO_DATE.test(text.slice(0, 10)) ? text.slice(0, 10) : iso.slice(0, 10)) : iso };
    }
    case "boolean": {
      if (typeof value === "boolean") return { ok: true, value };
      if (typeof value === "number") return { ok: true, value: value !== 0 };
      const word = text.toLowerCase();
      if (TRUE_WORDS.has(word)) return { ok: true, value: true };
      if (FALSE_WORDS.has(word)) return { ok: true, value: false };
      return { ok: false };
    }
    case "select": {
      const label = from.type === "multiSelect" && Array.isArray(value)
        ? (from.options.find((option) => option.value === value[0])?.label ?? String(value[0] ?? ""))
        : text;
      const option = optionFor(to.options, label);
      return option ? { ok: true, value: option } : { ok: false };
    }
    case "multiSelect": {
      const labels = from.type === "multiSelect" && Array.isArray(value)
        ? value.map((entry) => from.options.find((option) => option.value === entry)?.label ?? String(entry))
        : from.type === "select" ? [text] : parts(text);
      const chosen = labels.map((label) => optionFor(to.options, label));
      if (chosen.some((entry) => entry === undefined)) return { ok: false };
      return { ok: true, value: [...new Set(chosen as string[])] };
    }
    case "links": {
      const url = text.split(/[\s,]+/)[0] ?? "";
      return /^https?:\/\/\S+$/i.test(url) || /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(url)
        ? { ok: true, value: { primaryLinkUrl: url, primaryLinkLabel: "", secondaryLinks: [] } }
        : { ok: false };
    }
    case "attachment": {
      if (from.type === "links" && isObject(value) && typeof value.primaryLinkUrl === "string") {
        const url = value.primaryLinkUrl;
        return fits([{ url, name: (typeof value.primaryLinkLabel === "string" && value.primaryLinkLabel) || url.split("/").pop() || url }]);
      }
      const urls = parts(text).filter((part) => /^https?:\/\/\S+$/i.test(part));
      return urls.length ? fits(urls.map((url) => ({ url, name: url.split("/").pop() || url }))) : { ok: false };
    }
    case "user": case "recordLink":
      // Ids only carry over between fields of the same kind; names are not matched to people or rows.
      return from.type === to.type ? { ok: true, value } : { ok: false };
    case "erpRecord":
      // Typed codes ("SP-001, SP-002") become record keys; whether they exist is checked by the server on save.
      return from.type === to.type ? { ok: true, value } : fits(parts(text));
    default:
      return { ok: false };
  }
}

/**
 * The options a select field gets when another field turns into one: one per distinct value,
 * in first-seen order, keeping the options it already had.
 */
export function optionsFromValues(from: Pick<SheetColumn, "type" | "options" | "config">, values: unknown[], existing: SheetColumnOption[] = []): SheetColumnOption[] {
  const options = [...existing];
  const seen = new Set(options.map((option) => option.label.toLowerCase()));
  const colours = ["blue", "green", "yellow", "orange", "red", "purple", "pink", "sky", "turquoise", "gray"];
  const add = (label: string) => {
    const trimmed = label.trim().slice(0, 120);
    if (!trimmed || seen.has(trimmed.toLowerCase()) || options.length >= 200) return;
    seen.add(trimmed.toLowerCase());
    const base = trimmed.toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 56) || "OPTION";
    let value = base;
    for (let index = 2; options.some((option) => option.value === value); index += 1) value = `${base}_${index}`.slice(0, 64);
    options.push({ value, label: trimmed, color: colours[options.length % colours.length] });
  };
  for (const value of values) {
    if (value === null || value === undefined) continue;
    if (from.type === "multiSelect" && Array.isArray(value)) value.forEach((entry) => add(from.options.find((option) => option.value === entry)?.label ?? String(entry)));
    else if (from.type === "select") add(from.options.find((option) => option.value === value)?.label ?? String(value));
    else if (Array.isArray(value)) value.forEach((entry) => add(typeof entry === "string" ? entry : sheetValueText(from, [entry])));
    else parts(sheetValueText(from, value)).forEach(add);
  }
  return options;
}

/**
 * Where a button goes: an http(s) address or a same-site path as typed, and an address typed without
 * its scheme ("instagram.com/{Handle}", "www.x.com") as https. Anything else opens nothing.
 */
export function buttonHref(url: string): string | null {
  const trimmed = url.trim();
  if (/^https?:\/\/\S+$/i.test(trimmed) || /^\/(?!\/)\S*$/.test(trimmed)) return trimmed;
  if (/^[\w-]+(\.[\w-]+)+(:\d+)?([/?#]\S*)?$/.test(trimmed)) return `https://${trimmed}`;
  return null;
}
