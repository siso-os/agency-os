// Tokens, from the spend block's usage answer (GET /api/b/spend/usage, or a house's usage.json in the same shape), as
// one total per day. Pure. Tokens and requests add up across lines; money never does across currencies, and billed
// API money (billed: true) stays apart from what plan-seat tokens were worth at list price (billed: false). Whole
// numbers are added as BigInt and kept as text.

import { CURRENCY, displayMoney } from "@siso-blocks/host";

export type Money = { currency: string; minor: string };
export type TokenMeasures = {
  tokens_in: string;
  tokens_out: string;
  tokens_cache_read: string;
  tokens_cache_write: string;
  requests: string;
};
export type TokenDay = TokenMeasures & {
  day: string;
  /** Every token of the day: in, out, cache read and cache write. */
  tokens: string;
  /** Billed API money, one figure per currency. */
  billed: Money[];
  /** What plan-seat tokens were worth at list price, one figure per currency (never money out). */
  worth: Money[];
};
export type TokenTotal = TokenMeasures & { tokens: string; billed: Money[]; worth: Money[]; days: number };

const MEASURES = ["tokens_in", "tokens_out", "tokens_cache_read", "tokens_cache_write", "requests"] as const;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

const whole = (v: unknown): bigint | null => {
  if (typeof v === "number" && Number.isSafeInteger(v) && v >= 0) return BigInt(v);
  if (typeof v === "string" && /^\d{1,30}$/.test(v.trim())) return BigInt(v.trim());
  if (v === undefined || v === null) return 0n;
  return null;
};
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

function addMoney(list: Money[], currency: string, minor: bigint): void {
  const m = list.find((x) => x.currency === currency);
  if (m) m.minor = String(BigInt(m.minor) + minor);
  else list.push({ currency, minor: String(minor) });
}
const byCurrency = (a: Money, b: Money) => (a.currency < b.currency ? -1 : a.currency > b.currency ? 1 : 0);

export type UsageRead = { ok: true; days: TokenDay[]; lines: number; skipped: number } | { ok: false; why: string };

/**
 * The usage answer as days, oldest first. It takes the API's own `{ data: { days } }`, or `{ days }` as usage.json
 * holds it. `client`, when set, keeps only that client's lines (the API has done so already when asked with client=).
 * A line that is not a usage line (no day, a measure that is not a whole number, no currency) is skipped and counted.
 */
export function usageDays(answer: unknown, { client = null }: { client?: string | null } = {}): UsageRead {
  const body = isObject(answer) && isObject(answer.data) ? answer.data : answer;
  if (!isObject(body) || !Array.isArray(body.days)) return { ok: false, why: "it has no days list" };
  const days = new Map<string, { m: Record<(typeof MEASURES)[number], bigint>; billed: Money[]; worth: Money[] }>();
  let skipped = 0;
  let lines = 0;
  for (const line of body.days) {
    if (!isObject(line) || typeof line.day !== "string" || !DAY.test(line.day)) {
      skipped++;
      continue;
    }
    if (client !== null && String(line.client ?? "") !== client) continue;
    const measures = MEASURES.map((k) => whole(line[k]));
    const value = whole(line.value_minor);
    const currency = typeof line.currency === "string" ? line.currency.trim().toUpperCase() : "";
    if (measures.some((v) => v === null) || value === null || (value > 0n && !CURRENCY.test(currency))) {
      skipped++;
      continue;
    }
    lines++;
    let d = days.get(line.day);
    if (!d) {
      d = { m: { tokens_in: 0n, tokens_out: 0n, tokens_cache_read: 0n, tokens_cache_write: 0n, requests: 0n }, billed: [], worth: [] };
      days.set(line.day, d);
    }
    MEASURES.forEach((k, i) => (d.m[k] += measures[i]!));
    if (value > 0n) addMoney(line.billed === true ? d.billed : d.worth, currency, value);
  }
  const out: TokenDay[] = [...days]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([day, d]) => ({
      day,
      tokens_in: String(d.m.tokens_in),
      tokens_out: String(d.m.tokens_out),
      tokens_cache_read: String(d.m.tokens_cache_read),
      tokens_cache_write: String(d.m.tokens_cache_write),
      requests: String(d.m.requests),
      tokens: String(d.m.tokens_in + d.m.tokens_out + d.m.tokens_cache_read + d.m.tokens_cache_write),
      billed: d.billed.sort(byCurrency),
      worth: d.worth.sort(byCurrency),
    }));
  return { ok: true, days: out, lines, skipped };
}

/** The days from `from` to `to` (both counted) added up: tokens and requests summed, money per currency and kind. */
export function sumDays(days: TokenDay[], from: string, to: string): TokenTotal {
  const t = { tokens_in: 0n, tokens_out: 0n, tokens_cache_read: 0n, tokens_cache_write: 0n, requests: 0n, tokens: 0n };
  const billed: Money[] = [];
  const worth: Money[] = [];
  let n = 0;
  for (const d of days) {
    if (d.day < from || d.day > to) continue;
    n++;
    for (const k of MEASURES) t[k] += BigInt(d[k]);
    t.tokens += BigInt(d.tokens);
    for (const m of d.billed) addMoney(billed, m.currency, BigInt(m.minor));
    for (const m of d.worth) addMoney(worth, m.currency, BigInt(m.minor));
  }
  return {
    tokens_in: String(t.tokens_in), tokens_out: String(t.tokens_out), tokens_cache_read: String(t.tokens_cache_read),
    tokens_cache_write: String(t.tokens_cache_write), requests: String(t.requests), tokens: String(t.tokens),
    billed: billed.sort(byCurrency), worth: worth.sort(byCurrency), days: n,
  };
}

// ---- words for numbers ------------------------------------------------------------------------------------------------
/** "$4.23", "£150", "€0.40": a whole amount without its pence, as the spend block shows money. */
export const moneyText = (m: Money): string => displayMoney(m.minor, m.currency);
/** "$4.23 + €1.10": figures in different currencies side by side, never added. */
export const moneyList = (list: Money[]) => list.map(moneyText).join(" + ");

/** 339,205,858 → "339M"; 2,632,781 → "2.6M"; 81,000 → "81K". */
export function tokenText(n: string | number | bigint): string {
  const v = Number(n);
  if (v >= 1e9) return `${(v / 1e9).toFixed(v >= 1e10 ? 0 : 1)}B`;
  if (v >= 1e6) return `${(v / 1e6).toFixed(v >= 1e8 ? 0 : 1)}M`;
  if (v >= 1e3) return `${Math.round(v / 1e3)}K`;
  return String(v);
}
const fmt = new Intl.NumberFormat("en-GB");
/** The exact counts behind a token figure, for its title. */
export const tokenTitle = (t: TokenMeasures & { tokens: string }) =>
  `${fmt.format(Number(t.tokens))} tokens: in ${fmt.format(Number(t.tokens_in))}, out ${fmt.format(Number(t.tokens_out))}, cache read ${fmt.format(Number(t.tokens_cache_read))}, cache write ${fmt.format(Number(t.tokens_cache_write))}; ${fmt.format(Number(t.requests))} requests`;

/** What the tokens came to, said apart: "$1.13 billed · $21.50 plan worth"; "" when there is no money figure. */
export function valueText(t: { billed: Money[]; worth: Money[] }): string {
  return [t.billed.length ? `${moneyList(t.billed)} billed` : "", t.worth.length ? `${moneyList(t.worth)} plan worth` : ""].filter(Boolean).join(" · ");
}
