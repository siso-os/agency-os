// The cost feed: Paperclip's own cost ledger → the spend block's usage days (source "paperclip"), so Paperclip's
// costs show on /b/spend once. One row per day, agent, provider, biller, billing type and model. A plan run is worth
// its list price, never money spent (billed false); only metered API money, credits and overage are billed.
// Left out, so nothing is counted twice: the bridge's runs (biller t3-bridge, already in the seat's transcripts that
// token-ledger feeds to spend) and a proof's synthetic events (provider blocks-proof; siso-proof on rows stored before the rename). Runs when asked, never on a timer.
import { BRIDGE_BILLER } from "./bridge.ts";

export type AgentModelRow = {
  agentId: string | null;
  agentName: string | null;
  provider: string;
  biller: string | null;
  billingType: string;
  model: string;
  eventCount: number;
  costCents: number;
  costCentsExact?: string;
  inputTokens: number;
  cachedInputTokens: number;
  outputTokens: number;
};

export const SPEND_SOURCE = "paperclip";
const BILLED_TYPES = new Set(["metered_api", "credits", "subscription_overage"]);

/** Why a row is left out, or null when it goes to spend. */
export function skipReason(r: AgentModelRow): string | null {
  if (r.biller === BRIDGE_BILLER) return "a bridge run: its seat's transcript is already counted (token-ledger)";
  if (r.provider.startsWith("blocks-proof") || r.provider.startsWith("siso-proof")) return "a proof's synthetic cost";
  if (!r.eventCount) return "no events";
  return null;
}

/** Whole cents from Paperclip's exact cents ("12.3456789"), half up. */
export function minorOf(r: AgentModelRow): string {
  const exact = r.costCentsExact ?? String(r.costCents ?? 0);
  const n = Number(exact);
  return String(Number.isFinite(n) && n > 0 ? Math.round(n) : 0);
}

/** One day's rows as the spend block's usage_day rows. */
export function usageDays(day: string, rows: AgentModelRow[], client: string): { rows: Record<string, unknown>[]; skipped: Array<{ row: string; why: string }> } {
  const out: Record<string, unknown>[] = [];
  const skipped: Array<{ row: string; why: string }> = [];
  for (const r of rows) {
    const label = `${day} ${r.agentName ?? r.agentId ?? "?"} ${r.provider}/${r.model} ${r.billingType}`;
    const why = skipReason(r);
    if (why) {
      skipped.push({ row: label, why });
      continue;
    }
    const agent = r.agentName || r.agentId || "unknown";
    out.push({
      source: SPEND_SOURCE,
      source_id: [day, r.agentId ?? "", r.provider, r.biller ?? "", r.billingType, r.model].join("|"),
      day,
      key: `paperclip:${agent}`,
      provider: r.provider,
      model: r.model,
      tokens_in: String(r.inputTokens ?? 0),
      tokens_out: String(r.outputTokens ?? 0),
      tokens_cache_read: String(r.cachedInputTokens ?? 0),
      tokens_cache_write: "0",
      requests: String(r.eventCount),
      value_minor: minorOf(r),
      currency: "USD",
      billed: BILLED_TYPES.has(r.billingType) ? "true" : "false",
      client,
      note: `Paperclip agent ${agent}, ${r.billingType}`,
    });
  }
  return { rows: out, skipped };
}

/** The UTC instant a local day starts in a time zone. */
export function dayStart(day: string, timeZone: string): Date {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  let t = Date.UTC(y, m - 1, d);
  // Two passes settle the zone's offset on that day (including a DST change at midnight).
  for (let i = 0; i < 2; i++) {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat("en-GB", { timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" })
        .formatToParts(new Date(t))
        .map((p) => [p.type, p.value]),
    );
    const local = Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day), Number(parts.hour), Number(parts.minute), Number(parts.second));
    t += Date.UTC(y, m - 1, d) - local;
  }
  return new Date(t);
}

/** Today in a time zone, then the days before it: the last `count` days, newest last. */
export function lastDays(count: number, timeZone: string, now = new Date()): string[] {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  const [y, m, d] = today.split("-").map(Number) as [number, number, number];
  const days: string[] = [];
  for (let i = count - 1; i >= 0; i--) days.push(new Date(Date.UTC(y, m - 1, d - i)).toISOString().slice(0, 10));
  return days;
}

/** The day's [from, to] for Paperclip's cost routes (both ends inclusive there). */
export function dayRange(day: string, timeZone: string): { from: string; to: string } {
  const from = dayStart(day, timeZone);
  const next = new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)) + 1)).toISOString().slice(0, 10);
  return { from: from.toISOString(), to: new Date(dayStart(next, timeZone).getTime() - 1).toISOString() };
}
