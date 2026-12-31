// Shared carrier adapter types and JSON request helper matching Agency OS `deliver/carriers/adapter.ts`.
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
    this.status = status;
  }
}

export class Unsure extends Error {}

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
