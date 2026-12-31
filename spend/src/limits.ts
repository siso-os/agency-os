// Import plan windows and reset times from a local limits.json file.
// The stored rows become the page's band. A read older than STALE_LIMITS_MS says so instead of looking fresh.

/** The import name: one machine's seat-limits file, {machine, written_at, seats}. */
export const LIMITS_IMPORT = "seat-limits";
export const LIMIT_WINDOWS = ["five_hour", "seven_day", "fable"] as const;
export type LimitWindow = (typeof LIMIT_WINDOWS)[number];
export const LIMIT_LABEL: Record<LimitWindow, string> = { five_hour: "5 hours", seven_day: "Week", fable: "Week, Fable" };
/** A read older than this is stale: the seat has not run since, or its reads failed. */
export const STALE_LIMITS_MS = 2 * 3_600_000;
/** Where a window turns amber, then red. The seat-limits script warns the agent from WARN_AT too. */
export const WARN_AT = 80;
export const BAD_AT = 95;
export const MAX_SEATS = 20;
const SEAT = /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/;

export type LimitValue = { pct: number | null; resets_at: string | null };
export type SeatLimitRow = Record<LimitWindow, LimitValue> & {
  seat: string;
  machine: string;
  plan: string;
  read_at: string;
  /** Why the seat's newest try failed, when it failed after read_at; "" when it did not. */
  error: string;
  error_at: string | null;
};
export type LimitsFile = { machine: string; at: string | null; seats: SeatLimitRow[]; notes: string[] };

type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw => (v && typeof v === "object" && !Array.isArray(v) ? (v as Raw) : {});
const text = (v: unknown): string => (typeof v === "string" ? v.trim().normalize("NFC") : "");

/** An instant as ISO text with milliseconds, or null. */
function instant(v: unknown): string | null {
  if (typeof v !== "string" || !v.trim()) return null;
  const t = Date.parse(v);
  return Number.isNaN(t) ? null : new Date(t).toISOString();
}

/**
 * A seat-limits file as checked rows, or every problem with it. A seat that has never been read (no read_at) is left
 * out with a note, not refused: its numbers do not exist yet. A window's pct is 0 to 1000 with one decimal, or null
 * when the plan reported none.
 */
export function normaliseLimitsFile(raw: unknown): { ok: true; value: LimitsFile } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  const notes: string[] = [];
  const f = obj(raw);
  const machine = text(f.machine);
  if (!machine) errors.push("machine is missing");
  else if (machine.length > 120) errors.push("machine is longer than 120 characters");
  const list = Array.isArray(f.seats) ? f.seats : null;
  if (!list) errors.push("seats is missing");
  else if (list.length > MAX_SEATS) errors.push(`a file holds at most ${MAX_SEATS} seats; this one has ${list.length}`);
  if (errors.length) return { ok: false, errors };
  const seats: SeatLimitRow[] = [];
  const seen = new Map<string, number>();
  for (const [i, item] of list!.entries()) {
    const n = i + 1;
    const r = obj(item);
    const bad = (why: string) => errors.push(`seat ${n}: ${why}`);
    const seat = text(r.seat);
    if (!SEAT.test(seat)) { bad("seat must be a login name: letters, digits, dot, dash or underscore, at most 80"); continue; }
    if (seen.has(seat)) { bad(`${seat} is already seat ${seen.get(seat)}`); continue; }
    seen.set(seat, n);
    const plan = text(r.plan);
    if (plan.length > 60) { bad("plan is longer than 60 characters"); continue; }
    const read_at = instant(r.read_at);
    if (r.read_at !== undefined && r.read_at !== null && read_at === null) { bad("read_at is not a time"); continue; }
    const windows = {} as Record<LimitWindow, LimitValue>;
    let wrong = "";
    for (const w of LIMIT_WINDOWS) {
      const v = r[w];
      if (v === undefined || v === null) { windows[w] = { pct: null, resets_at: null }; continue; }
      const o = obj(v);
      const pct = o.pct === null || o.pct === undefined ? null : typeof o.pct === "number" && Number.isFinite(o.pct) && o.pct >= 0 && o.pct <= 1000 ? Math.round(o.pct * 10) / 10 : NaN;
      if (Number.isNaN(pct)) { wrong = `${w}.pct must be a number from 0 to 1000, or null`; break; }
      const resets_at = instant(o.resets_at);
      if (o.resets_at !== undefined && o.resets_at !== null && resets_at === null) { wrong = `${w}.resets_at is not a time`; break; }
      windows[w] = { pct, resets_at };
    }
    if (wrong) { bad(wrong); continue; }
    const e = obj(r.error);
    const error_at = instant(e.at);
    const reason = text(e.reason).slice(0, 200);
    if (read_at === null) {
      notes.push(`${seat} has not been read yet${reason ? ` (${reason})` : ""}, so it is left out`);
      continue;
    }
    const failedLater = !!reason && error_at !== null && Date.parse(error_at) > Date.parse(read_at);
    seats.push({ seat, machine, plan, read_at, ...windows, error: failedLater ? reason : "", error_at: failedLater ? error_at : null });
  }
  if (errors.length) return { ok: false, errors: errors.length > 20 ? [...errors.slice(0, 20), `and ${errors.length - 20} more`] : errors };
  return { ok: true, value: { machine, at: instant(f.written_at ?? f.at), seats, notes } };
}

/** Two rows hold the same reading (machine, plan, read time, windows, failure). */
export const limitText = (r: SeatLimitRow) =>
  [r.machine, r.plan, r.read_at, ...LIMIT_WINDOWS.flatMap((w) => [r[w].pct ?? "", r[w].resets_at ?? ""]), r.error, r.error_at ?? ""].map(String).join("\u0000");

// ---------- the view ----------

export type LimitTone = "ok" | "warn" | "bad" | "idle";
export type LimitBar = LimitValue & {
  window: LimitWindow;
  label: string;
  tone: LimitTone;
  /** The window reset after the read, so its % is no longer true. */
  reset_since: boolean;
};
export type SeatLimitView = {
  seat: string;
  plan: string;
  machine: string;
  read_at: string;
  /** Whole minutes since the read. */
  age_min: number;
  /** The read is older than STALE_LIMITS_MS. */
  stale: boolean;
  error: string | null;
  bars: LimitBar[];
  /** The highest % of the three that is still true (no reset since), or null. */
  worst: number | null;
};
export type LimitsView = {
  /** When this view was built: ages, staleness and "reset since" are as of then. */
  at: string;
  seats: SeatLimitView[];
  /** The seats whose read is stale. */
  stale: string[];
  stale_after_min: number;
  warn_at: number;
  bad_at: number;
};

export const toneOf = (pct: number | null): LimitTone => (pct === null ? "idle" : pct >= BAD_AT ? "bad" : pct >= WARN_AT ? "warn" : "ok");

export function buildLimits(rows: SeatLimitRow[], now: Date): LimitsView {
  const at = now.getTime();
  const seats = [...rows].sort((a, b) => a.seat.localeCompare(b.seat)).map((r): SeatLimitView => {
    const age = Math.max(0, at - Date.parse(r.read_at));
    const bars = LIMIT_WINDOWS.map((w): LimitBar => {
      const v = r[w];
      const reset_since = v.pct !== null && v.resets_at !== null && Date.parse(v.resets_at) <= at;
      return { window: w, label: LIMIT_LABEL[w], pct: v.pct, resets_at: v.resets_at, reset_since, tone: reset_since ? "idle" : toneOf(v.pct) };
    });
    const live = bars.filter((b) => b.pct !== null && !b.reset_since).map((b) => b.pct!);
    return {
      seat: r.seat, plan: r.plan, machine: r.machine, read_at: r.read_at, age_min: Math.floor(age / 60_000),
      stale: age > STALE_LIMITS_MS, error: r.error || null, bars, worst: live.length ? Math.max(...live) : null,
    };
  });
  return { at: now.toISOString(), seats, stale: seats.filter((s) => s.stale).map((s) => s.seat), stale_after_min: STALE_LIMITS_MS / 60_000, warn_at: WARN_AT, bad_at: BAD_AT };
}

/** An instant rounded to the nearest minute (the endpoint answers 12:59:59.635 for a 13:00 reset). */
const minute = (iso: string) => new Date(Math.round(Date.parse(iso) / 60_000) * 60_000);
const fmt = (d: Date, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...o }).format(d);
const hhmm = (d: Date) => fmt(d, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/** A reset in UTC, short: "Tue 13:00" within six days of now, else "23 Nov 13:00". */
export function resetShort(iso: string, now: Date): string {
  const d = minute(iso);
  return d.getTime() - now.getTime() < 6 * 86_400_000 ? `${fmt(d, { weekday: "short" })} ${hhmm(d)}` : `${fmt(d, { day: "numeric", month: "short" })} ${hhmm(d)}`;
}

/** A reset in UTC, whole: "Tue 17 Nov 13:00 UTC". */
export const resetLong = (iso: string) => {
  const d = minute(iso);
  return `${fmt(d, { weekday: "short" })} ${fmt(d, { day: "numeric", month: "short" })} ${hhmm(d)} UTC`;
};

/** "just now", "12 min ago", "3 h ago", "2 days ago". */
export function agoLabel(minutes: number): string {
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 48 * 60) return `${Math.floor(minutes / 60)} h ago`;
  return `${Math.floor(minutes / 1440)} days ago`;
}
