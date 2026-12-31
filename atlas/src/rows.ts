// The Atlas's one record format, checked and grouped. Pure: no I/O and no clock. Lifted from the Projects Hub's run
// view (apps/projects/lib/ledger.mjs: KINDS, entry, plainText, cutAt, afterSentence, sentence, the day
// and clock helpers, and the grouping in buildDay), with no wall: in a house's own Atlas every record is its own.
//
//   { at, day, owner, ownerName, kind, text, detail, links, goal }
//
//   at        ISO time, or null when the record has a day but no time of day
//   day       YYYY-MM-DD in the house's zone, always set
//   owner     an id for who did it, or null
//   ownerName their name, or null
//   kind      merged (a merged pull request) | landed (a status or log line) | said (the client's or the founder's own
//             words: the why) | report (an agent's own report line: a self-report)
//   text      one sentence in the record's own words
//   detail    the whole record
//   links     [{ label, url }], https only
//   goal      the goal id it serves ("1.2"), or null

export const KINDS = ["merged", "landed", "said", "report"] as const;
export type Kind = (typeof KINDS)[number];
export type Link = { label: string; url: string };
export type Row = {
  at: string | null;
  day: string;
  owner: string | null;
  ownerName: string | null;
  kind: Kind;
  text: string;
  detail: string | null;
  links: Link[];
  goal: string | null;
};

/** Why a row was left out. One reason a row: the first rule it breaks, in this order. */
export const LEFT_OUT = {
  not_a_row: "not a row (not a JSON object)",
  no_day: "no readable day",
  unknown_kind: "an unknown kind",
  no_text: "no text",
} as const;
export type LeftOutReason = keyof typeof LEFT_OUT;
export type LeftOut = { file: string; index: number; reason: LeftOutReason; why: string; day: string | null; kind: string | null };

/** What a house's rows came to: the rows drawn (newest first), the rows left out with why, and the repeats drawn once. */
export type RowSet = { rows: Row[]; leftOut: LeftOut[]; duplicates: number; read: number };

/** The name a group takes when its rows name nobody. Worded as a fact about the record, as "Time not recorded" is:
 * a heading that opens with "No" reads as an empty state. */
export const NO_OWNER = "Owner not recorded";

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const text = (v: unknown): string | null => {
  if (typeof v === "number" && Number.isFinite(v)) return String(v);
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t ? t : null;
};
const realDay = (y: number, m: number, d: number) => {
  const x = new Date(Date.UTC(y, m - 1, d));
  return x.getUTCFullYear() === y && x.getUTCMonth() === m - 1 && x.getUTCDate() === d;
};
/** A real calendar day written YYYY-MM-DD. */
export function isDay(v: unknown): v is string {
  if (typeof v !== "string") return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  return !!m && realDay(+m[1]!, +m[2]!, +m[3]!);
}
/** An https link, as the browser will read it; anything else is dropped. */
export function safeUrl(v: unknown): string | null {
  if (typeof v !== "string") return null;
  try {
    const u = new URL(v.trim());
    return u.protocol === "https:" ? u.href : null;
  } catch {
    return null;
  }
}
/** An ISO time ("2026-11-14T09:30:00Z", or with an offset) as an instant, else null. */
function instant(v: unknown): string | null {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v.trim())) return null;
  const d = new Date(v.trim());
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}
const short = (v: unknown) => (typeof v === "string" ? v.slice(0, 60) : v === undefined || v === null ? null : String(v).slice(0, 60));

/**
 * One raw row as the contract has it, or why it is left out. `at` that is not an ISO time is read as no time (the row
 * keeps its day); a link that is not https, or has no label, is dropped and the row kept.
 */
export function checkRow(raw: unknown): { ok: true; row: Row } | { ok: false; reason: LeftOutReason } {
  if (!isObject(raw)) return { ok: false, reason: "not_a_row" };
  if (!isDay(raw.day)) return { ok: false, reason: "no_day" };
  if (typeof raw.kind !== "string" || !(KINDS as readonly string[]).includes(raw.kind)) return { ok: false, reason: "unknown_kind" };
  const words = typeof raw.text === "string" ? raw.text.trim() : "";
  if (!words) return { ok: false, reason: "no_text" };
  const links: Link[] = [];
  for (const l of Array.isArray(raw.links) ? raw.links : []) {
    if (!isObject(l)) continue;
    const url = safeUrl(l.url);
    const label = text(l.label);
    if (url && label) links.push({ label, url });
  }
  const detail = typeof raw.detail === "string" && raw.detail.trim() ? raw.detail.replace(/\s+$/, "") : null;
  return {
    ok: true,
    row: {
      at: instant(raw.at),
      day: raw.day,
      owner: text(raw.owner),
      ownerName: text(raw.ownerName),
      kind: raw.kind as Kind,
      text: words,
      detail,
      links,
      goal: text(raw.goal),
    },
  };
}

const sameKey = (r: Row) => [r.kind, r.at ?? "", r.day, r.owner ?? "", r.text].join("\u0000");
/** Newest first: by day, then by time; a row with no time sits after the timed rows of its day. */
export const newestFirst = (a: Row, b: Row) => (a.day !== b.day ? (a.day < b.day ? 1 : -1) : a.at === b.at ? 0 : a.at === null ? 1 : b.at === null ? -1 : a.at < b.at ? 1 : -1);

/**
 * Every file's rows into one set: each row checked, the same row twice (same kind, at, day, owner and text) drawn
 * once, and what was left out counted with its file, its place in the file and why.
 */
export function rowSet(files: Array<{ file: string; rows: unknown[] }>): RowSet {
  const seen = new Set<string>();
  const rows: Row[] = [];
  const leftOut: LeftOut[] = [];
  let duplicates = 0;
  let read = 0;
  for (const f of files) {
    f.rows.forEach((raw, index) => {
      read++;
      const r = checkRow(raw);
      if (!r.ok) {
        const o = isObject(raw) ? raw : {};
        leftOut.push({ file: f.file, index, reason: r.reason, why: LEFT_OUT[r.reason], day: short(o.day), kind: short(o.kind) });
        return;
      }
      const key = sameKey(r.row);
      if (seen.has(key)) {
        duplicates++;
        return;
      }
      seen.add(key);
      rows.push(r.row);
    });
  }
  // A stable sort: rows with the same day and time keep their file order.
  rows.sort(newestFirst);
  return { rows, leftOut, duplicates, read };
}

/** How many rows were left out for each reason, most first. */
export function leftOutCounts(leftOut: LeftOut[]): Array<{ reason: LeftOutReason; why: string; n: number }> {
  const n = new Map<LeftOutReason, number>();
  for (const l of leftOut) n.set(l.reason, (n.get(l.reason) ?? 0) + 1);
  return [...n].map(([reason, count]) => ({ reason, why: LEFT_OUT[reason], n: count })).sort((a, b) => b.n - a.n);
}

// ---- words: the record's own, never written here -----------------------------------------------------------------
/** Markdown marks, links and list markers dropped; spaces folded. The words stay the record's own. */
export function plainText(s: unknown): string {
  return String(s ?? "")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/<(https?:\/\/[^>\s]+)>/g, "$1")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/(\*\*|__)(.+?)\1/g, "$2")
    .replace(/^\s*(?:#+|>|[-*+]|\d+[.)])\s+/, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Cut at a word near `max` characters, with an ellipsis that says it was cut. */
export function cutAt(s: string, max = 200): string {
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), max - 40)).trimEnd().replace(/[,;:·—–-]+$/, "")}…`;
}

const ABBR = /(?:^|[\s(])(?:e\.g|i\.e|etc|vs|cf|incl|approx|no|U\.S|[A-Za-z])\.$/i;
/** The first sentence of a record, in its own words, cut at a word. */
export function sentence(s: unknown, max = 200): string {
  const flat = plainText(s);
  let end = flat.length;
  for (const m of flat.matchAll(/[.!?](?=\s|$)/g)) {
    const upto = flat.slice(0, m.index + 1);
    if (m[0] === "." && ABBR.test(upto)) continue;
    const next = flat.slice(m.index + 1).trimStart();
    if (next && !/^["“‘'(\[A-Z0-9]/.test(next)) continue;
    end = m.index + 1;
    break;
  }
  return cutAt(flat.slice(0, end).trim(), max);
}

/**
 * What a record says after its one sentence, in its own words (markdown kept), so an opened record never says the
 * sentence twice. `cut` is true when the sentence was cut mid-way. Null when the sentence is not near the record's
 * start; the page then shows the whole record.
 */
export function afterSentence(said: string, detail: string | null): { rest: string; cut: boolean } | null {
  const t = String(said ?? "").replace(/…$/, "");
  const d = String(detail ?? "");
  if (!t || !d) return null;
  for (const m of d.matchAll(/\S+/g)) {
    const end = m.index + m[0].length;
    const flat = plainText(d.slice(0, end));
    if (flat.includes(t)) return { rest: d.slice(end).replace(/^[*_`]+/, "").trim(), cut: String(said).endsWith("…") };
    if (flat.length > t.length + 400) return null;
  }
  return null;
}

/** The row's one sentence for its summary line (the first sentence of its text, cut at a word). */
export const summaryOf = (r: Row, max = 220) => sentence(r.text, max) || cutAt(plainText(r.text), max);

/**
 * What an opened row shows after its summary: the rest of its detail (or of its text, when it has no detail), or the
 * whole detail when the summary is not at its start; "" when the summary already said it all.
 */
export function openedOf(r: Row, summary = summaryOf(r)): string {
  const source = r.detail ?? r.text;
  if (plainText(source) === summary) return "";
  const after = afterSentence(summary, source);
  if (!after) return source;
  return after.rest ? `${after.cut ? "…" : ""}${after.rest}` : "";
}

// ---- time, in the house's zone (Intl only) ---------------------------------------------------------------------------
export const dayIn = (tz: string, at: string | number | Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(at));
export const hourIn = (tz: string, at: string) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", hourCycle: "h23" }).format(new Date(at));
export const clockIn = (tz: string, at: string | number | Date) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(at));
export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
/** Whole days from a to b (b later is positive). */
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);
/** True when the zone is one this runtime knows. */
export function knownZone(tz: unknown): boolean {
  if (typeof tz !== "string" || !tz.trim()) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

// ---- one day: hour by hour, owner by owner ---------------------------------------------------------------------------
export type OwnerGroup = { key: string; owner: string | null; ownerName: string; goal: string | null; rows: Row[] };
export type HourGroup = { hour: string; rows: number; owners: number; groups: OwnerGroup[] };
export type KindCounts = Record<Kind, number> & { rows: number };
export type DayGroups = {
  day: string;
  timeZone: string;
  hours: HourGroup[];
  /** The day's rows with no time of day, in their own groups. */
  noTime: OwnerGroup[];
  counts: KindCounts;
  /** Everyone named on the day's rows. */
  owners: number;
};

const ownerWords = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
export const ownerKey = (r: Pick<Row, "owner" | "ownerName">) => (r.owner ? `id:${r.owner}` : r.ownerName ? `name:${ownerWords(r.ownerName)}` : "none");

export function countKinds(rows: Row[]): KindCounts {
  const c: KindCounts = { merged: 0, landed: 0, said: 0, report: 0, rows: rows.length };
  for (const r of rows) c[r.kind]++;
  return c;
}

/** Rows into one group per owner: each group's rows newest first, the group with the newest row first. */
function byOwner(rows: Row[]): OwnerGroup[] {
  const groups = new Map<string, OwnerGroup>();
  for (const r of rows) {
    const key = ownerKey(r);
    let g = groups.get(key);
    if (!g) {
      g = { key, owner: r.owner, ownerName: r.ownerName ?? r.owner ?? NO_OWNER, goal: null, rows: [] };
      groups.set(key, g);
    }
    if (g.ownerName === g.owner && r.ownerName) g.ownerName = r.ownerName;
    g.goal ??= r.goal;
    g.rows.push(r);
  }
  for (const g of groups.values()) g.rows.sort(newestFirst);
  return [...groups.values()].sort((a, b) => newestFirst(a.rows[0]!, b.rows[0]!));
}

/** Everything one day's run page draws: the hours that have a row (newest first), each by owner; the rows with no time. */
export function groupDay(all: Row[], day: string, timeZone: string): DayGroups {
  const mine = all.filter((r) => r.day === day);
  const timed = mine.filter((r) => r.at !== null);
  const untimed = mine.filter((r) => r.at === null);
  const hours = new Map<string, Row[]>();
  for (const r of timed) {
    const h = hourIn(timeZone, r.at!);
    if (!hours.has(h)) hours.set(h, []);
    hours.get(h)!.push(r);
  }
  const hourList = [...hours].sort(([a], [b]) => (a < b ? 1 : -1)).map(([hour, rows]) => {
    const groups = byOwner(rows);
    return { hour, rows: rows.length, owners: groups.filter((g) => g.key !== "none").length, groups };
  });
  return {
    day,
    timeZone,
    hours: hourList,
    noTime: untimed.length ? byOwner(untimed) : [],
    counts: countKinds(mine),
    owners: new Set(mine.map(ownerKey).filter((k) => k !== "none")).size,
  };
}
