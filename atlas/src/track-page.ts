// The house page's tracking parts (src/track.ts reads them): Now (the lanes and agents, the T3
// threads, the Paperclip runs), Next (the build order), Later (what waits on a person), the branches not on main, and
// the status checks. Each says when the feeder last wrote its file, and warns when that is over 15 minutes ago. Every
// sentence is a line of a file; the headings, labels and the states below are the page chrome.
import { esc, inline } from "./goals.ts";
import type { FileState } from "./read.ts";
import { DAY_MS, flagged, type Branch, type LaterItem, type Next, type Part, type Track, type TrackFile } from "./track.ts";

export type TrackView = { track: Track | null; next: Next | null; later: { name: string; why: string | null; items: LaterItem[] } | null; now: number; timeZone: string };

const i = (name: string) => `<svg class="i" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const fmt = new Intl.NumberFormat("en-GB");
/** A file the feeder has not written for this long is called out: it writes every 5 minutes. */
export const STALE_MS = 15 * 60 * 1000;
const when = (iso: string, tz: string) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: tz, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));
const empty = (icon: string, words: string) => `<p class="k-empty">${i(icon)}<span>${esc(words)}</span></p>`;
const band = (key: string, title: string, extra: string, body: string) =>
  `<section class="k-band a-track" data-band="${key}" aria-labelledby="b-${key}"><div class="k-band-head"><h2 id="b-${key}">${esc(title)}</h2>${extra}</div>${body}</section>`;
const sub = (title: string, n: number | null, body: string) =>
  `<div class="a-tpart"><h3>${esc(title)}${n === null ? "" : ` <span class="k-count">${fmt.format(n)}</span>`}</h3>${body}</div>`;

/** A file's own state when it holds nothing to draw. */
function fileState(f: FileState, name: string): string {
  if (f.state === "missing") return empty("inbox", `No ${name} in the folder yet: the feeder writes it.`);
  return empty("circle-alert", `${name} could not be read (${"why" in f ? f.why : f.state}).`);
}
/** When it was written, and a warning when that is too long ago. */
function written(at: string | null, v: TrackView, name: string): { head: string; note: string } {
  if (!at) return { head: "", note: "" };
  const age = v.now - Date.parse(at);
  const head = `<span class="k-muted" data-written="${esc(at)}">Written ${esc(when(at, v.timeZone))}</span>`;
  const note = age > STALE_MS
    ? `<p class="k-note" data-tone="warn">${i("clock")}<span><b>Not fresh.</b> ${esc(name)} was last written ${fmt.format(Math.round(age / 60000))} minutes ago: the feeder may have stopped.</span></p>`
    : "";
  return { head, note };
}
function partState<T>(p: Part<T>, notYet: string): string | null {
  if (p.state === "not_yet") return empty("clock", notYet);
  if (p.state === "unreadable") return empty("circle-alert", `Not read: ${p.why}.`);
  return null;
}
const left = (p: Part<unknown>) => (p.state === "ok" && p.leftOut ? `<p class="k-muted a-left">${fmt.format(p.leftOut)} left out: not in the shape this page reads.</p>` : "");
const row = (tags: string, main: string, tone = "") => `<li class="a-trow"${tone ? ` data-tone="${tone}"` : ""}>${tags}<span class="a-tmain">${main}</span></li>`;
const tag = (words: string, tone = "idle") => `<span class="a-tag" data-tone="${tone}">${esc(words)}</span>`;
const list = (items: string[]) => `<ul class="a-tlist">${items.join("")}</ul>`;
/** Rows shown before a list folds the rest. */
export const SHOWN = 12;
const fold = (items: string[]) => (items.length <= SHOWN ? list(items)
  : `${list(items.slice(0, SHOWN))}<details class="a-more"><summary>Show the other ${fmt.format(items.length - SHOWN)}</summary>${list(items.slice(SHOWN))}</details>`);

const THREAD_TONE: Record<string, string> = { running: "info", waiting: "info", queued: "info", starting: "info", preparing: "info", failed: "bad", interrupted: "warn", completed: "ok" };

function now(f: TrackFile<import("./track.ts").Now>, v: TrackView): string {
  if (!f.value) return band("now", "Now", "", fileState(f.file, "now.json"));
  const n = f.value;
  const w = written(n.at, v, "now.json");
  const lanes = partState(n.lanes, "") ?? (n.lanes.state === "ok" && n.lanes.rows.length
    ? fold(n.lanes.rows.map((l) => row(tag(l.state), `<b>${esc(l.name)}</b> <span>${esc(l.text)}</span>`))) + left(n.lanes)
    : empty("users", "The fleet file lists no lane."));
  const states = n.threadStates.length ? `<p class="k-muted">${n.threadStates.map(([s, c]) => `${fmt.format(c)} ${esc(s)}`).join(" · ")}</p>` : "";
  const threads = partState(n.threads, "") ?? (n.threads.state === "ok" && n.threads.rows.length
    ? states + fold(n.threads.rows.map((t) => row(tag(t.state, THREAD_TONE[t.state] ?? "idle"), `<b>${esc(t.title)}</b>${t.at ? ` <span class="k-muted">${esc(when(t.at, v.timeZone))}</span>` : ""}`))) + left(n.threads)
    : empty("message-square", "No open thread."));
  const paper = partState(n.paperclip, "Not yet: the Paperclip runs show here once its usage route is in place.") ?? (n.paperclip.state === "ok" && n.paperclip.rows.length
    ? list(n.paperclip.rows.map((p) => row(tag(`${fmt.format(p.runs)} runs`), `<b>${esc(p.login)}</b> <span>${esc(p.byStatus.map(([s, c]) => `${fmt.format(c)} ${s}`).join(" · "))}</span>${p.cost.length ? ` <span class="k-muted">${esc(p.cost.map((c) => `${c.amount} ${c.currency}`).join(" · "))}</span>` : ""}`)))
    : empty("bot", "No Paperclip run yet."));
  const total = n.threads.state === "ok" ? n.threadTotal ?? n.threads.rows.length : null;
  return band("now", "Now", w.head, w.note + sub("Lanes and agents", n.lanes.state === "ok" ? n.lanes.rows.length : null, lanes) +
    sub("Threads", total, threads) + sub("Paperclip runs", null, paper));
}

function next(v: TrackView): string {
  if (!v.next) return band("next", "Next", "", empty("list", "GOALS.md has no “Build order” line yet."));
  const by = v.next.by ? `<span class="k-muted">${esc(v.next.by)}</span>` : "";
  return band("next", "Next", by, `<ol class="a-tlist a-order">${v.next.items.map((x) => `<li class="a-trow">${tag(x.n)}<span class="a-tmain"><b>${inline(x.text)}</b>${x.share ? ` <span class="k-muted">${esc(x.share)}</span>` : ""}</span></li>`).join("")}</ol>`);
}

function later(v: TrackView): string {
  if (!v.later) return band("later", "Later", "", empty("hand", "GOALS.md has no Later section yet."));
  const l = v.later;
  const items = l.items.map((x) => `<li class="a-trow" data-tone="warn">${tag(x.id, "warn")}<span class="a-tmain"><b>${inline(x.title)}</b>${x.who ? ` <span class="k-muted">⛔ ${inline(x.who)}</span>` : ""}${x.lines.length ? `<span class="a-tlines">${x.lines.map((s) => `<span>${inline(s)}</span>`).join("")}</span>` : ""}</span></li>`);
  return band("later", "Later", `<span class="k-muted">${inline(l.name)}</span>`, (l.why ? `<p class="k-muted">${inline(l.why)}</p>` : "") + (items.length ? `<ul class="a-tlist">${items.join("")}</ul>` : empty("circle-check", "Nothing waits on a person.")));
}

function branchRow(b: Branch, v: TrackView): string {
  const bad = flagged(b, v.now);
  const counts = b.ahead === null ? "" : ` <span class="k-muted">${fmt.format(b.ahead)} ahead · ${fmt.format(b.behind ?? 0)} behind</span>`;
  const date = b.date ? ` <span class="k-muted">${esc(when(b.date, v.timeZone))}</span>` : "";
  const pr = b.pr !== null ? tag(`PR #${b.pr}`, "ok") : bad ? tag("No pull request, older than a day", "bad") : tag("No pull request");
  return row(pr, `<b>${esc(b.name)}</b> <code>${esc(b.sha)}</code>${counts}${date}${b.subject ? `<span class="a-tlines"><span>${esc(b.subject)}</span></span>` : ""}`, bad ? "bad" : "");
}
function branchPart(p: Part<Branch>, v: TrackView, none: string): string {
  return partState(p, "") ?? (p.state === "ok" && p.rows.length ? fold(p.rows.map((b) => branchRow(b, v))) + left(p) : empty("git-branch", none));
}
/** The mirror's lane branches drawn: those whose last commit is in the last 3 days (or of no known date). */
export const RECENT_MS = 3 * DAY_MS;
const recent = (b: Branch, now: number) => b.date === null || now - Date.parse(b.date) <= RECENT_MS;

function branches(f: TrackFile<import("./track.ts").Branches>, v: TrackView): string {
  if (!f.value) return band("branches", "Branches not on main", "", fileState(f.file, "branches.json"));
  const b = f.value;
  const w = written(b.at, v, "branches.json");
  const n = (p: Part<Branch>) => (p.state === "ok" ? p.rows.length : null);
  // GitHub's list first and whole; the mirror's only from the last 3 days, the older ones one count line.
  const mirror: Part<Branch> = b.mirror.state === "ok" ? { ...b.mirror, rows: b.mirror.rows.filter((x) => recent(x, v.now)) } : b.mirror;
  const older = b.mirror.state === "ok" && mirror.state === "ok" ? b.mirror.rows.length - mirror.rows.length : 0;
  const flags = [b.github, mirror].reduce((k, p) => k + (p.state === "ok" ? p.rows.filter((x) => flagged(x, v.now)).length : 0), 0);
  const note = flags ? `<p class="k-note" data-tone="bad" role="alert">${i("octagon-alert")}<span><b>${fmt.format(flags)} ${flags === 1 ? "branch" : "branches"}</b> older than a day with no pull request.</span></p>` : "";
  const rest = older ? `<p class="k-muted a-left" data-older="${older}">${fmt.format(older)} older lane ${older === 1 ? "branch" : "branches"} on the Mini, not shown.</p>` : "";
  return band("branches", "Branches not on main", w.head, w.note + note + sub("On GitHub", n(b.github), branchPart(b.github, v, "GitHub has no branch but main.")) +
    sub("On the Mini's mirror, last 3 days", n(mirror), branchPart(mirror, v, older ? "No lane branch on the Mini has a commit in the last 3 days." : "Every branch on the mirror is on main.") + rest));
}

function checks(f: TrackFile<import("./track.ts").Checks>, v: TrackView): string {
  if (!f.value) return band("checks", "Status checks", "", fileState(f.file, "checks.json"));
  const c = f.value;
  const w = written(c.at, v, "checks.json");
  const gatus = partState(c.gatus, "") ?? (c.gatus.state === "ok" && c.gatus.rows.length
    ? fold(c.gatus.rows.map((e) => row(tag(e.ok ? "ok" : "failing", e.ok ? "ok" : "bad"), `<b>${esc(e.name)}</b> <span class="k-muted">${esc(e.group)}${e.at ? ` · ${esc(when(e.at, v.timeZone))}` : ""}${e.status !== null ? ` · ${e.status}` : ""}</span>`, e.ok ? "" : "bad"))) + left(c.gatus)
    : empty("activity", "The status page has no endpoint."));
  const failing = c.gatus.state === "ok" ? c.gatus.rows.filter((e) => !e.ok).length : 0;
  const prod = partState(c.prod, "") ?? (c.prod.state === "ok" && c.prod.rows.length
    ? list(c.prod.rows.map((l) => row(tag(/^NOT OK/.test(l) ? "NOT OK" : /^ok\b/.test(l) ? "ok" : "·", /^NOT OK/.test(l) ? "bad" : /^ok\b/.test(l) ? "ok" : "idle"), `<span>${esc(l.replace(/^(NOT OK|ok)\s+/, ""))}</span>`, /^NOT OK/.test(l) ? "bad" : "")))
    : empty("activity", "The production check printed nothing."));
  const exit = c.prod.state === "ok" && c.prod.exit !== undefined ? c.prod.exit : null;
  return band("checks", "Status checks", w.head, w.note + sub(`Status page${failing ? `: ${fmt.format(failing)} failing` : ""}`, c.gatus.state === "ok" ? c.gatus.rows.length : null, gatus) +
    sub(`Production's own check${exit === null ? "" : exit === 0 ? ": all ok" : ": not all ok"}`, null, prod));
}

/** Now, Next, Later, the branches and the checks, in that order. A part shows only when the house has its file (missing:
 *  nothing, so a house without a feeder looks as before) or, for Next and Later, its lines in GOALS.md. */
export function renderTrack(v: TrackView): string {
  if (!v.track) return "";
  const has = (f: TrackFile<unknown>) => f.file.state !== "missing";
  return [
    has(v.track.now) ? now(v.track.now, v) : "",
    v.next ? next(v) : "",
    v.later ? later(v) : "",
    has(v.track.branches) ? branches(v.track.branches, v) : "",
    has(v.track.checks) ? checks(v.track.checks, v) : "",
  ].join("\n");
}
