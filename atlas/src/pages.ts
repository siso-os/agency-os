// uihub: siso:kit-shell-side, siso:kit-pattern-overview, siso:kit-pattern-list
// The Atlas pages as HTML strings, in the UI kit's side shell (packages/ui/kit/shells/side.html, as the spend block
// builds it). Pure. The same code draws them in an Agency OS box (/b/atlas, with the signed-in name) and as a static
// site (any base, no sign-in parts). Kit parts carry the page (k-glance, k-band, k-list, k-claims, k-note, k-empty);
// web/atlas.css places them, with the run view's r- rules lifted from the Projects Hub (apps/projects/public/style.css).
//
// Every sentence on a page is a row's text or detail, a line of GOALS.md, or a number counted from them. The rest is
// page chrome: headings, labels and the empty states.
import type { KitNav } from "@siso-blocks/host";
import { STATES, esc, inline, type GoalState } from "./goals.ts";
import { renderTrack } from "./track-page.ts";
import { NO_OWNER, addDays, clockIn, openedOf, summaryOf, type Kind, type OwnerGroup, type Row } from "./rows.ts";
import { moneyList, tokenText, tokenTitle, valueText, type TokenTotal } from "./usage.ts";
import type { DayLine, DayView, GoalItem, HomeView, Note } from "./view.ts";

export type PageContext = {
  /** "box": mounted in an Agency OS box, behind its sign-in. "static": a built site, no sign-in parts. */
  mode: "box" | "static";
  /** The box's name, at the top of the nav (box only). */
  hostName: string;
  /** The kit's icon beside the name; none when left out. */
  mark?: string;
  /** The box's home, the nav's first row (box only). */
  homePath: string;
  /** Who is signed in (box only). */
  user: { name: string } | null;
  links: { home: string; run: string; day: (day: string) => string; asset: (name: string) => string };
  /**
   * The host's places as the kit's nav (BlockHost.places, kitNav; box only): the same rows as every other page of the
   * host. Hour by hour is then reached from the Atlas page's own button and its crumbs.
   */
  nav?: KitNav;
};

export const KIND: Record<Kind, { icon: string; word: string }> = {
  merged: { icon: "git-branch", word: "Merged" },
  landed: { icon: "file-text", word: "Landed" },
  said: { icon: "quote", word: "Said" },
  report: { icon: "message-square", word: "Report" },
};
const STATE_LOOK: Record<GoalState | "none", { icon: string; tone: string; word: string }> = {
  you: { icon: "hand", tone: "warn", word: STATES.you.word },
  doing: { icon: "play", tone: "info", word: STATES.doing.word },
  todo: { icon: "circle", tone: "idle", word: STATES.todo.word },
  done: { icon: "circle-check", tone: "ok", word: STATES.done.word },
  none: { icon: "circle", tone: "idle", word: "No mark" },
};

/** The newest hours open until about this many records show; the rest open in place (the hub's numbers). */
export const OPEN_HOURS = 10;
/** Records per owner per hour before "more". */
export const PER_OWNER = 3;
/** Records drawn open on the page; past that, an owner shows its count and opens in place. */
export const OPEN_RECORDS = 12;

const i = (name: string, cls = "i") => `<svg class="${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
/** The mark beside the host's name, when the host asks for one: a client's page carries the client's name and no mark of anybody else's. */
const mark = (icon: string | undefined) => (icon ? i(icon, "k-mark") : "");
const fmt = new Intl.NumberFormat("en-GB");
const plural = (n: number, one: string, many = `${one}s`) => `${fmt.format(n)} ${n === 1 ? one : many}`;
/** A short stable id for an element (FNV-1a), so a link to a record holds across draws. */
function hash(...parts: Array<string | null | undefined>): string {
  let h = 0x811c9dc5;
  for (const ch of parts.map((p) => p ?? "").join("|")) {
    h ^= ch.codePointAt(0)!;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

/** The weekday, the day and the month; "Today," before it in a box (a built site does not know when it is read); the year when not this one. */
export function dayWords(day: string, today: string, relative = true): string {
  const sameYear = day.slice(0, 4) === today.slice(0, 4);
  const words = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }) }).format(new Date(`${day}T12:00:00Z`));
  if (!relative) return words;
  return day === today ? `Today, ${words}` : day === addDays(today, -1) ? `Yesterday, ${words}` : words;
}

// ---- the shell --------------------------------------------------------------------------------------------------------
function head(title: string, ctx: PageContext): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600&family=Geist+Mono:wght@500&display=swap">
<link rel="stylesheet" href="${esc(ctx.links.asset("kit.css"))}">
<link rel="stylesheet" href="${esc(ctx.links.asset("atlas.css"))}">
<script defer src="${esc(ctx.links.asset("kit.js"))}"></script>
</head>`;
}

type Place = "overview" | "run";
/** The kit's side shell around a page's <main>. A box names itself and who is signed in; a built site names the house. */
function shell(ctx: PageContext, o: { title: string; house: string; place: Place; crumbs: Array<[string, string?]>; main: string }): string {
  const box = ctx.mode === "box";
  const brand = box ? ctx.hostName : o.house;
  const cur = (p: Place) => (o.place === p ? ' aria-current="page"' : "");
  const rows = [
    box ? `<a class="k-nav-row" href="${esc(ctx.homePath)}">${i("house")}<span>Home</span></a>` : "",
    `<a class="k-nav-row" href="${esc(ctx.links.home)}"${cur("overview")}>${i("target")}<span>${box ? "Atlas" : "Overview"}</span></a>`,
    `<a class="k-nav-row" href="${esc(ctx.links.run)}"${cur("run")}>${i("activity")}<span>Hour by hour</span></a>`,
  ].join("\n      ");
  const dock = [
    box ? `<a href="${esc(ctx.homePath)}">${i("house")}Home</a>` : "",
    `<a href="${esc(ctx.links.home)}"${cur("overview")}>${i("target")}${box ? "Atlas" : "Overview"}</a>`,
    `<a href="${esc(ctx.links.run)}"${cur("run")}>${i("activity")}Hour by hour</a>`,
  ].filter(Boolean).join("\n    ");
  const trail: Array<[string, string?]> = [...(box ? ([[ctx.hostName, ctx.homePath]] as Array<[string, string?]>) : []), ...o.crumbs];
  const crumbs = trail
    .map(([words, href], n) => (n === trail.length - 1 || !href ? `<span${n === trail.length - 1 ? ' aria-current="page"' : ""}>${esc(words)}</span>` : `<a href="${esc(href)}">${esc(words)}</a>`))
    .join(i("chevron-right"));
  return `${head(`${o.title} · ${box ? ctx.hostName : o.house}`, ctx)}
<body class="k">
<a class="k-skip" href="#main">Skip to the page</a>
<div class="k-app" data-nav="hub">
  <aside class="k-nav" aria-label="${esc(brand)}">
    <div class="k-brand">
      ${mark(ctx.mark)}
      <b>${esc(brand)}</b>
      <button class="k-icon-btn k-only-wide" type="button" data-fold aria-label="Fold the side nav (Ctrl+B)" aria-expanded="true">${i("panel-left")}</button>
    </div>
    <nav class="k-nav-body">
      <span class="k-nav-label">${box && ctx.nav ? ctx.nav.label : esc(o.house)}</span>
      ${box && ctx.nav ? ctx.nav.rows : rows}
    </nav>
    <div class="k-nav-foot">
      ${box && ctx.user ? `<span class="k-muted">${esc(ctx.user.name)}</span>` : "<span></span>"}
      <button class="k-icon-btn" type="button" data-theme-toggle aria-label="Light or dark">${i("sun")}</button>
    </div>
  </aside>
  <button class="k-scrim" type="button" aria-label="Close the menu" tabindex="-1"></button>

  <header class="k-top">
    <button class="k-icon-btn k-only-phone" type="button" data-nav-open aria-label="Open the menu" aria-expanded="false">${i("menu")}</button>
    <nav class="k-crumbs" aria-label="Where you are">${crumbs}</nav>
  </header>

  <div class="k-sheet">
    <main class="k-main" id="main">
${o.main}
    </main>
  </div>
  <div class="k-rim" aria-hidden="true"></div>

  <nav class="k-dock" aria-label="Places">
    ${box && ctx.nav ? ctx.nav.dock : dock}
  </nav>
</div>
</body>
</html>
`;
}

// ---- parts both pages use -----------------------------------------------------------------------------------------------
function notes(list: Note[]): string {
  if (!list.length) return "";
  return `<div class="a-notes" data-band="notes">${list.map((n) => `<p class="k-note" data-tone="${n.tone}"${n.tone === "bad" ? ' role="alert"' : ""}>${i(n.icon)}<span><b>${esc(n.lead)}</b> ${esc(n.text)}</span></p>`).join("")}</div>`;
}
type Stat = { num: string; words: string; tone?: string | null; zero?: boolean; title?: string | null; href?: string | null };
function stat(s: Stat): string {
  const tag = s.href ? "a" : "div";
  return `<${tag} class="k-stat"${s.href ? ` href="${esc(s.href)}"` : ""}${s.tone ? ` data-tone="${s.tone}"` : ""}${s.zero ? " data-zero" : ""}${s.title ? ` title="${esc(s.title)}"` : ""}><b>${esc(s.num)}</b><span>${esc(s.words)}</span></${tag}>`;
}
function tokenStats(t: TokenTotal | null, state: string, span: string): Stat[] {
  if (state === "not_read") return [{ num: "–", words: "tokens not read", zero: true }];
  if (state === "none") return [{ num: "–", words: "tokens: no token record", zero: true }];
  if (!t) return [{ num: "–", words: `tokens ${span}: none on the record`, zero: true }];
  const out: Stat[] = [{ num: tokenText(t.tokens), words: `tokens ${span}`, title: tokenTitle(t) }];
  if (t.billed.length) out.push({ num: moneyList(t.billed), words: "billed", title: "Billed API money, one figure per currency" });
  if (t.worth.length) out.push({ num: moneyList(t.worth), words: "plan worth at list price", title: "What plan-seat tokens were worth at list price; never money out" });
  return out;
}
function foot(ctx: PageContext, h: { name: string; timeZone: string }, extra: string): string {
  return `<footer class="a-foot">Drawn from ${esc(h.name)}'s own files. Every sentence is a record's own words or a line of GOALS.md; every number is counted from them. Days and times in ${esc(h.timeZone)}.${extra ? ` ${esc(extra)}` : ""}</footer>`;
}

// ---- the home page ----------------------------------------------------------------------------------------------------------
function goalClaim(item: GoalItem): string {
  const g = item.goal;
  const look = STATE_LOOK[item.sub ? "you" : g.state ?? "none"];
  const owner = g.owner && !g.inherited ? ` · ${esc(g.owner)}` : "";
  const tags = `${i(look.icon)}<span>${esc(g.id)}</span><span class="k-muted">· ${esc(item.project.name)}${owner}${g.state === null && !item.sub ? " · no mark" : ""}</span>`;
  const say = item.sub ? inline(item.sub.text) : inline(g.title);
  const opened: string[] = [];
  if (item.sub) opened.push(`<p class="a-of">Part of <b>${esc(g.id)} ${inline(g.title)}</b></p>`);
  if (g.note) opened.push(`<p class="a-goal-note">${inline(g.note)}</p>`);
  const subs = g.subs.filter((s) => s !== item.sub);
  if (subs.length)
    opened.push(`<ul class="a-subs">${subs.map((s) => {
      const l = STATE_LOOK[s.state ?? "none"];
      return `<li data-tone="${l.tone}">${i(l.icon)}<span>${inline(s.text)}<span class="k-muted"> · ${esc(l.word)}</span></span></li>`;
    }).join("")}</ul>`);
  if (!opened.length && item.project.why && g.state !== "done") opened.push(`<p class="a-goal-note">${inline(item.project.why)}</p>`);
  const id = `g-${hash(g.id, item.sub?.id)}`;
  if (!opened.length)
    return `<li><div class="k-claim a-goal a-flat" id="${id}" data-tone="${look.tone}"><span class="k-claim-tags">${tags}</span><span class="k-claim-say">${say}</span></div></li>`;
  return `<li><details class="k-claim a-goal" id="${id}" data-tone="${look.tone}"><summary><span class="k-claim-tags">${tags}</span><span class="k-claim-say">${say}</span>${i("chevron-down")}</summary><div>${opened.join("")}</div></details></li>`;
}
function goalList(items: GoalItem[], asks = false): string {
  return `<div class="${asks ? "k-asks" : "k-list"} a-goals"><ul class="k-claims">${items.map(goalClaim).join("")}</ul></div>`;
}
function goalBands(v: HomeView): string {
  const g = v.goals;
  if (!g.bands) {
    const why = v.folder !== "ok" ? "No goals to show until the Atlas folder can be read."
      : g.file.state === "missing" ? "No GOALS.md in the folder, so there are no goals to show."
      : "GOALS.md could not be read, so there are no goals to show.";
    return `<section class="k-band" data-band="goals" aria-labelledby="b-goals"><div class="k-band-head"><h2 id="b-goals">Goals</h2></div>
      <p class="k-empty">${i("target")}<span>${esc(why)}</span></p></section>`;
  }
  if (!g.total)
    return `<section class="k-band" data-band="goals" aria-labelledby="b-goals"><div class="k-band-head"><h2 id="b-goals">Goals</h2></div>
      <p class="k-empty">${i("target")}<span>GOALS.md holds no goal yet: a goal is a line like “- **1.1 Title** ▶ owner” under a “## 1. Project” heading.</span></p></section>`;
  const b = g.bands;
  const band = (key: string, title: string, items: GoalItem[], empty: string, asks = false) =>
    `<section class="k-band" data-band="${key}" aria-labelledby="b-${key}"><div class="k-band-head"><h2 id="b-${key}">${esc(title)} <span class="k-count">${fmt.format(items.length)}</span></h2></div>
      ${items.length ? goalList(items, asks) : `<p class="k-empty">${i("circle")}<span>${esc(empty)}</span></p>`}</section>`;
  return [
    b.you.length ? band("you", "Needs you", b.you, "", true) : "",
    band("doing", "In work", b.doing, "No goal is marked ▶ in work."),
    band("todo", "On the horizon", b.todo, "No goal is waiting to start."),
    `<section class="k-band" data-band="done" aria-labelledby="b-done"><details class="a-fold"><summary class="k-band-head"><h2 id="b-done">Done <span class="k-count">${fmt.format(b.done.length)}</span></h2>${i("chevron-down")}</summary>
      ${b.done.length ? goalList(b.done) : `<p class="k-empty">${i("circle-check")}<span>No goal is marked ✅ done yet.</span></p>`}</details></section>`,
  ].join("\n");
}
const kindsText = (c: DayLine["counts"]) =>
  (["merged", "landed", "said", "report"] as Kind[]).filter((k) => c[k]).map((k) => `${fmt.format(c[k])} ${KIND[k].word.toLowerCase()}`).join(" · ") || "no record";
function dayList(v: HomeView, ctx: PageContext): string {
  const head = `<div class="k-band-head"><h2 id="b-days">Day by day</h2><span class="k-muted">The last ${v.days.length > 1 ? `${fmt.format(v.days.length)} days` : "day"} with a record or tokens, newest first</span></div>`;
  if (!v.days.length)
    return `<section class="k-band" data-band="days" aria-labelledby="b-days"><div class="k-band-head"><h2 id="b-days">Day by day</h2></div>
      <p class="k-empty">${i("inbox")}<span>No day has a record or tokens yet.</span></p></section>`;
  const rel = ctx.mode === "box";
  const rows = v.days.map((d) => {
    const t = d.tokens;
    const value = t ? valueText(t) : "";
    return `<a class="k-row" href="${esc(ctx.links.day(d.day))}"><span class="k-row-main"><span class="k-row-text"><b>${esc(dayWords(d.day, v.today, rel))}</b><span>${esc(`${plural(d.counts.rows, "record")}${d.counts.rows ? `: ${kindsText(d.counts)}` : ""}`)}</span></span></span><span class="a-num"${t ? ` title="${esc(tokenTitle(t))}"` : ""}>${t ? esc(tokenText(t.tokens)) : "–"}</span><span class="a-num k-hide-phone">${value ? esc(value) : "–"}</span>${i("chevron-right")}</a>`;
  }).join("");
  return `<section class="k-band" data-band="days" aria-labelledby="b-days">${head}
    <div class="k-list a-days"><div class="k-list-head" aria-hidden="true"><span>Day</span><span class="a-num">Tokens</span><span class="a-num">Value</span><span></span></div>${rows}</div></section>`;
}

/** /b/atlas, or a built site's index.html: the house name, a glance, the goals in bands, and day by day. */
export function renderHome(v: HomeView, noteList: Note[], ctx: PageContext): string {
  const g = v.glance;
  const stats: Stat[] = [
    { num: fmt.format(g.doing), words: g.doing === 1 ? "goal in work" : "goals in work", tone: g.doing ? "info" : null, zero: !g.doing },
    { num: fmt.format(g.you), words: g.you === 1 ? "needs you" : "need you", tone: g.you ? "warn" : null, zero: !g.you },
    { num: fmt.format(g.done), words: "done", tone: g.done ? "ok" : null, zero: !g.done },
    { num: fmt.format(g.records7), words: g.records7 === 1 ? "record in the last 7 days" : "records in the last 7 days", zero: !g.records7 },
  ];
  // One stat for the week's tokens; what they came to rides in its words, billed money apart from plan-seat worth.
  const week = tokenStats(g.tokens7, g.tokens, "in the last 7 days")[0]!;
  const t7 = g.tokens7 ? valueText(g.tokens7) : "";
  stats.push(t7 ? { ...week, words: `${week.words} · ${t7}` } : week);
  const main = `      <div class="k-page-head" data-band="head"><div><h1>${esc(v.name)}</h1><p>Goals, the work hour by hour and day by day, and the tokens it took, from the house's own files.</p></div><div class="k-band-tools"><a class="k-btn" data-size="s" href="${esc(ctx.links.run)}">${i("activity")}Hour by hour</a></div></div>
      ${notes(noteList)}
      <section class="k-glance" data-band="glance" aria-label="${esc(v.name)} at a glance">${stats.map(stat).join("")}</section>
      ${goalBands(v)}
      ${renderTrack(v.track)}
      ${dayList(v, ctx)}
      ${foot(ctx, v, "")}`;
  return shell(ctx, { title: v.name, house: v.name, place: "overview", crumbs: [[ctx.mode === "box" ? "Atlas" : v.name]], main });
}

// ---- one day: hour by hour -------------------------------------------------------------------------------------------------
const IMAGE = /\.(png|jpe?g|webp|gif)$/i;
const isImage = (url: string) => {
  try {
    return IMAGE.test(new URL(url).pathname);
  } catch {
    return false;
  }
};
function opened(r: Row, summary: string): string {
  const rest = openedOf(r, summary);
  const body = !rest ? ""
    : r.kind === "said" ? `<blockquote class="r-said">${esc(rest)}</blockquote>`
    : `<blockquote class="r-record">${rest.split("\n").map((l) => (l.trim() ? `<p>${inline(l)}</p>` : "")).join("")}</blockquote>`;
  const note = r.kind === "report" ? `<p class="r-note">A self-report: the owner's own words, not checked here.</p>` : "";
  const links = r.links.length ? `<p class="r-links">${r.links.map((l) => `<a class="k-link" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.label)}${i("arrow-up-right")}</a>`).join("")}</p>` : "";
  const shots = r.links.filter((l) => isImage(l.url));
  const images = shots.length ? `<div class="a-shots">${shots.map((l) => `<img src="${esc(l.url)}" alt="${esc(l.label)}" loading="lazy" decoding="async" referrerpolicy="no-referrer">`).join("")}</div>` : "";
  const nothing = !body && !note && !links ? `<p class="r-note">The sentence above is the whole record.</p>` : "";
  return `<div>${body}${note}${links}${images}${nothing}</div>`;
}
function claim(r: Row, tz: string): string {
  const k = KIND[r.kind];
  const summary = summaryOf(r);
  // The sentence is the record's own words; the client's or the founder's own words wear quotation marks.
  const say = `<q${r.kind === "said" ? "" : ' class="r-plain"'}>${esc(summary)}</q>`;
  const tag = r.kind === "report" ? `${i(k.icon)}${k.word}<span class="k-muted"> · self-report</span>` : `${i(k.icon)}${k.word}`;
  const at = r.at ? `<time class="r-at" datetime="${esc(r.at)}">${esc(clockIn(tz, r.at))}</time>` : '<span class="r-at" aria-hidden="true">·</span>';
  return `<li>${at}<details class="k-claim" id="e-${hash(r.kind, r.at, r.day, r.owner, r.text)}" data-kind="${r.kind}"><summary><span class="k-claim-tags">${tag}</span><span class="k-claim-say">${say}</span>${i("chevron-down")}</summary>${opened(r, summary)}</details></li>`;
}
function group(g: OwnerGroup, o: { tz: string; goals: Record<string, string>; budget: { left: number } | null; day: string; hour: string }): string {
  const goal = g.goal ? `<span class="r-goal">${esc(g.goal)}${o.goals[g.goal] ? ` ${inline(o.goals[g.goal])}` : ""}</span>` : "";
  const take = o.budget ? Math.min(PER_OWNER, o.budget.left) : PER_OWNER;
  if (o.budget) o.budget.left -= take;
  const shown = g.rows.slice(0, take);
  const rest = g.rows.slice(take);
  const list = (rs: Row[]) => `<ul class="k-claims" data-at>${rs.map((r) => claim(r, o.tz)).join("")}</ul>`;
  const more = rest.length ? `<details class="k-more" id="m-${hash(o.day, o.hour, g.key)}"><summary class="k-link r-more">${plural(rest.length, shown.length ? "more record" : "record")}</summary>${list(rest)}</details>` : "";
  return `<div class="r-group">
        <div class="r-group-head"><span class="r-name"${g.ownerName === NO_OWNER ? " data-none" : ""}>${esc(g.ownerName)}</span>${goal}</div>
        ${shown.length ? list(shown) : ""}${more}
      </div>`;
}
function hourRow(groups: OwnerGroup[], o: { day: string; hour: string | null; tz: string; goals: Record<string, string>; open: boolean; budget: { left: number } }): string {
  const n = groups.reduce((s, g) => s + g.rows.length, 0);
  const owners = groups.filter((g) => g.key !== "none").length;
  const label = o.hour === null ? "Time not recorded" : `${o.hour}:00`;
  return `<details class="r-hour" id="h-${o.day}-${o.hour ?? "none"}"${o.open ? " open" : ""}>
      <summary class="r-hour-head"${o.hour === null ? " data-untimed" : ""}><span class="r-hour-at">${esc(label)}</span><span class="k-muted">${plural(n, "record")}${owners ? ` · ${plural(owners, "owner")}` : ""}</span>${i("chevron-down")}</summary>
      <div class="r-hour-body">${groups.map((g) => group(g, { tz: o.tz, goals: o.goals, budget: o.open ? o.budget : null, day: o.day, hour: o.hour ?? "none" })).join("")}</div>
    </details>`;
}
function workBand(v: DayView): string {
  const d = v.groups;
  const head = `<div class="k-band-head"><h2 id="b-log">Hour by hour</h2><span class="k-muted">${plural(d.counts.rows, "record")}, newest first</span></div>`;
  if (!d.hours.length && !d.noTime.length)
    return `<section class="k-band" data-band="work" aria-labelledby="b-log">${head}
      <p class="k-empty">${i("inbox")}<span>No record on this day: no merged pull request, landed line, words from the client or founder, or report.</span></p></section>`;
  let shown = 0;
  const budget = { left: OPEN_RECORDS };
  const hours = d.hours.map((h, n) => {
    const open = n === 0 || shown < OPEN_HOURS;
    if (open) shown += h.rows;
    return hourRow(h.groups, { day: v.day, hour: h.hour, tz: v.timeZone, goals: v.goals, open, budget });
  }).join("");
  const noTime = d.noTime.length ? hourRow(d.noTime, { day: v.day, hour: null, tz: v.timeZone, goals: v.goals, open: !d.hours.length, budget }) : "";
  return `<section class="k-band" data-band="work" aria-labelledby="b-log">${head}
    <div class="k-list r-log">${hours}${noTime}</div></section>`;
}

/** /b/atlas/run/<day>, or a built site's run/<day>/index.html: a glance, then the day hour by hour. */
export function renderDay(v: DayView, noteList: Note[], ctx: PageContext): string {
  const rel = ctx.mode === "box";
  const c = v.groups.counts;
  const stats: Stat[] = [
    { num: fmt.format(c.rows), words: `${c.rows === 1 ? "record" : "records"}${c.rows ? `: ${kindsText(c)}` : ""}`, zero: !c.rows },
    { num: fmt.format(v.groups.owners), words: v.groups.owners === 1 ? "owner at work" : "owners at work", zero: !v.groups.owners },
    ...tokenStats(v.tokens, v.tokenState, "on the day"),
  ];
  const nav = `<nav class="r-days" aria-label="Other days">${v.prev ? `<a class="k-link r-day" href="${esc(ctx.links.day(v.prev))}">${i("arrow-left")}${esc(dayWords(v.prev, v.today, rel))}</a>` : ""}${v.next ? `<a class="k-link r-day" href="${esc(ctx.links.day(v.next))}">${esc(dayWords(v.next, v.today, rel))}${i("arrow-right")}</a>` : ""}</nav>`;
  const title = dayWords(v.day, v.today, rel);
  const main = `      <div class="k-page-head" data-band="head"><div><h1>${esc(title)}</h1><p>What ${esc(v.name)} did hour by hour, newest first, in the records' own words. Click a line to read the whole record.</p></div><div class="k-band-tools">${nav}</div></div>
      ${notes(noteList)}
      <section class="k-glance" data-band="glance" aria-label="${esc(v.day)} at a glance">${stats.map(stat).join("")}</section>
      ${workBand(v)}
      ${foot(ctx, v, "")}`;
  return shell(ctx, { title: `${v.day}`, house: v.name, place: "run", crumbs: [[ctx.mode === "box" ? "Atlas" : v.name, ctx.links.home], [v.day]], main });
}

/** A day the Atlas cannot show (not a real day, or outside 2000 to 2100). */
export function renderMissingDay(ctx: PageContext, name: string, day: string): string {
  const main = `      <div class="k-page-head" data-band="head"><div><h1>No such day</h1><p>“${esc(day.slice(0, 40))}” is not a day the Atlas can show: write it as YYYY-MM-DD.</p></div></div>
      <p class="k-empty">${i("arrow-left")}<span><a class="k-link" href="${esc(ctx.links.run)}">The newest day with a record</a></span></p>`;
  return shell(ctx, { title: "No such day", house: name, place: "run", crumbs: [[ctx.mode === "box" ? "Atlas" : name, ctx.links.home], [day.slice(0, 40)]], main });
}

/** Signed in, without atlas.read. */
export function renderForbidden(ctx: PageContext, name: string): string {
  const main = `      <div class="k-page-head" data-band="head"><div><h1>Not open to you</h1><p>Your account can't open the Atlas: it needs the atlas.read permission. Ask whoever runs this box to add it.</p></div></div>
      <p class="k-empty">${i("lock")}<span><a class="k-link" href="${esc(ctx.homePath)}">Back to ${esc(ctx.hostName)}</a></span></p>`;
  return shell(ctx, { title: "Not open to you", house: name, place: "overview", crumbs: [["Atlas"]], main });
}
