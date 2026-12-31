// What a page draws, from a house's files and its tokens. Pure: the day "today" is passed in. Every sentence here is
// the house's own (a row's text or detail, a line of GOALS.md); what this module adds is counts and page chrome (the
// notes that say what state a file is in).
import { goalTitles, treeCounts, type Goal, type Project, type Sub } from "./goals.ts";
import type { FileState, House } from "./read.ts";
import { laterOf, nextOf } from "./track.ts";
import type { TrackView } from "./track-page.ts";
import { addDays, countKinds, daysBetween, groupDay, leftOutCounts, type DayGroups, type KindCounts, type Row } from "./rows.ts";
import { sumDays, type TokenDay, type TokenTotal } from "./usage.ts";

/** The tokens a page has to draw: read (from the spend block or usage.json), none on record, or not read. */
export type Tokens =
  | { state: "ok"; source: "spend" | "file"; days: TokenDay[] }
  | { state: "none" }
  | { state: "not_read"; status: number | null; why: string };

/** Tokens as the house's own usage.json has them: for the static build, and for a box with no spend block. */
export function fileTokens(house: House): Tokens {
  return house.usage.file.state === "ok" ? { state: "ok", source: "file", days: house.usage.days } : { state: "none" };
}

/** A day with tokens on it: any token, request or money figure. */
const active = (d: TokenDay) => d.tokens !== "0" || d.requests !== "0" || d.billed.length > 0 || d.worth.length > 0;
const tokenDays = (t: Tokens) => (t.state === "ok" ? t.days.filter(active) : []);

/** The longest stretch of days the Atlas draws: the newest 366. */
export const MAX_DAYS = 366;
export type DayRange = { first: string; last: string };

/** From the first day with a record or tokens up to today (or a later day a record names), at most 366 days. */
export function dayRange(rows: Row[], tokens: Tokens, today: string): DayRange {
  const days = [...rows.map((r) => r.day), ...tokenDays(tokens).map((d) => d.day)];
  let first = today;
  let last = today;
  for (const d of days) {
    if (d < first) first = d;
    if (d > last) last = d;
  }
  if (daysBetween(first, last) + 1 > MAX_DAYS) first = addDays(last, -(MAX_DAYS - 1));
  return { first, last };
}

/** The newest day with a record, else today: what /run shows. */
export const newestDay = (rows: Row[], today: string) => rows[0]?.day ?? today;

/** The day before and the day after, when they are in the range. */
export function sideDays(day: string, range: DayRange): { prev: string | null; next: string | null } {
  const prev = addDays(day, -1);
  const next = addDays(day, 1);
  return { prev: prev >= range.first && prev <= range.last ? prev : null, next: next >= range.first && next <= range.last ? next : null };
}

// ---- notes: the state each file is in, said once ------------------------------------------------------------------------
export type Note = { tone: "bad" | "warn" | "info"; icon: string; lead: string; text: string };

const fileWhy = (f: FileState) => ("why" in f ? f.why : f.state);
const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-GB")} ${n === 1 ? one : many}`;

/** Every state worth saying on a page, worst first. `api` adds where the left-out rows are listed. */
export function notesOf(house: House, tokens: Tokens, { api = false }: { api?: boolean } = {}): Note[] {
  const out: Note[] = [];
  const f = house.folder;
  if (f.state === "unset") {
    out.push({ tone: "bad", icon: "octagon-alert", lead: "No Atlas folder is set.", text: "Set ATLAS_DIR to the folder the house keeps (atlas.json, GOALS.md, records.json), or BOX_ROOT to read <BOX_ROOT>/atlas." });
    return out;
  }
  if (f.state === "missing") {
    out.push({ tone: "bad", icon: "octagon-alert", lead: "The Atlas folder is not there.", text: `Nothing is drawn until the folder “${f.name}” exists and holds the house's files.` });
    return out;
  }
  if (f.state === "unreadable") {
    out.push({ tone: "bad", icon: "octagon-alert", lead: "The Atlas folder could not be read.", text: `“${f.name}”: ${f.why}.` });
    return out;
  }
  if (tokens.state === "not_read") out.push({ tone: "bad", icon: "circle-alert", lead: "Tokens not read.", text: `${tokens.why}. No number here is estimated.` });
  const c = house.config;
  if (c.file.state !== "ok" && c.file.state !== "missing")
    out.push({ tone: "warn", icon: "circle-alert", lead: "atlas.json could not be read.", text: `${cap(fileWhy(c.file))}; the page uses the name Atlas and UTC.` });
  if (c.zoneUnknown) out.push({ tone: "warn", icon: "clock", lead: `atlas.json names the zone “${c.zoneUnknown}”, which this server does not know.`, text: "Days and times are in UTC." });
  for (const r of house.records.files)
    if (r.state.state !== "ok") out.push({ tone: "warn", icon: "circle-alert", lead: `${r.file} could not be read.`, text: `${cap(fileWhy(r.state))}; its rows are not drawn.` });
  const left = house.records.set.leftOut;
  if (left.length) {
    const why = leftOutCounts(left).map((x) => `${x.n} ${x.why}`).join(", ");
    out.push({ tone: "warn", icon: "circle-alert", lead: `${plural(left.length, "row")} left out.`, text: `${cap(why)}.${api ? " GET /api/b/atlas/day lists each with its file, its place and why." : ""}` });
  }
  if (!house.records.found) out.push({ tone: "info", icon: "inbox", lead: "No records yet.", text: "The folder has no records.json or records/*.json, so no day has a record." });
  if (house.goals.file.state !== "ok" && house.goals.file.state !== "missing")
    out.push({ tone: "warn", icon: "circle-alert", lead: "GOALS.md could not be read.", text: `${cap(fileWhy(house.goals.file))}; no goals are drawn.` });
  if (tokens.state !== "ok" || tokens.source === "file") {
    const u = house.usage;
    if (u.file.state !== "ok" && u.file.state !== "missing" && tokens.state !== "not_read")
      out.push({ tone: "warn", icon: "circle-alert", lead: "usage.json could not be read.", text: `${cap(fileWhy(u.file))}; no tokens are drawn from it.` });
    else if (u.file.state === "ok" && u.skipped) out.push({ tone: "info", icon: "circle-alert", lead: `${plural(u.skipped, "usage line")} skipped.`, text: "A line with no day or a measure that is not a whole number is not counted." });
  }
  return out;
}
const cap = (s: string) => s.replace(/^./, (x) => x.toUpperCase());

// ---- the home page: goals in bands, and day by day -------------------------------------------------------------------
/** A goal in a band: the goal, its project, and the sub-line that put it there (for a ⛔ sub-line in "Needs you"). */
export type GoalItem = { goal: Goal; project: Project; sub: Sub | null };
export type GoalBands = { you: GoalItem[]; doing: GoalItem[]; todo: GoalItem[]; done: GoalItem[] };
export type DayLine = { day: string; counts: KindCounts; tokens: TokenDay | null };

export type HomeView = {
  /** The folder's state: "ok", or why nothing could be read. */
  folder: House["folder"]["state"];
  name: string;
  timeZone: string;
  today: string;
  glance: { doing: number; you: number; done: number; records7: number; tokens7: TokenTotal | null; tokens: Tokens["state"] };
  goals: { file: FileState; bands: GoalBands | null; total: number };
  /** The last 14 days with a record or tokens, newest first. */
  days: DayLine[];
  range: DayRange;
  newest: string;
  /** The tracking parts: now, next, later, the branches, the checks (src/track-page.ts). */
  track: TrackView;
};

export const DAYS_SHOWN = 14;

export function goalBands(projects: Project[]): GoalBands {
  const bands: GoalBands = { you: [], doing: [], todo: [], done: [] };
  for (const project of projects)
    for (const goal of project.goals) {
      if (goal.state === "you") bands.you.push({ goal, project, sub: null });
      for (const sub of goal.subs) if (sub.state === "you" && goal.state !== "you") bands.you.push({ goal, project, sub });
      if (goal.state === "doing") bands.doing.push({ goal, project, sub: null });
      else if (goal.state === "done") bands.done.push({ goal, project, sub: null });
      else if (goal.state !== "you") bands.todo.push({ goal, project, sub: null });
    }
  return bands;
}

export function homeView(house: House, tokens: Tokens, today: string, now: Date = new Date()): HomeView {
  const rows = house.records.set.rows;
  const tree = house.goals.tree;
  const counts = tree ? treeCounts(tree) : null;
  const weekAgo = addDays(today, -6);
  const t7 = tokens.state === "ok" ? sumDays(tokens.days, weekAgo, today) : null;
  const byDay = new Map<string, Row[]>();
  for (const r of rows) {
    if (!byDay.has(r.day)) byDay.set(r.day, []);
    byDay.get(r.day)!.push(r);
  }
  const tokenByDay = new Map(tokenDays(tokens).map((d) => [d.day, d]));
  const days = [...new Set([...byDay.keys(), ...tokenByDay.keys()])]
    .sort((a, b) => (a < b ? 1 : -1))
    .slice(0, DAYS_SHOWN)
    .map((day) => ({ day, counts: countKinds(byDay.get(day) ?? []), tokens: tokenByDay.get(day) ?? null }));
  return {
    folder: house.folder.state,
    name: house.config.name,
    timeZone: house.config.timeZone,
    today,
    glance: {
      doing: counts?.doing ?? 0,
      you: (counts?.you ?? 0) + (counts?.subsYou ?? 0),
      done: counts?.done ?? 0,
      records7: rows.filter((r) => r.day >= weekAgo && r.day <= today).length,
      tokens7: t7 && t7.days ? t7 : null,
      tokens: tokens.state,
    },
    goals: { file: house.goals.file, bands: tree ? goalBands(tree.projects) : null, total: counts?.total ?? 0 },
    days,
    range: dayRange(rows, tokens, today),
    newest: newestDay(rows, today),
    track: { track: house.folder.state === "ok" ? house.track : null, next: nextOf(tree), later: laterOf(tree), now: now.getTime(), timeZone: house.config.timeZone },
  };
}

// ---- one day ------------------------------------------------------------------------------------------------------------
export type DayView = {
  name: string;
  timeZone: string;
  today: string;
  day: string;
  groups: DayGroups;
  tokens: TokenTotal | null;
  tokenState: Tokens["state"];
  prev: string | null;
  next: string | null;
  /** Goal id → its title, for a group's goal. */
  goals: Record<string, string>;
};

export function dayView(house: House, tokens: Tokens, today: string, day: string): DayView {
  const rows = house.records.set.rows;
  const t = tokens.state === "ok" ? sumDays(tokens.days, day, day) : null;
  return {
    name: house.config.name,
    timeZone: house.config.timeZone,
    today,
    day,
    groups: groupDay(rows, day, house.config.timeZone),
    tokens: t && t.days ? t : null,
    tokenState: tokens.state,
    ...sideDays(day, dayRange(rows, tokens, today)),
    goals: goalTitles(house.goals.tree),
  };
}

/** Every day the static build writes a page for: the whole range, newest first. */
export function rangeDays(range: DayRange): string[] {
  const out: string[] = [];
  for (let d = range.last; d >= range.first; d = addDays(d, -1)) out.push(d);
  return out;
}
