// Pure importers: a file's rows become the block's three objects, checked, with no database in sight. Each object
// row is normalised (aliases, defaults, money to minor units, the client list) into the exact columns it is stored
// with, or a list of what is wrong with it. Two source adapters turn a tool's own output into usage days: Bifrost's
// request log (real API money, billed) and token-ledger's --rows file (plan-seat tokens, worth this at list price).
import { checkClient, type SpendSettings } from "./settings.ts";
import { CURRENCY, parseAmount } from "@siso-blocks/host";
import { dayIn, isDate, nextRenewal, type Period } from "./dates.ts";
import { csvObjects } from "./csv.ts";

export const KINDS = ["plan", "api", "software", "compute", "other"] as const;
export type Kind = (typeof KINDS)[number];
export const STATES = ["trial", "active", "cancelling", "ended"] as const;
export type State = (typeof STATES)[number];
export const OBJECTS = ["commitment", "charge", "usage_day"] as const;
export type ObjectName = (typeof OBJECTS)[number];
/** What POST /import and the CLI take: an object, or a tool whose output becomes usage days. */
export const IMPORTS = [...OBJECTS, "bifrost", "token-ledger"] as const;
export type ImportName = (typeof IMPORTS)[number];

/** The block's own sources: charges it posts from commitments and from billed usage. No file may write them. */
export const RESERVED_SOURCES = new Set(["commitment", "usage"]);
export const MAX_IMPORT_ROWS = 5000;

export type CommitmentRow = {
  client: string; source: string; source_id: string; note: string;
  vendor: string; item: string; kind: Kind; period: Period; amount_minor: string; currency: string;
  started_on: string; anchor_on: string; state: State; ended_on: string | null; usage_key: string;
};
export type ChargeRow = {
  client: string; source: string; source_id: string; note: string;
  charged_on: string; vendor: string; item: string; kind: Kind; amount_minor: string; currency: string;
};
export type UsageRow = {
  client: string; source: string; source_id: string; note: string;
  day: string; key: string; provider: string; model: string;
  tokens_in: string; tokens_out: string; tokens_cache_read: string; tokens_cache_write: string; requests: number;
  value_minor: string; currency: string; billed: boolean;
};
export type ObjectRow = CommitmentRow | ChargeRow | UsageRow;

/** The fields compared to say whether an import row is the same as the stored one, per object. */
export const COMPARED: Record<ObjectName, string[]> = {
  commitment: ["client", "note", "vendor", "item", "kind", "period", "amount_minor", "currency", "started_on", "anchor_on", "state", "ended_on", "usage_key"],
  charge: ["client", "note", "charged_on", "vendor", "item", "kind", "amount_minor", "currency"],
  usage_day: ["client", "note", "day", "key", "provider", "model", "tokens_in", "tokens_out", "tokens_cache_read", "tokens_cache_write", "requests", "value_minor", "currency", "billed"],
};

export type Context = { settings: Pick<SpendSettings, "clients">; today: string; defaultSource?: string };
export type Normalised<T> = { ok: true; value: T } | { ok: false; errors: string[] };

type Raw = Record<string, unknown>;

/** The first of several names a row gives a value under, as trimmed text ("" when none). */
function pick(raw: Raw, ...names: string[]): string {
  for (const name of names) {
    const v = raw[name];
    if (v === undefined || v === null) continue;
    const text = typeof v === "string" ? v.trim() : typeof v === "number" || typeof v === "boolean" || typeof v === "bigint" ? String(v) : "";
    if (text !== "") return text;
  }
  return "";
}

class Checker {
  errors: string[] = [];
  text(raw: Raw, label: string, names: string[], opts: { required?: boolean; max: number; fallback?: string }): string {
    const v = pick(raw, ...names) || opts.fallback || "";
    if (!v && opts.required) this.errors.push(`${label} is missing`);
    else if (v.length > opts.max) this.errors.push(`${label} is longer than ${opts.max} characters`);
    return v.normalize("NFC");
  }
  oneOf<T extends string>(raw: Raw, label: string, names: string[], allowed: readonly T[], aliases: Record<string, T>, fallback?: T): T {
    const v = pick(raw, ...names).toLowerCase();
    if (!v && fallback) return fallback;
    const found = (allowed as readonly string[]).includes(v) ? (v as T) : aliases[v];
    if (!found) this.errors.push(v ? `${label} "${v}" must be one of ${allowed.join(", ")}` : `${label} is missing`);
    return found ?? allowed[0]!;
  }
  date(raw: Raw, label: string, names: string[], required: boolean): string | null {
    const v = pick(raw, ...names);
    if (!v) {
      if (required) this.errors.push(`${label} is missing`);
      return null;
    }
    if (!isDate(v)) {
      this.errors.push(`${label} "${v}" is not a date (YYYY-MM-DD)`);
      return null;
    }
    return v;
  }
  currency(raw: Raw, names: string[], fallback?: string): string {
    const v = (pick(raw, ...names) || fallback || "").toUpperCase();
    if (!CURRENCY.test(v)) this.errors.push(v ? `currency "${v}" is not an ISO 4217 code` : "currency is missing");
    return v;
  }
  money(raw: Raw, label: string, minorNames: string[], decimalNames: string[], currency: string, opts: { min?: bigint; fallback?: bigint }): string {
    const minorText = pick(raw, ...minorNames);
    if (minorText) {
      if (!/^-?\d{1,18}$/.test(minorText)) this.errors.push(`${label} in minor units "${minorText}" is not a whole number`);
      else return this.range(label, BigInt(minorText), opts.min);
    }
    const decimalText = pick(raw, ...decimalNames);
    if (!decimalText) {
      if (opts.fallback !== undefined) return String(opts.fallback);
      this.errors.push(`${label} is missing`);
      return "0";
    }
    if (!CURRENCY.test(currency)) return "0";
    const minor = parseAmount(decimalText, currency);
    if (minor === null) {
      this.errors.push(`${label} "${decimalText}" is not an amount in ${currency} (write it like 18.00)`);
      return "0";
    }
    return this.range(label, minor, opts.min);
  }
  private range(label: string, minor: bigint, min?: bigint): string {
    if (min !== undefined && minor < min) this.errors.push(`${label} cannot be below ${min}`);
    if (minor > 10n ** 15n || minor < -(10n ** 15n)) this.errors.push(`${label} is too large`);
    return String(minor);
  }
  count(raw: Raw, label: string, names: string[]): string {
    const v = pick(raw, ...names);
    if (!v) return "0";
    if (!/^\d{1,15}$/.test(v)) {
      this.errors.push(`${label} "${v}" is not a whole number`);
      return "0";
    }
    return String(BigInt(v));
  }
  bool(raw: Raw, label: string, names: string[], fallback: boolean): boolean {
    const v = pick(raw, ...names).toLowerCase();
    if (!v) return fallback;
    if (["true", "yes", "y", "1"].includes(v)) return true;
    if (["false", "no", "n", "0"].includes(v)) return false;
    this.errors.push(`${label} "${v}" must be true or false`);
    return fallback;
  }
  client(raw: Raw, ctx: Context): string {
    const r = checkClient(ctx.settings, pick(raw, "client"));
    if (!r.ok) this.errors.push(r.error);
    return r.ok ? r.value : "";
  }
  source(raw: Raw, ctx: Context): string {
    const v = pick(raw, "source") || ctx.defaultSource || "import";
    if (RESERVED_SOURCES.has(v)) this.errors.push(`source "${v}" is the block's own (it posts those charges itself)`);
    else if (!/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,59}$/.test(v)) this.errors.push(`source "${v}" must be 1 to 60 letters, digits or _ . : -`);
    return v;
  }
  sourceId(raw: Raw, derived: string): string {
    const v = pick(raw, "source_id") || derived;
    if (v.length > 300) this.errors.push("source_id is longer than 300 characters");
    return v;
  }
  done<T>(value: T): Normalised<T> {
    return this.errors.length ? { ok: false, errors: this.errors } : { ok: true, value };
  }
}

const PERIODS: Record<string, Period> = { monthly: "month", mo: "month", year: "year", yearly: "year", annual: "year", annually: "year", yr: "year" };
const KIND_ALIASES: Record<string, Kind> = { plans: "plan", seat: "plan", subscription: "plan", tokens: "api", "api tokens": "api", saas: "software", hosting: "compute", server: "compute" };
const STATE_ALIASES: Record<string, State> = { trialing: "trial", trialling: "trial", live: "active", cancelled: "cancelling", canceled: "cancelling", ending: "cancelling", end: "ended", stopped: "ended" };

export function normaliseCommitment(raw: Raw, ctx: Context): Normalised<CommitmentRow> {
  const c = new Checker();
  const vendor = c.text(raw, "vendor", ["vendor"], { required: true, max: 120 });
  const item = c.text(raw, "item", ["item", "plan", "name"], { required: true, max: 200 });
  const kind = c.oneOf(raw, "kind", ["kind"], KINDS, KIND_ALIASES, "plan");
  const period = c.oneOf(raw, "period", ["period", "every"], ["month", "year"] as const, PERIODS);
  const currency = c.currency(raw, ["currency"]);
  const amount_minor = c.money(raw, "amount", ["amount_minor"], ["amount", "price"], currency, { min: 0n });
  const started_on = c.date(raw, "started_on", ["started_on", "start", "started"], true);
  const anchor_on = c.date(raw, "anchor_on", ["anchor_on", "renews_on", "renewal", "renews"], false) ?? started_on;
  let state = c.oneOf(raw, "state", ["state", "status"], STATES, STATE_ALIASES, "active");
  let ended_on = c.date(raw, "ended_on", ["ended_on", "ends_on", "ended", "ends"], false);
  // An end day makes a live plan one that is ending: cancelling until that day, ended from it. Left "active", it
  // would count in the plans each month and show a renewal that never posts.
  if ((state === "active" || state === "trial") && ended_on) state = ended_on > ctx.today ? "cancelling" : "ended";
  if (state === "ended" && !ended_on) c.errors.push("an ended commitment needs ended_on");
  if (state === "cancelling" && !ended_on && anchor_on && (period === "month" || period === "year")) ended_on = nextRenewal({ period, anchor_on }, ctx.today);
  if (started_on && ended_on && ended_on < started_on) c.errors.push("ended_on is before started_on");
  const usage_key = c.text(raw, "usage_key", ["usage_key", "login"], { max: 200 });
  const client = c.client(raw, ctx);
  const note = c.text(raw, "note", ["note", "notes"], { max: 2000 });
  const source = c.source(raw, ctx);
  const source_id = c.sourceId(raw, `${vendor}|${item}|${started_on ?? ""}`);
  return c.done({ client, source, source_id, note, vendor, item, kind, period, amount_minor, currency, started_on: started_on ?? "", anchor_on: anchor_on ?? "", state, ended_on, usage_key });
}

export function normaliseCharge(raw: Raw, ctx: Context): Normalised<ChargeRow> {
  const c = new Checker();
  const charged_on = c.date(raw, "charged_on", ["charged_on", "date", "day"], true);
  const vendor = c.text(raw, "vendor", ["vendor"], { required: true, max: 120 });
  const item = c.text(raw, "item", ["item", "description", "name"], { required: true, max: 200 });
  const kind = c.oneOf(raw, "kind", ["kind"], KINDS, KIND_ALIASES, "other");
  const currency = c.currency(raw, ["currency"]);
  const amount_minor = c.money(raw, "amount", ["amount_minor"], ["amount"], currency, {});
  const client = c.client(raw, ctx);
  const note = c.text(raw, "note", ["note", "notes"], { max: 2000 });
  const source = c.source(raw, ctx);
  const source_id = c.sourceId(raw, `${charged_on ?? ""}|${vendor}|${item}|${amount_minor}|${currency}`);
  return c.done({ client, source, source_id, note, charged_on: charged_on ?? "", vendor, item, kind, amount_minor, currency });
}

export function normaliseUsage(raw: Raw, ctx: Context): Normalised<UsageRow> {
  const c = new Checker();
  const day = c.date(raw, "day", ["day", "date"], true);
  const key = c.text(raw, "key", ["key", "login", "key_name"], { required: true, max: 200 });
  const provider = c.text(raw, "provider", ["provider"], { required: true, max: 80 });
  const model = c.text(raw, "model", ["model"], { required: true, max: 200 });
  const tokens_in = c.count(raw, "tokens_in", ["tokens_in", "input_tokens", "prompt_tokens"]);
  const tokens_out = c.count(raw, "tokens_out", ["tokens_out", "output_tokens", "completion_tokens"]);
  const tokens_cache_read = c.count(raw, "tokens_cache_read", ["tokens_cache_read", "cache_read"]);
  const tokens_cache_write = c.count(raw, "tokens_cache_write", ["tokens_cache_write", "cache_write"]);
  const requestsText = c.count(raw, "requests", ["requests", "calls"]);
  const currency = c.currency(raw, ["currency"], "USD");
  const value_minor = c.money(raw, "value", ["value_minor"], ["value", "usd", "cost"], currency, { min: 0n, fallback: 0n });
  const billed = c.bool(raw, "billed", ["billed"], false);
  const client = c.client(raw, ctx);
  const note = c.text(raw, "note", ["note", "notes"], { max: 2000 });
  const source = c.source(raw, ctx);
  const source_id = c.sourceId(raw, `${day ?? ""}|${key}|${provider}|${model}`);
  const requests = Number(requestsText);
  if (requests > 2_147_483_647) c.errors.push("requests is too large");
  return c.done({ client, source, source_id, note, day: day ?? "", key, provider, model, tokens_in, tokens_out, tokens_cache_read, tokens_cache_write, requests, value_minor, currency, billed });
}

export function normalise(object: ObjectName, raw: Raw, ctx: Context): Normalised<ObjectRow> {
  if (object === "commitment") return normaliseCommitment(raw, ctx);
  if (object === "charge") return normaliseCharge(raw, ctx);
  return normaliseUsage(raw, ctx);
}

/** A row's one-line name in a preview. */
export function rowLabel(object: ObjectName, row: ObjectRow): string {
  if (object === "usage_day") {
    const u = row as UsageRow;
    return `${u.day} · ${u.key} · ${u.model}`;
  }
  if (object === "charge") {
    const ch = row as ChargeRow;
    return `${ch.charged_on} · ${ch.vendor} · ${ch.item}`;
  }
  const cm = row as CommitmentRow;
  return `${cm.vendor} · ${cm.item}`;
}

// ---------- reading a file ----------

/** A file's text as rows: a JSON array, an object with a rows/logs/data array, JSON lines, or CSV with a header. */
export function readRows(text: string): Raw[] {
  const s = text.replace(/^﻿/, "").trim();
  if (!s) return [];
  if (s.startsWith("[") || s.startsWith("{")) {
    try {
      const parsed = JSON.parse(s) as unknown;
      return rowsOf(parsed);
    } catch (error) {
      if (s.startsWith("[")) throw new ImportFileError("the file is not valid JSON");
      // JSON lines: one object per line
      const out: Raw[] = [];
      for (const [i, line] of s.split(/\r?\n/).entries()) {
        if (!line.trim()) continue;
        try {
          out.push(JSON.parse(line) as Raw);
        } catch {
          throw new ImportFileError(`line ${i + 1} is not JSON`);
        }
      }
      return out;
    }
  }
  try {
    return csvObjects(s);
  } catch {
    throw new ImportFileError("the CSV has a quote that never closes");
  }
}

export class ImportFileError extends Error {}

function rowsOf(parsed: unknown): Raw[] {
  if (Array.isArray(parsed)) return parsed.filter((r): r is Raw => !!r && typeof r === "object");
  if (parsed && typeof parsed === "object") {
    const p = parsed as Record<string, unknown>;
    for (const k of ["rows", "logs", "data"]) {
      const v = p[k];
      if (Array.isArray(v)) return rowsOf(v);
      if (v && typeof v === "object" && Array.isArray((v as Record<string, unknown>).logs)) return rowsOf((v as Record<string, unknown>).logs);
      // Bifrost answers an empty log as {"has_logs": false, "logs": null}: no rows, not one row made of the wrapper
      if (k in p && v === null) return [];
    }
    if (p.has_logs === false) return [];
    return [p];
  }
  throw new ImportFileError("the file holds no rows");
}

// ---------- adapters ----------

export type Adapted = { rows: Raw[]; read: number; skipped: number; notes: string[] };

const num = (v: unknown): number => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : 0;
  return Number.isFinite(n) && n > 0 ? n : 0;
};

/**
 * A non-negative decimal (a number or its text) as a whole number of 10^-digits units, rounded half up on the decimal
 * text, so 1.005 dollars is 101 cents (a float multiply would make it 100).
 */
function scaled(v: unknown, digits: number): bigint {
  const n = num(v);
  if (!n) return 0n;
  const text = /e/i.test(String(n)) ? n.toFixed(20) : String(n);
  const m = /^(\d+)(?:\.(\d+))?$/.exec(text);
  if (!m) return 0n;
  const fraction = (m[2] ?? "").padEnd(digits + 1, "0");
  const whole = BigInt(m[1]! + fraction.slice(0, digits));
  return fraction[digits]! >= "5" ? whole + 1n : whole;
}

/**
 * Bifrost's request log (GET /api/logs `{logs}`, or its SQLite rows as `sqlite3 -json` prints them) as usage days:
 * one per day, key, provider and model, in the block's time zone. The key is the virtual key's name, else the provider
 * key's name. Cost is Bifrost's own, in dollars: real API money, so billed. A request still "processing" is skipped.
 */
export function bifrostUsage(logs: Raw[], timeZone: string): Adapted {
  type Acc = { day: string; key: string; provider: string; model: string; tin: number; tout: number; tread: number; twrite: number; requests: number; micro: bigint };
  const days = new Map<string, Acc>();
  let skipped = 0;
  for (const log of logs) {
    const status = pick(log, "status").toLowerCase();
    const ts = log.timestamp ?? log.created_at;
    if (status === "processing" || (typeof ts !== "string" && typeof ts !== "number")) {
      skipped++;
      continue;
    }
    let day: string;
    try {
      day = dayIn(typeof ts === "number" && ts < 1e12 ? ts * 1000 : ts, timeZone);
    } catch {
      skipped++;
      continue;
    }
    const usage = (log.token_usage && typeof log.token_usage === "object" ? log.token_usage : {}) as Raw;
    const details = (usage.prompt_tokens_details && typeof usage.prompt_tokens_details === "object" ? usage.prompt_tokens_details : {}) as Raw;
    const provider = pick(log, "provider") || "(unknown)";
    const model = pick(log, "model") || "(unknown)";
    const key = pick(log, "virtual_key_name", "selected_key_name") || "(no key)";
    const id = `${day}|${key}|${provider}|${model}`;
    const acc = days.get(id) ?? { day, key, provider, model, tin: 0, tout: 0, tread: 0, twrite: 0, requests: 0, micro: 0n };
    acc.tin += num(usage.prompt_tokens ?? log.prompt_tokens);
    acc.tout += num(usage.completion_tokens ?? log.completion_tokens);
    acc.tread += num(details.cached_read_tokens ?? log.cached_read_tokens);
    acc.twrite += num(details.cached_write_tokens ?? log.cached_write_tokens);
    acc.requests += 1;
    acc.micro += scaled(log.cost, 6);
    days.set(id, acc);
  }
  const rows = [...days.values()].map((a) => ({
    day: a.day, key: a.key, provider: a.provider, model: a.model,
    tokens_in: String(Math.round(a.tin)), tokens_out: String(Math.round(a.tout)),
    tokens_cache_read: String(Math.round(a.tread)), tokens_cache_write: String(Math.round(a.twrite)),
    requests: String(a.requests), value_minor: String((a.micro + 5_000n) / 10_000n), currency: "USD", billed: "true",
    source: "bifrost", note: `${a.requests} request${a.requests === 1 ? "" : "s"} in Bifrost's log`,
  }));
  return { rows, read: logs.length, skipped, notes: logs.length ? [] : ["Bifrost: no requests in this file"] };
}

/**
 * token-ledger's --rows file (day, login, model, tokens_in, tokens_out, cache_read, cache_write, usd, calls, and the
 * client the spend feed names) as usage days. These are plan-seat tokens, priced at the API list price: what they were
 * worth, never what was spent. The client is not part of a row's source_id (day|login|provider|model), so naming one
 * later relabels the same row in place; a row that names none keeps the client the ledger holds (store.importRows).
 */
export function tokenLedgerUsage(rows: Raw[]): Adapted {
  const out = rows.map((r) => ({
    day: pick(r, "day"), key: pick(r, "login"), provider: pick(r, "provider") || "anthropic", model: pick(r, "model"), client: pick(r, "client"),
    tokens_in: pick(r, "tokens_in") || "0", tokens_out: pick(r, "tokens_out") || "0",
    tokens_cache_read: pick(r, "cache_read") || "0", tokens_cache_write: pick(r, "cache_write") || "0",
    requests: pick(r, "calls") || "0", value_minor: String(scaled(r.usd, 2)), currency: "USD", billed: "false",
    source: "token-ledger", note: "plan-seat tokens at list price",
  }));
  return { rows: out, read: rows.length, skipped: 0, notes: [] };
}

/** What an import name writes, and its rows as that object's raw rows. */
export function adapt(name: ImportName, rows: Raw[], timeZone: string): { object: ObjectName; adapted: Adapted } {
  if (name === "bifrost") return { object: "usage_day", adapted: bifrostUsage(rows, timeZone) };
  if (name === "token-ledger") return { object: "usage_day", adapted: tokenLedgerUsage(rows) };
  return { object: name, adapted: { rows, read: rows.length, skipped: 0, notes: [] } };
}
