// Waste hours, with no database in sight: a feed's file becomes checked rows, and the stored sums become the page's
// lines. A row is one UTC hour of one usage key's plan tokens for one "who": an owner thread, what started a run that
// has no owner thread, or a partner house's one total (no key, no who, no waste split: its seats are counted in its
// own house). Money is millionths of a dollar at list price, the ledger's own precision, so every sum is exact.
//
// The four kinds of waste are the token ledger's own (agents/harness/tokens/ledger.py): one call can count in two.
import { checkClient, type SpendSettings } from "./settings.ts";

/** The import name: token-ledger's hour rows, summed per hour, key and who by a feed. */
export const WASTE_IMPORT = "token-ledger-hours";
export const WASTE_SOURCE = "token-ledger";
export const WASTE_KINDS = ["big", "opsub", "fetch", "cold"] as const;
export type WasteKind = (typeof WASTE_KINDS)[number];
export const WHO_KINDS = ["thread", "run", "house"] as const;
export type WhoKind = (typeof WHO_KINDS)[number];
export const MAX_WASTE_ROWS = 20_000;
/** A file covers at most this many days (the ledger's hour file holds two). */
export const MAX_WASTE_DAYS = 40;
const HOUR = 3_600_000;
const MAX_MICRO = 10n ** 18n;
/** How long ago the ledger's last read may be, in the current month, before the page says the feed has stopped. */
export const STALE_AFTER_MS = 3 * HOUR;

export const WASTE_LABEL: Record<WasteKind, { label: string; what: string }> = {
  big: { label: "Long contexts", what: "Cache reads past 100k tokens of context, on every call. Compacting at 100k saves it." },
  opsub: { label: "Sub-agents on Opus or Fable", what: "Helper work that a Haiku does for a fraction of the price." },
  fetch: { label: "Opus or Fable only reading", what: "Three or more read-only calls in a row: a Haiku's or a script's job." },
  cold: { label: "Cold restarts", what: "A whole context written again after the cache expired." },
};

export type WasteRow = {
  client: string; machine: string; hour: string; key: string; kind: WhoKind; who: string; calls: number;
  value_micro: string; big_micro: string; cold_micro: string; fetch_micro: string; opsub_micro: string;
};
export type WasteFile = { machine: string; at: string | null; from: string; to: string; rows: WasteRow[] };

type Raw = Record<string, unknown>;
const text = (v: unknown): string => (typeof v === "string" ? v.trim().normalize("NFC") : typeof v === "number" || typeof v === "bigint" ? String(v) : "");

/** An instant as ISO text, or null. */
function instant(v: unknown): number | null {
  if (typeof v !== "string" || !v.trim()) return null;
  const t = Date.parse(v);
  return Number.isNaN(t) ? null : t;
}

/** A whole non-negative number (a JSON number or its digits) as text, or null. */
function whole(v: unknown, max: bigint): string | null {
  if (v === undefined || v === null || v === "") return "0";
  const s = typeof v === "number" ? (Number.isSafeInteger(v) ? String(v) : "") : typeof v === "bigint" ? String(v) : typeof v === "string" ? v.trim() : "";
  if (!/^\d+$/.test(s)) return null;
  const n = BigInt(s);
  return n <= max ? String(n) : null;
}

export const hourKey = (ms: number) => new Date(ms).toISOString();

/**
 * A feed's file ({machine, at, from, to, rows}) as checked rows, or every problem with it. `from` and `to` are the
 * instants the ledger read between; each row's hour is a whole UTC hour inside them. Rows name their client by the
 * block's list (blank allowed); a partner house's row names no key, no who and no waste.
 */
export function normaliseWasteFile(raw: unknown, settings: Pick<SpendSettings, "clients">): { ok: true; value: WasteFile } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  const f = (raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {}) as Raw;
  const machine = text(f.machine);
  if (!machine) errors.push("machine is missing");
  else if (machine.length > 120) errors.push("machine is longer than 120 characters");
  const from = instant(f.from);
  const to = instant(f.to);
  if (from === null) errors.push("from is missing or not a time");
  if (to === null) errors.push("to is missing or not a time");
  if (from !== null && to !== null) {
    if (to < from) errors.push("to is before from");
    else if (to - from > MAX_WASTE_DAYS * 24 * HOUR) errors.push(`a file covers at most ${MAX_WASTE_DAYS} days`);
  }
  const list = Array.isArray(f.rows) ? f.rows : null;
  if (!list) errors.push("rows is missing");
  else if (list.length > MAX_WASTE_ROWS) errors.push(`a file holds at most ${MAX_WASTE_ROWS} rows; this one has ${list.length}`);
  if (errors.length) return { ok: false, errors };
  const first = Math.floor(from! / HOUR) * HOUR;
  const rows: WasteRow[] = [];
  const seen = new Map<string, number>();
  for (const [i, item] of list!.entries()) {
    const n = i + 1;
    const r = (item && typeof item === "object" && !Array.isArray(item) ? item : {}) as Raw;
    const bad = (why: string) => errors.push(`row ${n}: ${why}`);
    const at = instant(r.hour);
    if (at === null || at % HOUR !== 0) { bad("hour is not a whole UTC hour"); continue; }
    if (at < first || at > to!) { bad(`hour ${hourKey(at)} is outside the file's from and to`); continue; }
    const kind = text(r.kind) as WhoKind;
    if (!(WHO_KINDS as readonly string[]).includes(kind)) { bad(`kind must be one of ${WHO_KINDS.join(", ")}`); continue; }
    const key = text(r.key);
    const who = text(r.who);
    if (key.length > 200) { bad("key is longer than 200 characters"); continue; }
    if (who.length > 300) { bad("who is longer than 300 characters"); continue; }
    const client = checkClient(settings, r.client);
    if (!client.ok) { bad(client.error); continue; }
    const calls = whole(r.calls, 2_147_483_647n);
    const micro = ["usd_micro", "big_micro", "cold_micro", "fetch_micro", "opsub_micro"].map((k) => whole(r[k], MAX_MICRO));
    if (calls === null || micro.some((m) => m === null)) { bad("calls and the *_micro sums must be whole numbers, 0 or more"); continue; }
    const [value_micro, big_micro, cold_micro, fetch_micro, opsub_micro] = micro as string[];
    if (kind === "house" && (key || who || [big_micro, cold_micro, fetch_micro, opsub_micro].some((m) => m !== "0"))) {
      bad("a house row is one total: no key, no who and no waste");
      continue;
    }
    const id = `${hourKey(at)}|${client.value}|${key}|${kind}|${who}`;
    if (seen.has(id)) { bad(`the same hour, client, key, kind and who is already row ${seen.get(id)}`); continue; }
    seen.set(id, n);
    rows.push({ client: client.value, machine, hour: hourKey(at), key, kind, who, calls: Number(calls), value_micro: value_micro!, big_micro: big_micro!, cold_micro: cold_micro!, fetch_micro: fetch_micro!, opsub_micro: opsub_micro! });
  }
  if (errors.length) return { ok: false, errors: errors.length > 20 ? [...errors.slice(0, 20), `and ${errors.length - 20} more`] : errors };
  return { ok: true, value: { machine, at: instant(f.at) === null ? null : new Date(instant(f.at)!).toISOString(), from: new Date(from!).toISOString(), to: new Date(to!).toISOString(), rows } };
}

/** A row as one line of text, for telling whether a stored hour equals a file's. */
export const rowText = (r: Pick<WasteRow, "client" | "key" | "kind" | "who" | "calls" | "value_micro" | "big_micro" | "cold_micro" | "fetch_micro" | "opsub_micro">) =>
  [r.client, r.key, r.kind, r.who, r.calls, r.value_micro, r.big_micro, r.cold_micro, r.fetch_micro, r.opsub_micro].map(String).join("\u0000");

// ---------- the view ----------

/** The stored sums for a range, per client, kind, who and key (what store.month reads). */
export type WasteSum = {
  client: string; kind: WhoKind; who: string; key: string; calls: string;
  value_micro: string; big_micro: string; cold_micro: string; fetch_micro: string; opsub_micro: string;
};
/**
 * The hours held for a range (the first and last hour's starts, how many, from which machines) and, when the imports
 * kept it (0003_waste_read.sql), what the ledger read in the range: the earliest start and latest end of its reads.
 */
export type WasteSpan = { first: string | null; last: string | null; hours: number; machines: string[]; read_from?: string | null; read_to?: string | null };

export type Dollars = { micro: string; cents: string };
export type WasteWho = Dollars & { who: string; kind: "thread" | "run"; keys: string[]; share: number };
export type WasteLine = Dollars & { kind: WasteKind; label: string; what: string; share: number; who: WasteWho[] };
export type WasteView = {
  /**
   * The range the lines cover: from where the ledger's reading began to where it ended (both inside the month), how
   * many hours held use, from which machines. Hours imported with no read kept fall back to whole hours: the first
   * hour's start, the last hour's end.
   */
  span: { from: string | null; to: string | null; hours: number; machines: string[] };
  /** This ledger's own seats in those hours (every row but a house's), at list price. */
  own: Dollars & { calls: number };
  /** Every kind of waste, biggest first. */
  lines: WasteLine[];
  /** The two biggest kinds that hold any waste. */
  top: WasteLine[];
  /** Runs with no owner thread: what they cost, and what started them. */
  no_owner: (Dollars & { share: number; calls: number; starters: Array<Dollars & { who: string; calls: number; share: number }> }) | null;
  /** A partner house's one total each, in the same hours, apart from the shares above. */
  houses: Array<Dollars & { client: string; calls: number }>;
  /** In the current month, the range ended (the ledger's last read) more than STALE_AFTER_MS ago. */
  stale: boolean;
};

/** Millionths of a dollar to cents, rounded half up. */
export const centsOf = (micro: bigint) => (micro + 5_000n) / 10_000n;
const dollars = (micro: bigint): Dollars => ({ micro: String(micro), cents: String(centsOf(micro)) });
/** A part of a whole as a percentage with one decimal, rounded half up (0 when the whole is 0). */
export const shareOf = (part: bigint, total: bigint) => (total > 0n ? Number((part * 1000n * 2n + total) / (total * 2n)) / 10 : 0);

export function buildWaste(input: { sums: WasteSum[]; span: WasteSpan; now: Date; current: boolean }): WasteView {
  const own = input.sums.filter((s) => s.kind !== "house");
  const ownMicro = own.reduce((t, s) => t + BigInt(s.value_micro), 0n);
  const ownCalls = own.reduce((t, s) => t + Number(s.calls), 0);

  const lines: WasteLine[] = WASTE_KINDS.map((kind) => {
    const field = `${kind}_micro` as const;
    const by = new Map<string, { who: string; kind: "thread" | "run"; keys: Set<string>; micro: bigint }>();
    let total = 0n;
    for (const s of own) {
      const m = BigInt(s[field]);
      if (m === 0n) continue;
      total += m;
      const id = `${s.kind}\u0000${s.who}`;
      const w = by.get(id) ?? { who: s.who, kind: s.kind as "thread" | "run", keys: new Set<string>(), micro: 0n };
      w.micro += m;
      if (s.key) w.keys.add(s.key);
      by.set(id, w);
    }
    const who = [...by.values()]
      .sort((a, b) => (b.micro > a.micro ? 1 : b.micro < a.micro ? -1 : a.who.localeCompare(b.who)))
      .map((w) => ({ who: w.who, kind: w.kind, keys: [...w.keys].sort(), ...dollars(w.micro), share: shareOf(w.micro, total) }));
    return { kind, ...WASTE_LABEL[kind], ...dollars(total), share: shareOf(total, ownMicro), who };
  }).sort((a, b) => (BigInt(b.micro) > BigInt(a.micro) ? 1 : BigInt(b.micro) < BigInt(a.micro) ? -1 : 0));

  const runs = own.filter((s) => s.kind === "run");
  let no_owner: WasteView["no_owner"] = null;
  if (runs.length) {
    const by = new Map<string, { micro: bigint; calls: number }>();
    let micro = 0n;
    let calls = 0;
    for (const s of runs) {
      const m = BigInt(s.value_micro);
      micro += m;
      calls += Number(s.calls);
      const w = by.get(s.who) ?? { micro: 0n, calls: 0 };
      w.micro += m;
      w.calls += Number(s.calls);
      by.set(s.who, w);
    }
    const starters = [...by.entries()]
      .sort(([an, a], [bn, b]) => (b.micro > a.micro ? 1 : b.micro < a.micro ? -1 : an.localeCompare(bn)))
      .map(([who, w]) => ({ who, ...dollars(w.micro), calls: w.calls, share: shareOf(w.micro, micro) }));
    no_owner = { ...dollars(micro), share: shareOf(micro, ownMicro), calls, starters };
  }

  const houseBy = new Map<string, { micro: bigint; calls: number }>();
  for (const s of input.sums.filter((x) => x.kind === "house")) {
    const h = houseBy.get(s.client) ?? { micro: 0n, calls: 0 };
    h.micro += BigInt(s.value_micro);
    h.calls += Number(s.calls);
    houseBy.set(s.client, h);
  }
  const houses = [...houseBy.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([client, h]) => ({ client, ...dollars(h.micro), calls: h.calls }));

  // The range is what the ledger read, not the whole hours held: rows keep whole hours, so the last one held (18:00)
  // ended the range at 19:00 while the ledger had read to 18:08. A read that started inside or before the first hour
  // held begins it; one that ended at or after the last hour's start ends it. Otherwise (hours imported before reads
  // were kept) the hour's own edge stands.
  const { first, last, hours, machines } = input.span;
  const readFrom = input.span.read_from ? Date.parse(input.span.read_from) : null;
  const readTo = input.span.read_to ? Date.parse(input.span.read_to) : null;
  const firstAt = first === null ? null : Date.parse(first);
  const lastAt = last === null ? null : Date.parse(last);
  const from = firstAt === null ? null : hourKey(readFrom !== null && readFrom < firstAt + HOUR ? readFrom : firstAt);
  const to = lastAt === null ? null : hourKey(readTo !== null && readTo >= lastAt ? readTo : lastAt + HOUR);
  const stale = input.current && to !== null && input.now.getTime() - Date.parse(to) > STALE_AFTER_MS;
  return {
    span: { from, to, hours, machines: [...machines].sort() },
    own: { ...dollars(ownMicro), calls: ownCalls },
    lines,
    top: lines.filter((l) => BigInt(l.micro) > 0n).slice(0, 2),
    no_owner,
    houses,
    stale,
  };
}

/** "13 Nov 17:00" or "15 Nov 18:08" in UTC, the hour rows' own clock. */
export function hourLabel(iso: string): string {
  const d = new Date(iso);
  const day = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", day: "numeric", month: "short" }).format(d);
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);
  return `${day} ${time}`;
}
