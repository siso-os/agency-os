// The tracking parts of the house page (src/track-page.ts draws them): where the work is now, what comes next and
// later, the branches not on main and the status checks. A view on the block's own contract (README.md). Pure: the reader (src/read.ts) hands in each file's parsed JSON, the goal tree hands in the rest.
//
// Three files the house's feeder writes beside atlas.json, each optional:
//   now.json       { at, lanes, threads, paperclip }   lanes: rows { state, name, text } (a fleet file's lines);
//                                                      threads: rows { title, state, at }, with total and byState;
//                                                      paperclip: rows { login, runs, byStatus, cost: [{ currency, amount }] }
//   branches.json  { at, github, mirror }              rows { name, sha, ahead, behind, date, subject, pr }
//   checks.json    { at, gatus, prod }                 gatus: rows { group, name, ok, at, status }; prod: { exit, lines }
// Each part is { state: "ok", rows } (prod: lines), { state: "unreadable", why }, or { state: "not_yet" }. A row of the
// wrong shape is left out and counted. Nothing here writes a word of its own: every text is a line of a file.
import type { FileState } from "./read.ts";
import type { GoalTree } from "./goals.ts";

export type Part<T> = { state: "ok"; rows: T[]; leftOut: number } | { state: "unreadable"; why: string } | { state: "not_yet" };
export type Lane = { state: string; name: string; text: string };
export type Thread = { title: string; state: string; at: string | null };
export type Login = { login: string; runs: number; byStatus: Array<[string, number]>; cost: Array<{ currency: string; amount: string }> };
export type Branch = { name: string; sha: string; ahead: number | null; behind: number | null; date: string | null; subject: string | null; pr: number | null };
export type Endpoint = { group: string; name: string; ok: boolean; at: string | null; status: number | null };
export type Now = { at: string | null; lanes: Part<Lane>; threads: Part<Thread>; threadTotal: number | null; threadStates: Array<[string, number]>; paperclip: Part<Login> };
export type Branches = { at: string | null; github: Part<Branch>; mirror: Part<Branch> };
export type Checks = { at: string | null; gatus: Part<Endpoint>; prod: Part<string> & { exit?: number } };
export type TrackFile<T> = { file: FileState; value: T | null };
export type Track = { now: TrackFile<Now>; branches: TrackFile<Branches>; checks: TrackFile<Checks> };

const MAX = 400;
const text = (v: unknown, n = MAX): string | null => (typeof v === "string" && v.trim() ? v.trim().slice(0, n) : null);
const count = (v: unknown): number | null => (typeof v === "number" && Number.isInteger(v) && v >= 0 ? v : null);
const time = (v: unknown): string | null => (typeof v === "string" && !Number.isNaN(Date.parse(v)) ? v : null);
const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const pairs = (v: unknown): Array<[string, number]> =>
  Object.entries(obj(v) ?? {}).flatMap(([k, n]) => (count(n) === null ? [] : [[k.slice(0, 40), n as number] as [string, number]]));

/** A part of a file: its rows, each made by `row` (null leaves it out), or its own state. */
function part<T>(v: unknown, row: (r: Record<string, unknown>) => T | null, key = "rows"): Part<T> {
  const o = obj(v);
  if (!o) return { state: "unreadable", why: "it is missing from the file" };
  if (o.state === "not_yet") return { state: "not_yet" };
  if (o.state !== "ok") return { state: "unreadable", why: text(o.why, 200) ?? "the feeder could not read it" };
  const list = Array.isArray(o[key]) ? (o[key] as unknown[]) : [];
  const rows = list.map((r) => (obj(r) ? row(obj(r)!) : null));
  return { state: "ok", rows: rows.filter((r): r is T => r !== null), leftOut: rows.filter((r) => r === null).length };
}

const lane = (r: Record<string, unknown>): Lane | null => {
  const name = text(r.name, 80);
  return name ? { state: text(r.state, 40) ?? "", name, text: text(r.text) ?? "" } : null;
};
const thread = (r: Record<string, unknown>): Thread | null => {
  const title = text(r.title, 160);
  return title ? { title, state: text(r.state, 40) ?? "", at: time(r.at) } : null;
};
const login = (r: Record<string, unknown>): Login | null => {
  const name = text(r.login, 80);
  const runs = count(r.runs);
  if (!name || runs === null) return null;
  const cost = Array.isArray(r.cost) ? r.cost.flatMap((c) => {
    const o = obj(c);
    const currency = text(o?.currency, 8);
    const amount = typeof o?.amount === "string" && /^\d+(\.\d+)?$/.test(o.amount) ? o.amount : null;
    return currency && amount ? [{ currency, amount }] : [];
  }) : [];
  return { login: name, runs, byStatus: pairs(r.byStatus), cost };
};
const branch = (r: Record<string, unknown>): Branch | null => {
  const name = text(r.name, 200);
  const sha = typeof r.sha === "string" && /^[0-9a-f]{7,40}$/.test(r.sha) ? r.sha.slice(0, 12) : null;
  if (!name || !sha) return null;
  const pr = count(r.pr);
  return { name, sha, ahead: count(r.ahead), behind: count(r.behind), date: time(r.date), subject: text(r.subject, 200), pr: pr && pr > 0 ? pr : null };
};
const endpoint = (r: Record<string, unknown>): Endpoint | null => {
  const name = text(r.name, 120);
  return name && typeof r.ok === "boolean" ? { group: text(r.group, 120) ?? "", name, ok: r.ok, at: time(r.at), status: count(r.status) } : null;
};

export function nowFile(v: unknown): Now {
  const o = obj(v) ?? {};
  const t = obj(o.threads);
  return { at: time(o.at), lanes: part(o.lanes, lane), threads: part(o.threads, thread), threadTotal: count(t?.total), threadStates: pairs(t?.byState), paperclip: part(o.paperclip, login) };
}
export function branchesFile(v: unknown): Branches {
  const o = obj(v) ?? {};
  return { at: time(o.at), github: part(o.github, branch), mirror: part(o.mirror, branch) };
}
export function checksFile(v: unknown): Checks {
  const o = obj(v) ?? {};
  const p = obj(o.prod);
  const exit = count(p?.exit);
  const prod: Checks["prod"] = p?.state === "ok"
    ? { state: "ok", rows: (Array.isArray(p.lines) ? p.lines : []).flatMap((l) => (typeof l === "string" && l.trim() ? [l.trimEnd().slice(0, MAX)] : [])), leftOut: 0, ...(exit === null ? {} : { exit }) }
    : part<string>(o.prod, () => null);
  return { at: time(o.at), gatus: part(o.gatus, endpoint), prod };
}

// ---- from GOALS.md ----------------------------------------------------------------------------------------------------------
export type Next = { by: string | null; items: Array<{ n: string; text: string; share: string | null }> };
/** The build order, from GOALS.md's line that starts "Build order": "Build order (who, when): 1. a, 40%; 2. b, 25%." */
export function nextOf(tree: GoalTree | null): Next | null {
  const intro = tree?.intro.join(" ") ?? "";
  const m = intro.match(/Build order(?:\s*\(([^)]*)\))?:\s*(.+?%)\.(?:\s|$)/);
  if (!m) return null;
  const items = m[2]!.split(/;\s*(?=\d+\.\s)/).flatMap((part) => {
    const x = part.trim().match(/^(\d+)\.\s+(.+?)(?:,\s*(\d+%))?$/);
    return x ? [{ n: x[1]!, text: x[2]!, share: x[3] ?? null }] : [];
  });
  return items.length ? { by: m[1]?.trim() || null, items } : null;
}

export type LaterItem = { id: string; title: string; who: string | null; lines: string[] };
/** GOALS.md's Later section: the project named "Later", each goal with who it waits on and its own lines (why, on what). */
export function laterOf(tree: GoalTree | null): { name: string; why: string | null; items: LaterItem[] } | null {
  const p = tree?.projects.find((x) => /^later\b/i.test(x.name));
  if (!p) return null;
  return { name: p.tagline ? `${p.name}: ${p.tagline}` : p.name, why: p.why, items: p.goals.map((g) => ({ id: g.id, title: g.title, who: g.note ?? (g.inherited ? p.owner : g.owner), lines: g.subs.map((s) => s.text) })) };
}

/** A branch to flag: older than a day and with no pull request. */
export const DAY_MS = 24 * 60 * 60 * 1000;
export const flagged = (b: Branch, now: number) => b.pr === null && b.date !== null && now - Date.parse(b.date) > DAY_MS;
