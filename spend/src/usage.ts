// Usage per day and client, as GET /usage shows it, with no database: the query's checks (a bounded range of days,
// an optional client, an optional per-model breakdown) and the fold of the ledger's per-model sums into days and
// totals. Tokens and value are what the usage days say: plan-seat tokens are worth value_minor at list price (billed
// false), gateway API money is billed. Sums are whole numbers as text, added with BigInt.
import { addDays, daysBetween, isDate } from "./dates.ts";

/** The longest range one request may ask for, in days (both ends counted). */
export const MAX_USAGE_DAYS = 366;

export type UsageQuery = { from: string; to: string; client: string | null; by: "day" | "model" };

export type UsageMeasures = {
  tokens_in: string; tokens_out: string; tokens_cache_read: string; tokens_cache_write: string; requests: string; value_minor: string;
};
/** One sum from the ledger: a day, client, billed, currency, provider and model. */
export type UsageModelSum = { day: string; client: string; billed: boolean; currency: string; provider: string; model: string } & UsageMeasures;
export type UsageModelLine = { provider: string; model: string } & UsageMeasures;
export type UsageDayLine = { day: string; client: string; billed: boolean; currency: string } & UsageMeasures & { models?: UsageModelLine[] };
export type UsageTotal = { client: string; billed: boolean; currency: string; days: number } & UsageMeasures;
export type UsageView = UsageQuery & { time_zone: string; days: UsageDayLine[]; totals: UsageTotal[] };

const MEASURES = ["tokens_in", "tokens_out", "tokens_cache_read", "tokens_cache_write", "requests", "value_minor"] as const;

/**
 * The query a request names, or the reason it cannot be answered. `to` defaults to today and `from` to the first
 * day of `to`'s month, so no dates means this month so far. A blank client is every client.
 */
export function usageQuery(q: { from?: string; to?: string; client?: string; by?: string }, today: string): { ok: true; value: UsageQuery } | { ok: false; error: string } {
  const given = (v: string | undefined) => (v === undefined || v.trim() === "" ? undefined : v.trim());
  const toText = given(q.to);
  const fromText = given(q.from);
  for (const [name, v] of [["from", fromText], ["to", toText]] as const)
    if (v !== undefined && (!isDate(v) || v < "2000-01-01" || v > "2100-12-31")) return { ok: false, error: `${name} must be a day, YYYY-MM-DD` };
  const to = toText ?? today;
  const from = fromText ?? `${to.slice(0, 7)}-01`;
  if (from > to) return { ok: false, error: "from is after to" };
  if (daysBetween(from, to) + 1 > MAX_USAGE_DAYS) return { ok: false, error: `a range may hold at most ${MAX_USAGE_DAYS} days; ask from ${from} to ${addDays(from, MAX_USAGE_DAYS - 1)} at most` };
  const clientText = given(q.client)?.normalize("NFC");
  if (clientText !== undefined && clientText.length > 200) return { ok: false, error: "client is longer than 200 characters" };
  const byText = given(q.by)?.toLowerCase() ?? "day";
  if (byText !== "day" && byText !== "model") return { ok: false, error: "by must be day or model" };
  return { ok: true, value: { from, to, client: clientText ?? null, by: byText } };
}

const zero = (): UsageMeasures => ({ tokens_in: "0", tokens_out: "0", tokens_cache_read: "0", tokens_cache_write: "0", requests: "0", value_minor: "0" });
function add(into: UsageMeasures, from: UsageMeasures): void {
  for (const f of MEASURES) into[f] = String(BigInt(into[f]) + BigInt(from[f]));
}
const measuresOf = (s: UsageMeasures): UsageMeasures => Object.fromEntries(MEASURES.map((f) => [f, String(BigInt(s[f]))])) as UsageMeasures;

/**
 * The days and totals of a range from the ledger's per-model sums. One day line per day, client, billed and currency
 * (value in one currency is never added to another's); oldest day first. With by=model each day line lists its models,
 * most valuable first. Totals are per client, billed and currency over the range, with the days that had usage.
 */
export function buildUsage(query: UsageQuery, timeZone: string, sums: UsageModelSum[]): UsageView {
  const days = new Map<string, UsageDayLine>();
  const totals = new Map<string, UsageTotal & { seen: Set<string> }>();
  for (const s of sums) {
    const dk = [s.day, s.client, s.billed, s.currency].join("\u0000");
    let d = days.get(dk);
    if (!d) {
      d = { day: s.day, client: s.client, billed: s.billed, currency: s.currency, ...zero(), ...(query.by === "model" ? { models: [] } : {}) };
      days.set(dk, d);
    }
    add(d, s);
    d.models?.push({ provider: s.provider, model: s.model, ...measuresOf(s) });
    const tk = [s.client, s.billed, s.currency].join("\u0000");
    let t = totals.get(tk);
    if (!t) {
      t = { client: s.client, billed: s.billed, currency: s.currency, days: 0, ...zero(), seen: new Set() };
      totals.set(tk, t);
    }
    add(t, s);
    t.seen.add(s.day);
  }
  const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  const byValue = (a: UsageMeasures, b: UsageMeasures) => { const x = BigInt(a.value_minor), y = BigInt(b.value_minor); return x > y ? -1 : x < y ? 1 : 0; };
  const dayLines = [...days.values()].sort((a, b) => cmp(a.day, b.day) || cmp(a.client, b.client) || Number(a.billed) - Number(b.billed) || cmp(a.currency, b.currency));
  for (const d of dayLines) d.models?.sort((a, b) => byValue(a, b) || cmp(a.provider, b.provider) || cmp(a.model, b.model));
  const totalLines = [...totals.values()]
    .map(({ seen, ...t }) => ({ ...t, days: seen.size }))
    .sort((a, b) => cmp(a.client, b.client) || Number(a.billed) - Number(b.billed) || cmp(a.currency, b.currency));
  return { ...query, time_zone: timeZone, days: dayLines, totals: totalLines };
}
