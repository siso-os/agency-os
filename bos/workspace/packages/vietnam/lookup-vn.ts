// Vietnam tax ID (MST) lookup and Vietcombank daily FX XML adapter.
// All outbound calls go through one small `HttpGet` adapter with HTTPS enforcement,
// ZERO_EGRESS=1 refusal, redirect blocking, timeout and byte caps.
// When the source does not answer, callers get an explicit status and the last known value with its date.

export const DEFAULT_MST_LOOKUP_URL = "https://api.vietqr.io/v2/business/";
export const VCB_FX_XML_URL = "https://portal.vietcombank.com.vn/Usercontrols/TVPortal.TyGia/pXML.aspx";
export const VCB_FX_SOURCE = "portal.vietcombank.com.vn";

const MST_WEIGHTS = [31, 29, 23, 19, 17, 13, 7, 5, 3] as const;
const DEFAULT_TIMEOUT_MS = 4_000;
const MST_MAX_BYTES = 64 * 1024;
const VCB_MAX_BYTES = 256 * 1024;

export interface HttpGetInit {
  accept: string;
  signal: AbortSignal;
}

export interface HttpGetResponse {
  ok: boolean;
  status: number;
  text(): Promise<string>;
}

/** Minimal network adapter shared by MST lookup and Vietcombank FX fetch. */
export type HttpGet = (url: string, init: HttpGetInit) => Promise<HttpGetResponse>;

export interface SafeGetOptions {
  httpGet?: HttpGet;
  env?: (name: string) => string | undefined;
  timeoutMs?: number;
  maxBytes?: number;
  accept: string;
}

const isLoopback = (u: URL) => u.hostname === "127.0.0.1" || u.hostname === "localhost" || u.hostname === "[::1]";

async function safeGetText(rawUrl: string, opts: SafeGetOptions): Promise<{ ok: true; text: string } | { ok: false; reason: string }> {
  const readEnv = opts.env ?? ((name: string) => process.env[name]);
  if (readEnv("ZERO_EGRESS") === "1") {
    return { ok: false, reason: "egress_disabled" };
  }
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return { ok: false, reason: "invalid_url" };
  }
  if (url.protocol !== "https:" && !(url.protocol === "http:" && isLoopback(url))) {
    return { ok: false, reason: "https_required" };
  }
  const signal = AbortSignal.timeout(opts.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  const getter: HttpGet =
    opts.httpGet ??
    ((target, init) =>
      fetch(target, {
        method: "GET",
        redirect: "error",
        signal: init.signal,
        headers: { accept: init.accept },
      }));
  try {
    const res = await getter(url.href, { accept: opts.accept, signal });
    if (!res.ok) return { ok: false, reason: `http_${res.status}` };
    const text = await res.text();
    if (text.length > (opts.maxBytes ?? MST_MAX_BYTES)) return { ok: false, reason: "response_too_large" };
    return { ok: true, text };
  } catch {
    return { ok: false, reason: "source_unreachable" };
  }
}

/** Normalize an MST string (digits + optional `-BBB` branch code). */
export function normalizeVnTaxId(raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, "");
  if (/^\d{10}-\d{3}$/.test(cleaned)) return cleaned;
  if (/^\d{13}$/.test(cleaned)) return `${cleaned.slice(0, 10)}-${cleaned.slice(10)}`;
  return cleaned;
}

/** True for 12-digit personal identification numbers (CCCD), which must never be sent to public lookups. */
export function isPersonalIdNumber(raw: string): boolean {
  return /^\d{12}$/.test(raw.trim().replace(/\s+/g, ""));
}

/** Validate a 10-digit or 10+3 branch Vietnam business MST using the Circular 105/2020 modulo-11 check digit. */
export function isValidVnTaxId(raw: string): boolean {
  const taxId = normalizeVnTaxId(raw);
  if (!/^\d{10}(?:-\d{3})?$/.test(taxId)) return false;
  if (taxId.endsWith("-000")) return false;
  const base = taxId.slice(0, 10);
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += Number(base[i]) * MST_WEIGHTS[i]!;
  const expected = 10 - (sum % 11);
  if (expected === 10) return false;
  return Number(base[9]) === expected;
}

export interface TaxLookupLastKnown {
  legalName?: string;
  address?: string;
  fetchedAt: string;
}

export interface TaxLookupResult {
  status: "ok" | "not_found" | "blocked" | "unavailable";
  taxId: string;
  legalName?: string;
  address?: string;
  reason?: string;
  fetchedAt?: string;
  lastKnown?: TaxLookupLastKnown;
}

export interface TaxLookupOptions {
  kind?: "company" | "person";
  lastKnown?: TaxLookupLastKnown;
  baseUrl?: string;
  httpGet?: HttpGet;
  env?: (name: string) => string | undefined;
  timeoutMs?: number;
  now?: () => string;
}

/**
 * Look up a business tax code (MST).
 * - Never sends a 12-digit personal ID or `kind: "person"` to any external server.
 * - Sends only the MST in the URL path: no cookies, no auth headers, no names.
 * - On network or source failure, returns `status: "unavailable"` with `reason` and preserves `lastKnown`.
 */
export async function lookupTaxId(rawTaxId: string, opts: TaxLookupOptions = {}): Promise<TaxLookupResult> {
  const taxId = normalizeVnTaxId(rawTaxId);
  const keepLast = opts.lastKnown ? { lastKnown: opts.lastKnown } : {};
  if (opts.kind === "person" || isPersonalIdNumber(taxId)) {
    return { status: "blocked", taxId, reason: "personal_id_never_looked_up", ...keepLast };
  }
  if (!isValidVnTaxId(taxId)) {
    return { status: "blocked", taxId, reason: "invalid_tax_id", ...keepLast };
  }
  const base = (opts.baseUrl ?? DEFAULT_MST_LOOKUP_URL).trim();
  if (!base || base === "0") {
    return { status: "unavailable", taxId, reason: "lookup_disabled", ...keepLast };
  }
  const fetched = await safeGetText(`${base.replace(/\/+$/, "")}/${encodeURIComponent(taxId)}`, {
    httpGet: opts.httpGet,
    env: opts.env,
    timeoutMs: opts.timeoutMs,
    maxBytes: MST_MAX_BYTES,
    accept: "application/json",
  });
  if (!fetched.ok) {
    return { status: "unavailable", taxId, reason: fetched.reason, ...keepLast };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(fetched.text);
  } catch {
    return { status: "unavailable", taxId, reason: "invalid_json", ...keepLast };
  }
  const data = (parsed && typeof parsed === "object" ? (parsed as { data?: unknown }).data : undefined) as
    | Record<string, unknown>
    | null
    | undefined;
  if (!data || typeof data !== "object") {
    return { status: "not_found", taxId, reason: "no_record", ...keepLast };
  }
  const legalName = typeof data.name === "string" ? data.name.trim().slice(0, 300) : "";
  const address = typeof data.address === "string" ? data.address.trim().slice(0, 400) : "";
  if (!legalName && !address) {
    return { status: "not_found", taxId, reason: "empty_record", ...keepLast };
  }
  const fetchedAt = (opts.now ?? (() => new Date().toISOString()))();
  return {
    status: "ok",
    taxId,
    ...(legalName ? { legalName } : {}),
    ...(address ? { address } : {}),
    fetchedAt,
  };
}

export interface FxRateRow {
  currency: string;
  buy: string | null;
  transfer: string | null;
  sell: string | null;
  date: string;
  source: string;
}

export interface FxRatesResult {
  status: "ok" | "stale" | "unavailable";
  date?: string;
  updatedAt?: string;
  source: string;
  rates: FxRateRow[];
  reason?: string;
}

function parseVcbNumber(raw: string | undefined): string | null {
  const cleaned = (raw ?? "").trim();
  if (!cleaned || cleaned === "-") return null;
  const normalized = cleaned.replace(/,/g, "");
  if (!/^\d+(?:\.\d{1,4})?$/.test(normalized)) return null;
  const num = Number(normalized);
  if (!Number.isFinite(num) || num <= 0) return null;
  return normalized;
}

function xmlAttr(tag: string, name: string): string | undefined {
  return new RegExp(`\\b${name}="([^"]*)"`).exec(tag)?.[1];
}

/**
 * Parse Vietcombank's `pXML.aspx` feed. Throws on malformed or empty XML so broken pages
 * never overwrite last known rates with zeros.
 */
export function parseVcbXml(xml: string): { date: string; updatedAt: string; source: string; rates: FxRateRow[] } {
  const dt = /<DateTime>\s*(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2}):(\d{2})\s*(AM|PM)\s*<\/DateTime>/i.exec(xml);
  if (!dt) throw new Error("VCB_XML_MISSING_DATETIME");
  const [, mo, d, y, hh, mi, ss, ap] = dt;
  let hour = Number(hh) % 12;
  if (ap!.toUpperCase() === "PM") hour += 12;
  const pad2 = (v: string | number) => String(v).padStart(2, "0");
  const date = `${y}-${pad2(mo!)}-${pad2(d!)}`;
  const updatedAt = `${date}T${pad2(hour)}:${mi}:${ss}+07:00`;
  const source = /<Source>([^<]*)<\/Source>/.exec(xml)?.[1]?.trim() || VCB_FX_SOURCE;
  const rates: FxRateRow[] = [];
  for (const match of xml.matchAll(/<Exrate\b[^>]*\/?>/g)) {
    const tag = match[0];
    const currency = (xmlAttr(tag, "CurrencyCode") ?? "").trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(currency)) continue;
    const buy = parseVcbNumber(xmlAttr(tag, "Buy"));
    const transfer = parseVcbNumber(xmlAttr(tag, "Transfer"));
    const sell = parseVcbNumber(xmlAttr(tag, "Sell"));
    if (buy === null && transfer === null && sell === null) continue;
    rates.push({ currency, buy, transfer, sell, date, source });
  }
  if (!rates.length) throw new Error("VCB_XML_EMPTY_RATES");
  return { date, updatedAt, source, rates };
}

export interface FetchVcbRatesOptions {
  lastKnown?: readonly FxRateRow[];
  url?: string;
  httpGet?: HttpGet;
  env?: (name: string) => string | undefined;
  timeoutMs?: number;
}

/**
 * Fetch Vietcombank daily FX rates through the shared `HttpGet` adapter.
 * On failure or malformed XML, returns `status: "stale"` keeping `lastKnown` with its date
 * (or `status: "unavailable"` when no prior value exists).
 */
export async function fetchVcbRates(opts: FetchVcbRatesOptions = {}): Promise<FxRatesResult> {
  const lastKnown = opts.lastKnown ? [...opts.lastKnown] : [];
  const latestKnownDate = lastKnown.map((r) => r.date).sort().at(-1);
  const fallback = (reason: string): FxRatesResult =>
    lastKnown.length
      ? { status: "stale", ...(latestKnownDate ? { date: latestKnownDate } : {}), source: VCB_FX_SOURCE, rates: lastKnown, reason }
      : { status: "unavailable", source: VCB_FX_SOURCE, rates: [], reason };

  const fetched = await safeGetText(opts.url ?? VCB_FX_XML_URL, {
    httpGet: opts.httpGet,
    env: opts.env,
    timeoutMs: opts.timeoutMs,
    maxBytes: VCB_MAX_BYTES,
    accept: "application/xml, text/xml",
  });
  if (!fetched.ok) return fallback(fetched.reason);

  try {
    const parsed = parseVcbXml(fetched.text);
    return {
      status: "ok",
      date: parsed.date,
      updatedAt: parsed.updatedAt,
      source: parsed.source,
      rates: parsed.rates,
    };
  } catch (err) {
    return fallback(err instanceof Error ? err.message : "invalid_xml");
  }
}
