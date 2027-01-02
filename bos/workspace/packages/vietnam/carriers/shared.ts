// Shared carrier adapter types, SSRF-safe host validation, input guards, and JSON request helper
// matching Agency OS `deliver/carriers/adapter.ts`.
import { timingSafeEqual } from "node:crypto";

export type ParcelState = "made" | "taken" | "out" | "over" | "back" | "off";

export interface Spot {
  name: string;
  phone?: string;
  place: string;
  /** Carrier-specific ward/district code. */
  code?: string;
  city?: string;
  state?: string;
  zip?: string;
  country?: string;
}

export interface Ask {
  number: string;
  to: Spot;
  from: Spot;
  cod: number;
  worth: number;
  currency: string;
  grams: number;
  size?: [number, number, number];
  theyPay?: boolean;
  note?: string;
  lines: { words: string; count: number }[];
}

export interface Price {
  cents: number;
  currency: string;
  by?: string;
}

export interface Made {
  code: string;
  fee?: number;
  by?: string;
  id?: string;
  label?: string;
}

export interface Heard {
  code: string;
  to?: ParcelState;
  said: string;
  on?: string;
  why?: string;
}

export interface Adapter {
  price(ask: Ask): Promise<Price>;
  make(ask: Ask): Promise<Made>;
  find(number: string): Promise<Made | undefined>;
  cancel(id: string): Promise<void>;
  ask(id: string): Promise<Heard>;
}

export type Post = (
  url: string,
  init: { method: "GET" | "POST"; headers: Record<string, string>; body?: string; signal: AbortSignal },
) => Promise<Pick<Response, "ok" | "status" | "text">>;

export class Refused extends Error {
  readonly status: number;
  constructor(words: string, status = 0) {
    super(words);
    this.name = "Refused";
    this.status = status;
  }
}

export class Unsure extends Error {
  constructor(words?: string) {
    super(words);
    this.name = "Unsure";
  }
}

export interface CarrierHostPolicy {
  readonly allowedHosts: readonly string[];
  /** Opt-in ONLY for offline local HTTP test servers (127.0.0.1 / localhost / [::1]). Defaults to false. */
  readonly allowLoopback?: boolean;
}

const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);
const IPV4_LITERAL = /^\d{1,3}(?:\.\d{1,3}){3}$/;
const NUMERIC_OR_HEX_HOST = /^(?:0x[0-9a-f]+|\d+)$/i;

function isPrivateOrNonPublicHost(hostname: string): boolean {
  const bare = hostname.startsWith("[") && hostname.endsWith("]") ? hostname.slice(1, -1) : hostname;
  if (LOOPBACK_HOSTS.has(bare)) return true;
  if (NUMERIC_OR_HEX_HOST.test(bare)) return true;
  if (bare.includes(":")) return true; // Any raw IPv6 literal (link-local fe80::, ULA fc00::/fd00::, v4-mapped ::ffff:, etc.)
  if (IPV4_LITERAL.test(bare)) {
    const parts = bare.split(".").map(Number);
    if (parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true; // Cloud metadata / link-local
    if (a === 172 && b! >= 16 && b! <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b! >= 64 && b! <= 127) return true; // CGNAT
    return true; // All raw IPv4 literals are refused for carrier APIs
  }
  return false;
}

/**
 * Fail-closed SSRF validator for carrier API base URLs.
 * Enforces HTTPS + exact allowlisted carrier hostnames (no userinfo, no query/hash, no non-443 ports,
 * no raw IP/metadata/RFC1918 hosts). Loopback is refused unless `allowLoopback: true` is explicitly set.
 */
export function assertCarrierBaseUrl(rawUrl: string, policy: CarrierHostPolicy): string {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) {
    throw new Refused("Carrier base URL is required");
  }
  const trimmed = rawUrl.trim();
  if (/[\u0000-\u001f\u007f\s]/.test(trimmed)) {
    throw new Refused("Carrier base URL contains illegal characters");
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Refused(`Invalid carrier base URL: ${trimmed}`);
  }
  if (parsed.username || parsed.password) {
    throw new Refused("Carrier base URL must not contain embedded credentials");
  }
  if (parsed.search || parsed.hash) {
    throw new Refused("Carrier base URL must not contain query parameters or fragments");
  }
  const host = parsed.hostname.toLowerCase().replace(/\.$/, "");
  if (!host) throw new Refused("Carrier base URL is missing a hostname");

  const isLoopback = LOOPBACK_HOSTS.has(host) || LOOPBACK_HOSTS.has(`[${host}]`);
  if (isLoopback) {
    if (!policy.allowLoopback) {
      throw new Refused(`Carrier host ${host} is blocked (loopback not allowed)`);
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      throw new Refused(`Unsupported protocol ${parsed.protocol} for loopback carrier host`);
    }
    return trimmed.replace(/\/+$/, "");
  }

  if (parsed.protocol !== "https:") {
    throw new Refused(`Carrier base URL must use HTTPS (got ${parsed.protocol})`);
  }
  if (parsed.port && parsed.port !== "443") {
    throw new Refused(`Carrier base URL must use default HTTPS port 443 (got ${parsed.port})`);
  }
  if (isPrivateOrNonPublicHost(host)) {
    throw new Refused(`Carrier host ${host} is blocked by SSRF policy`);
  }
  const allowSet = new Set(policy.allowedHosts.map((h) => h.toLowerCase()));
  if (!allowSet.has(host)) {
    throw new Refused(`Carrier host ${host} is not in the allowlist`);
  }
  return trimmed.replace(/\/+$/, "");
}

/** Validate carrier request inputs fail-closed before touching the network (whole integer VND COD/worth, positive weight). */
export function assertValidCarrierAsk(one: Ask, requiredCurrency?: string): void {
  if (!one || typeof one !== "object") throw new Refused("Carrier shipment request is required");
  if (typeof one.number !== "string" || !one.number.trim()) throw new Refused("Shipment reference number is required");
  if (requiredCurrency && one.currency !== requiredCurrency) {
    throw new Refused(`Carrier requires ${requiredCurrency} currency (got ${String(one.currency)})`);
  }
  if (typeof one.cod !== "number" || !Number.isSafeInteger(one.cod) || one.cod < 0) {
    throw new Refused("Invalid COD amount: expected a non-negative integer");
  }
  if (typeof one.worth !== "number" || !Number.isSafeInteger(one.worth) || one.worth < 0) {
    throw new Refused("Invalid declared worth: expected a non-negative integer");
  }
  if (typeof one.grams !== "number" || !Number.isFinite(one.grams) || one.grams <= 0) {
    throw new Refused("Invalid parcel weight: grams must be a positive finite number");
  }
  if (!Array.isArray(one.lines) || one.lines.length === 0) {
    throw new Refused("Shipment request must include at least one item line");
  }
  for (const line of one.lines) {
    if (!line || typeof line.words !== "string" || !line.words.trim() || !Number.isSafeInteger(line.count) || line.count <= 0) {
      throw new Refused("Shipment item lines must have a name and positive integer count");
    }
  }
}

/** Parse and validate a non-negative whole-VND fee returned by a carrier API (rejects floats, negatives, NaN, booleans). */
export function parseCarrierFeeVnd(raw: unknown, label: string): number {
  if (typeof raw === "boolean" || raw === null || raw === undefined || raw === "") {
    throw new Refused(`${label}: missing fee amount`);
  }
  const value = typeof raw === "number" ? raw : typeof raw === "string" && /^\d+$/.test(raw.trim()) ? Number(raw.trim()) : Number.NaN;
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Refused(`${label}: invalid whole-VND fee (${String(raw)})`);
  }
  return value;
}

const WAIT_MS = 15_000;

export async function askCarrierRaw(
  post: Post,
  url: string,
  {
    method = "POST",
    headers,
    body,
    does,
  }: { method?: "GET" | "POST"; headers: Record<string, string>; body?: unknown; does?: boolean },
): Promise<unknown> {
  let got: Awaited<ReturnType<Post>>;
  let text: string;
  try {
    got = await post(url, {
      method,
      headers: {
        accept: "application/json",
        ...(body === undefined ? {} : { "content-type": "application/json" }),
        ...headers,
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(WAIT_MS),
    });
    text = await got.text();
  } catch {
    const words = `${new URL(url).host} did not answer`;
    throw does ? new Unsure(words) : new Refused(words);
  }
  let parsed: unknown;
  try {
    parsed = text ? JSON.parse(text) : {};
  } catch {
    parsed = undefined;
  }
  const obj =
    parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : undefined;
  if (!got.ok) {
    if (does && got.status >= 500) throw new Unsure(`${got.status}`);
    const message =
      (typeof obj?.message === "string" && obj.message) ||
      (typeof obj?.error === "string" && obj.error) ||
      `${got.status}`;
    throw new Refused(message.slice(0, 300), got.status);
  }
  if (parsed === undefined || parsed === null || typeof parsed !== "object") {
    if (does) throw new Unsure("no readable answer");
    throw new Refused("no readable answer", got.status);
  }
  return parsed;
}

export async function askCarrier(
  post: Post,
  url: string,
  init: { method?: "GET" | "POST"; headers: Record<string, string>; body?: unknown; does?: boolean },
): Promise<Record<string, unknown>> {
  const parsed = await askCarrierRaw(post, url, init);
  if (Array.isArray(parsed)) {
    if (init.does) throw new Unsure("no readable answer");
    throw new Refused("no readable answer");
  }
  return parsed as Record<string, unknown>;
}

/** Parse ISO, Unix s/ms, "YYYY-MM-DD HH:mm:ss" (VN) or "dd/MM/yyyy HH:mm:ss" (VN) to YYYY-MM-DD. */
export function dayOf(value: unknown): string | undefined {
  if (value == null || value === "") return undefined;
  if (typeof value === "number" && Number.isFinite(value)) {
    return new Date(value < 1e12 ? value * 1000 : value).toISOString().slice(0, 10);
  }
  const text = String(value).trim();
  if (/^\d{9,13}$/.test(text)) return dayOf(Number(text));
  const iso = /^(\d{4}-\d{2}-\d{2})(?:$|[T ])/.exec(text);
  if (iso) return iso[1];
  const vn = /^(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(text);
  if (vn) {
    const [, dd, mm, yyyy, hh = "07", mi = "00", ss = "00"] = vn;
    return new Date(Date.UTC(Number(yyyy), Number(mm) - 1, Number(dd), Number(hh) - 7, Number(mi), Number(ss)))
      .toISOString()
      .slice(0, 10);
  }
  const parsed = Date.parse(text);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString().slice(0, 10) : undefined;
}

export function splitCode(code = ""): [string, string | undefined] {
  const idx = code.indexOf(":");
  if (idx < 0) return [code.trim(), undefined];
  return [code.slice(0, idx).trim(), code.slice(idx + 1).trim() || undefined];
}

export function constantTimeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}
