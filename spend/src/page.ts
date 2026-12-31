// uihub: siso:kit-shell-side
// The page at /b/spend, rendered on the server in the UI kit's side shell (packages/ui/kit/shells/side.html) with the
// list pattern's rows (patterns/list.html), the bar, drawers and the states pattern's notes. No bundler: the kit's
// siso.css and siso.js, plus web/spend.js for the three forms (add a cost, import with a preview, end a commitment).
import { displayMoney, type KitNav } from "@siso-blocks/host";
import { dayLabel, monthLabel, monthShort } from "./dates.ts";
import { KIND_LABEL, type Item, type MonthView, type Money } from "./view.ts";
import { KINDS } from "./importers.ts";
import { hourLabel, type Dollars, type WasteView } from "./waste.ts";
import { agoLabel, resetLong, resetShort, type LimitBar, type SeatLimitView } from "./limits.ts";

export type PageContext = {
  hostName: string;
  homePath: string;
  pagePath: string;
  apiBase: string;
  assets: (name: string) => string;
  user: { name: string };
  can: { read: boolean; write: boolean; manage: boolean };
  clients: string[];
  /** The host's places as the kit's nav (BlockHost.places, kitNav): the same rows as every other page of the host. */
  nav?: KitNav;
};

export const esc = (s: unknown): string => String(s ?? "").replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);
const icon = (name: string, cls = "i") => `<svg class="${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const gbp = (minor: string | bigint) => displayMoney(minor, "GBP");
const money = (m: Money) => displayMoney(m.minor, m.currency);
const moneyList = (list: Money[]) => list.map(money).join(" + ");

const SOURCE_LABEL: Record<string, string> = {
  hand: "typed in",
  import: "file import",
  commitment: "from the plan",
  usage: "gateway log",
  bifrost: "gateway log",
  "token-ledger": "token ledger",
};
export const sourceLabel = (source: string) => SOURCE_LABEL[source] ?? source;

const STATE: Record<string, { label: string; tone: string }> = {
  active: { label: "Active", tone: "ok" },
  trial: { label: "Trial", tone: "warn" },
  cancelling: { label: "Cancelling", tone: "idle" },
  ended: { label: "Ended", tone: "idle" },
};
const per = (period: string) => (period === "year" ? "a year" : "a month");
const perShort = (period: string) => (period === "year" ? "/yr" : "/mo");

function head(title: string, ctx: PageContext): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)} · ${esc(ctx.hostName)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600&family=Geist+Mono:wght@500&display=swap">
<link rel="stylesheet" href="${esc(ctx.assets("siso.css"))}">
<link rel="stylesheet" href="${esc(ctx.assets("spend.css"))}">
<script defer src="${esc(ctx.assets("siso.js"))}"></script>
<script defer src="${esc(ctx.assets("spend.js"))}"></script>
</head>`;
}

/** The kit's side shell around a page's <main>, with the dialogs after the app. */
function shell(ctx: PageContext, title: string, crumb: string, main: string, after = ""): string {
  return `${head(title, ctx)}
<body class="k">
<a class="k-skip" href="#main">Skip to the page</a>
<div class="k-app" data-nav="hub">
  <aside class="k-nav" aria-label="${esc(ctx.hostName)}">
    <div class="k-brand">
      ${icon("lion", "lion")}
      <b>${esc(ctx.hostName)}</b>
      <button class="k-icon-btn k-only-wide" type="button" data-fold aria-label="Fold the side nav (Ctrl+B)" aria-expanded="true">${icon("panel-left")}</button>
    </div>
    <nav class="k-nav-body">
      <span class="k-nav-label">${ctx.nav ? ctx.nav.label : "Agency OS"}</span>
      ${ctx.nav ? ctx.nav.rows : `<a class="k-nav-row" href="${esc(ctx.homePath)}">${icon("house")}<span>Home</span></a>
      <a class="k-nav-row" href="${esc(ctx.pagePath)}" aria-current="page">${icon("chart-column")}<span>Spend</span></a>`}
    </nav>
    <div class="k-nav-foot">
      <span class="k-muted">${esc(ctx.user.name)}</span>
      <button class="k-icon-btn" type="button" data-theme-toggle aria-label="Light or dark">${icon("sun")}</button>
    </div>
  </aside>
  <button class="k-scrim" type="button" aria-label="Close the menu" tabindex="-1"></button>

  <header class="k-top">
    <button class="k-icon-btn k-only-phone" type="button" data-nav-open aria-label="Open the menu" aria-expanded="false">${icon("menu")}</button>
    <nav class="k-crumbs" aria-label="Where you are"><a href="${esc(ctx.homePath)}">${esc(ctx.hostName)}</a>${icon("chevron-right")}<a href="${esc(ctx.pagePath)}">Spend</a>${icon("chevron-right")}<span aria-current="page">${esc(crumb)}</span></nav>
  </header>

  <div class="k-sheet">
    <main class="k-main" id="main">
${main}
    </main>
  </div>
  <div class="k-rim" aria-hidden="true"></div>

  <nav class="k-dock" aria-label="Places">
    ${ctx.nav ? ctx.nav.dock : `<a href="${esc(ctx.homePath)}">${icon("house")}Home</a>
    <a href="${esc(ctx.pagePath)}" aria-current="page">${icon("chart-column")}Spend</a>`}
  </nav>
</div>
${after}
</body>
</html>
`;
}

const monthHref = (ctx: PageContext, m: string, current: string) => (m === current ? ctx.pagePath : `${ctx.pagePath}?m=${m}`);

/** "Spend, November": the glance, where the month went, every item, and tokens apart. */
export function renderPage(view: MonthView, ctx: PageContext): string {
  const label = view.label;
  const title = `Spend, ${label}`;
  const seg = `<nav class="k-seg" aria-label="Month">${view.months.map((m) =>
    `<a href="${esc(monthHref(ctx, m, view.current_month))}"${m === view.month ? ' aria-current="page"' : ""}>${esc(monthShort(m))}</a>`).join("")}</nav>`;
  const tools = [
    seg,
    ctx.can.write ? `<button class="k-btn" type="button" data-drawer="spend-add">${icon("plus")}Add a cost</button>` : "",
    ctx.can.manage ? `<button class="k-btn" type="button" data-kind="ghost" data-drawer="spend-import">${icon("file-text")}Import</button>` : "",
    `<a class="k-btn" data-kind="primary" href="${esc(`${ctx.apiBase}/export?m=${view.month}`)}" download>${icon("arrow-up-right")}Export ${esc(label)}</a>`,
  ].filter(Boolean).join("\n          ");

  const main = `      <div class="k-page-head" data-band="head">
        <div>
          <h1>${esc(title)}</h1>
          <p>Money out, in pounds at the ECB rate for its day. Plan tokens are shown apart, at list price.</p>
        </div>
        <div class="k-band-tools">
          ${tools}
        </div>
      </div>
${notes(view)}
${glance(view)}
${limitsBand(view)}
${wasteBand(view)}
${where(view)}
${itemsBand(view)}
${usageBand(view)}`;

  const dialogs = [
    ctx.can.write ? addDialog(view, ctx) : "",
    ctx.can.manage ? importDialog(ctx) : "",
    ...view.groups.flatMap((g) => g.items.map((it) => itemDialog(it, view, ctx))),
  ].join("\n");
  return shell(ctx, title, label, main, dialogs + `\n<script type="application/json" id="spend-page">${JSON.stringify({ api: ctx.apiBase, today: view.today }).replace(/</g, "\\u003c")}</script>`);
}

function notes(view: MonthView): string {
  const out: string[] = [];
  if (view.fx.error) {
    out.push(`<div class="k-note" data-tone="bad" role="alert">${icon("octagon-alert")}<span><b>The FX source didn't answer.</b> ${esc(view.fx.error)}. Charges keep "no rate yet" until it does; it is asked again within the hour.</span></div>`);
  }
  if (view.spent.no_rate) {
    const unquoted = view.fx.unquoted ?? [];
    const why = !view.fx.on ? "FX is off on this host (SPEND_FX_URL=off)."
      : unquoted.length ? `The ECB does not quote ${unquoted.join(", ")}, so charges in ${unquoted.length === 1 ? "it" : "them"} keep "no rate yet"; the source is asked again tomorrow.`
      : "The ECB publishes once a day at 16:00 CET; a weekend charge takes Friday's.";
    out.push(`<div class="k-note" data-tone="warn">${icon("clock")}<span><b>${view.spent.no_rate} charge${view.spent.no_rate === 1 ? " has" : "s have"} no rate yet</b> (${esc(moneyList(view.spent.no_rate_original))}), so ${view.spent.no_rate === 1 ? "it is" : "they are"} not in the pounds below. ${esc(why)}</span></div>`);
  }
  return out.length ? `      <section class="k-band" data-band="notes" aria-label="Notes">\n        ${out.join("\n        ")}\n      </section>` : "";
}

function glance(view: MonthView): string {
  const spent = view.spent.gbp_minor;
  const spentSub = view.spent.no_rate ? ` · + ${moneyList(view.spent.no_rate_original)} with no rate yet` : "";
  const plans = view.plans;
  const trials = plans.trials;
  const trialNote = trials.length === 1
    ? `+${displayMoney(trials[0]!.minor, trials[0]!.currency)}${perShort(trials[0]!.period) === "/mo" ? "" : " a year"} if the ${trials[0]!.vendor} trial turns paid`
    : trials.length > 1 ? `+${moneyList(trials.map((t) => ({ minor: t.minor, currency: t.currency })))} if ${trials.length} trials turn paid` : "";
  const plansValue = plans.monthly_gbp_minor === null ? "None" : gbp(plans.monthly_gbp_minor) + (plans.no_rate ? "+" : "");
  const plansSub = [trialNote, plans.no_rate ? `${plans.no_rate} without a rate yet` : ""].filter(Boolean).join(" · ");
  const next = view.next_renewal;
  const adds = view.changes.added.length;
  const ends = view.changes.ended.length;
  const more = (n: number) => (n > 1 ? ` and ${n - 1} more` : "");
  const added = view.changes.added;
  const ended = view.changes.ended;
  const changeSub = [
    added[0] ? `${added[0].vendor}${added[0].state === "trial" ? " trial" : ""} added${more(added.length)}` : "",
    ended[0] ? `${ended[0].item} out ${dayLabel(ended[0].on)}${more(ended.length)}` : "",
  ].filter(Boolean).join("; ");
  return `      <section class="k-glance" data-band="glance" aria-label="At a glance">
        <div class="k-stat"${spent === "0" ? " data-zero" : ""}><b>${esc(gbp(spent))}</b><span>Spent in ${esc(view.label)}${esc(spentSub)}</span></div>
        <div class="k-stat"${plans.monthly_gbp_minor === null ? " data-zero" : ""}><b>${esc(plansValue)}</b><span>Plans each month${view.month === view.current_month ? "" : ", today"}${plansSub ? " · " + esc(plansSub) : ""}</span></div>
        <div class="k-stat"${next ? "" : " data-zero"}><b>${next ? esc(dayLabel(next.on, { current: view.today })) : "None"}</b><span>Next renewal${next ? " · " + esc(`${next.item}, ${displayMoney(next.minor, next.currency)}`) : ""}</span></div>
        <div class="k-stat"${adds + ends ? "" : " data-zero"}><b>+${adds} / −${ends}</b><span>Adds and cancels${changeSub ? " · " + esc(changeSub) : ""}</span></div>
      </section>`;
}

function where(view: MonthView): string {
  const total = view.by_kind.reduce((s, k) => s + BigInt(k.gbp_minor), 0n);
  const head = `<div class="k-band-head"><h2 id="where-h">Where ${esc(view.label)} went</h2></div>`;
  if (total === 0n) {
    const why = view.spent.charges ? `${view.spent.charges} charge${view.spent.charges === 1 ? "" : "s"}, none with a rate yet.` : `No charges in ${view.label} yet.`;
    return `      <section class="k-band" data-band="where" aria-labelledby="where-h">
        ${head}
        <div class="k-list"><p class="k-empty">${icon("inbox")}<span>${esc(why)}</span></p></div>
      </section>`;
  }
  const share = (minor: string) => Number((BigInt(minor) * 1000n) / total) / 10;
  const kinds = view.by_kind.filter((k) => BigInt(k.gbp_minor) > 0n);
  const aria = kinds.map((k) => `${k.label} ${Math.round(share(k.gbp_minor))}%`).join(", ");
  const bar = kinds.map((k) => {
    const pct = share(k.gbp_minor);
    return `<span data-series="${k.series}" style="--n:${pct}" title="${esc(`${k.label}: ${gbp(k.gbp_minor)}`)}">${pct >= 12 ? `<b>${Math.round(pct)}%</b>` : ""}</span>`;
  }).join("");
  const legend = kinds.map((k) => `<li class="k-tag"><span class="k-swatch" data-series="${k.series}"></span>${esc(k.label)}&nbsp;<b>${esc(gbp(k.gbp_minor))}</b></li>`).join("");
  return `      <section class="k-band" data-band="where" aria-labelledby="where-h">
        ${head}
        <div class="k-bar" role="img" aria-label="${esc(aria)}">${bar}</div>
        <ul class="k-tags spend-legend" aria-label="By kind">${legend}</ul>
      </section>`;
}

/**
 * Plan limits, on this month only (they are now, not the month's): one row per SISO seat with its 5-hour, week and
 * week's Fable bars, each with its % used and when it resets, then when the seat's numbers were read. A read older
 * than two hours says so, in a note and on its row, and its bars go faint instead of looking fresh.
 */
function limitsBand(view: MonthView): string {
  if (view.month !== view.current_month) return "";
  const l = view.limits;
  const now = new Date(l.at);
  const head = `<div class="k-band-head"><h2 id="limits-h">Plan limits</h2><p>Each seat's own plan, as Claude's usage endpoint reported it to that seat. Times are UTC. A seat at 100% stops until it resets; amber from ${l.warn_at}%, red from ${l.bad_at}%.</p></div>`;
  if (!l.seats.length) {
    return `      <section class="k-band" data-band="limits" aria-labelledby="limits-h">
        ${head}
        <div class="k-list"><p class="k-empty">${icon("inbox")}<span>No seat has sent its limits yet. A seat reads them when its statusline or a prompt runs, and the spend feed brings them here within the hour.</span></p></div>
      </section>`;
  }
  const stale = l.seats.filter((s) => s.stale);
  const staleNote = stale.length
    ? `<div class="k-note" data-tone="warn">${icon("clock")}<span><b>${esc(stale.map((s) => `${s.seat} read ${agoLabel(s.age_min)}`).join(", "))}.</b> Older than ${l.stale_after_min / 60} hours, so ${stale.length === 1 ? "its numbers" : "their numbers"} may be out of date: the seat has not run since${stale.some((s) => s.error) ? ", or its reads are failing" : ""}.</span></div>`
    : "";
  const failed = l.seats.filter((s) => s.error && !s.stale);
  const failNote = failed.length
    ? `<div class="k-note" data-tone="info">${icon("octagon-alert")}<span><b>The newest read failed on ${esc(failed.map((s) => `${s.seat} (${s.error})`).join(", "))}.</b> The numbers shown are the read before it.</span></div>`
    : "";
  const bar = (b: LimitBar) => {
    const used = b.pct === null || b.reset_since ? 0 : Math.min(100, b.pct);
    const value = b.pct === null ? "–" : b.reset_since ? "Reset" : `${b.pct}%`;
    const when = b.pct === null ? "Not reported" : b.reset_since ? "since the read" : b.resets_at ? resetShort(b.resets_at, now) : "no reset time";
    const aria = b.pct === null ? `${b.label}: not reported` : b.reset_since ? `${b.label}: reset since the read` : `${b.label}: ${b.pct}% used${b.resets_at ? `, resets ${resetLong(b.resets_at)}` : ""}`;
    const tone = b.tone === "warn" || b.tone === "bad" ? ` data-tone="${b.tone}"` : "";
    return `<span class="spend-limit"${tone}><span class="spend-limit-top"><span class="spend-limit-name">${esc(b.label)}</span><b class="k-num">${esc(value)}</b><span title="${esc(b.resets_at ? resetLong(b.resets_at) : when)}">${esc(when)}</span></span><span class="k-bar" data-size="s" role="img" aria-label="${esc(aria)}">${used > 0 ? `<span data-tone="${b.tone}" style="--n:${used}"></span>` : ""}${used < 100 ? `<span class="spend-limit-rest" style="--n:${100 - used}"></span>` : ""}</span></span>`;
  };
  const row = (s: SeatLimitView) => {
    const sub = [s.plan, s.machine].filter(Boolean).join(" · ");
    const read = s.stale ? `<span class="spend-stale">Stale, over ${l.stale_after_min / 60} h</span>` : `<span title="${esc(resetLong(s.read_at))}">read ${esc(hourLabel(s.read_at))}</span>`;
    return `<div class="k-row"${s.stale ? " data-stale" : ""}><span class="k-row-text spend-seat"><b>${esc(s.seat)}</b><span>${esc(sub)}</span></span>${s.bars.map(bar).join("")}<span class="k-row-text k-cell-end spend-read"><b>${esc(agoLabel(s.age_min))}</b>${read}</span></div>`;
  };
  return `      <section class="k-band" data-band="limits" aria-labelledby="limits-h">
        ${head}
        ${staleNote}${failNote}
        <div class="k-list spend-limits" style="--cols: minmax(0, 0.8fr) repeat(3, minmax(0, 1fr)) 128px; --cols-phone: repeat(6, minmax(0, 1fr))">
          <div class="k-list-head"><span class="k-label">Seat</span><span class="k-label">5 hours</span><span class="k-label">Week</span><span class="k-label">Week, Fable</span><span class="k-label k-cell-end">Read</span></div>
          ${l.seats.map(row).join("\n          ")}
        </div>
      </section>`;
}

/** Dollars as the page writes money; a sum under half a cent that is not nothing says so rather than "$0". */
const usd = (d: Dollars) => (d.cents === "0" && d.micro !== "0" ? "under $0.01" : displayMoney(d.cents, "USD"));
const pct = (n: number) => `${n.toFixed(1)}%`;
const count = (n: number) => n.toLocaleString("en-GB");
/** "Name · $1.23" for the first cause, then "Next $0.45 · Third $0.12 · 3 more" for the rest. */
function causes(list: Array<Dollars & { who: string }>, empty: string, shown = 3): { first: string; rest: string } {
  if (!list.length) return { first: empty, rest: "" };
  const [top, ...more] = list;
  const named = more.slice(0, shown - 1).map((w) => `${w.who || "not named"} ${usd(w)}`);
  const left = more.length - named.length;
  return { first: `${top!.who || "not named"} · ${usd(top!)}`, rest: [...named, left > 0 ? `${left} more` : ""].filter(Boolean).join(" · ") };
}

/**
 * Where the plan was wasted: the two biggest kinds of waste in the month's hours, each with its dollars at list price,
 * its share of the plan tokens' worth and who caused it (the owner thread, or what started a run with none), then
 * the runs no owner thread started, then each partner house's one total apart.
 */
function wasteBand(view: MonthView): string {
  const w: WasteView = view.waste;
  const head = (p: string) => `<div class="k-band-head"><h2 id="waste-h">Where the plan was wasted</h2>${p ? `<p>${p}</p>` : ""}</div>`;
  if (!w.span.hours || w.span.from === null || w.span.to === null) {
    return `      <section class="k-band" data-band="waste" aria-labelledby="waste-h">
        ${head("")}
        <div class="k-list"><p class="k-empty">${icon("inbox")}<span>No hour rows from the token ledger for ${esc(view.label)} yet.</span></p></div>
      </section>`;
  }
  const machines = w.span.machines.join(", ");
  const p = `${esc(hourLabel(w.span.from))} – ${esc(hourLabel(w.span.to))} UTC, as read by the token ledger on ${esc(machines)}. Shares are of ${esc(usd(w.own))}, what the plan tokens were worth at list price; one call can count under two kinds.`;
  const stale = w.stale
    ? `<div class="k-note" data-tone="warn">${icon("clock")}<span><b>Nothing read since ${esc(hourLabel(w.span.to))} UTC.</b> The feed has sent no newer hours, so these lines stop there.</span></div>`
    : "";
  const row = (title: string, what: string, c: { first: string; rest: string }, amount: Dollars, share: number) =>
    `<div class="k-row"><span class="k-row-text"><b>${esc(title)}</b><span>${esc(what)}</span></span><span class="k-row-text spend-who"><b title="${esc(c.first)}">${esc(c.first)}</b><span title="${esc(c.rest)}">${esc(c.rest || " ")}</span></span><span class="k-row-text k-cell-end"><b class="k-num">${esc(usd(amount))}</b><span>${esc(pct(share))} of spend</span></span></div>`;
  const lines = w.top.map((l) => row(l.label, l.what, causes(l.who, "nobody named"), l, l.share));
  if (!lines.length) lines.push(`<p class="k-empty">${icon("inbox")}<span>No waste in these hours.</span></p>`);
  const n = w.no_owner;
  if (n) lines.push(row("No owner thread", `${count(n.calls)} calls in runs that no thread started`, causes(n.starters, "not named"), n, n.share));
  const houses = w.houses.length
    ? `<div class="k-note" data-tone="info">${icon("users")}<span><b>Partner houses, the same hours:</b> ${esc(w.houses.map((h) => `${h.client} ${usd(h)}`).join(" · "))}. One total each from their own seats, never split here, and apart from the shares above.</span></div>`
    : "";
  return `      <section class="k-band" data-band="waste" aria-labelledby="waste-h">
        ${head(p)}
        ${stale}
        <div class="k-list spend-waste" style="--cols: minmax(0, 1fr) minmax(0, 1.4fr) 128px; --cols-phone: minmax(0, 1fr) auto">
          <div class="k-list-head"><span class="k-label">Waste</span><span class="k-label">Caused by</span><span class="k-label k-cell-end">At list price</span></div>
          ${lines.join("\n          ")}
        </div>
        ${houses}
      </section>`;
}

/** Worth against cost: "2.5×" at or above the cost, "2% of" below it. */
function ratio(times: number): string {
  if (times >= 1) return `${Math.round(times * 10) / 10}×`;
  const pct = Math.round(times * 100);
  return pct < 1 ? "under 1% of" : `${pct}% of`;
}

/** What an item's Renews cell says. */
function renews(it: Item, view: MonthView): string {
  const c = it.commitment;
  if (!c) {
    if (it.source === "usage") return "daily";
    return it.charges.length > 1 ? `${it.charges.length} charges` : "—";
  }
  if (c.state === "trial") return `${displayMoney(c.amount_minor, c.currency)}${perShort(c.period)} after trial`;
  if (c.state === "cancelling") return c.ended_on ? `ends ${dayLabel(c.ended_on, { current: view.today })}` : "not renewing";
  if (c.state === "ended") return c.ended_on ? `ended ${dayLabel(c.ended_on, { current: view.today })}` : "ended";
  return c.next_on ? dayLabel(c.next_on, { weekday: true, current: view.today }) : "—";
}

function itemState(it: Item): { label: string; tone: string } {
  if (it.commitment) return STATE[it.commitment.state]!;
  if (it.no_rate) return { label: "No rate yet", tone: "warn" };
  return it.source === "usage" ? { label: "Billed", tone: "info" } : { label: "Charged", tone: "idle" };
}

function amountCell(it: Item): string {
  if (!it.charges.length) return "—";
  if (it.gbp_minor === null) return moneyList(it.original);
  return gbp(it.gbp_minor) + (it.no_rate ? "+" : "");
}

const COLS = `--cols: minmax(0, 2fr) minmax(0, 0.9fr) 120px minmax(0, 1fr) 120px; --cols-phone: minmax(0, 1fr) auto auto`;

function itemsBand(view: MonthView): string {
  if (!view.groups.length) {
    return `      <section class="k-band" data-band="items" aria-labelledby="items-h">
        <div class="k-band-head"><h2 id="items-h">Items</h2></div>
        <div class="k-list"><p class="k-empty">${icon("inbox")}<span>Nothing in ${esc(view.label)}. Add a plan seat with its renewal date, or import a file.</span></p></div>
      </section>`;
  }
  const lists = view.groups.map((g) => {
    const rows = g.items.map((it) => {
      const st = itemState(it);
      const sub = [it.vendor, it.client].filter(Boolean).join(" · ");
      return `<button class="k-row" type="button" data-drawer="d-${esc(it.key)}"><span class="k-row-main"><span class="k-swatch" data-series="${g.series}"></span><span class="k-row-text"><b>${esc(it.item)}</b><span>${esc(sub)}</span></span></span><span class="k-row-text k-hide-phone"><span>${esc(sourceLabel(it.source))}</span></span><span class="k-num k-cell-end">${esc(amountCell(it))}</span><span class="k-row-text k-hide-phone"><span>${esc(renews(it, view))}</span></span><span class="k-pill" data-tone="${st.tone}">${esc(st.label)}</span></button>`;
    }).join("\n          ");
    return `        <div class="spend-group">
          <div class="k-bar-head"><h3 id="g-${g.kind}">${esc(g.label)}</h3><span class="k-muted k-num">${esc(gbp(g.gbp_minor))}</span></div>
          <div class="k-list" style="${COLS}">
          <div class="k-list-head"><span class="k-label">Item</span><span class="k-label">Source</span><span class="k-label k-cell-end">${esc(monthShort(view.month))}</span><span class="k-label">Renews</span><span class="k-label">State</span></div>
          ${rows}
          </div>
        </div>`;
  }).join("\n");
  return `      <section class="k-band" data-band="items" aria-labelledby="items-h">
        <div class="k-band-head"><h2 id="items-h">Items</h2></div>
${lists}
      </section>`;
}

const tokens = (n: string | bigint) => {
  const v = Number(n);
  return v >= 1e9 ? `${(v / 1e9).toFixed(1)}B` : v >= 1e6 ? `${(v / 1e6).toFixed(1)}M` : v >= 1e3 ? `${Math.round(v / 1e3)}k` : String(v);
};

function usageBand(view: MonthView): string {
  const stateNotes = view.usage.sources.filter((s) => s.month_rows === 0).map((s) => {
    const last = s.last_day ? ` The last one logged was on ${dayLabel(s.last_day, { current: view.today })}.` : " Nothing has come in from it yet.";
    const what = s.source === "bifrost" ? "no requests logged this month." : s.source === "token-ledger" ? `no plan tokens imported for ${view.label} yet.` : `nothing for ${view.label} yet.`;
    return `<div class="k-note" data-tone="info">${icon("clock")}<span><b>${esc(s.name)}: ${esc(what)}</b>${esc(last)}</span></div>`;
  });
  const lines = [...view.usage.billed, ...view.usage.plan];
  const worth = view.usage.plan_worth.length ? moneyList(view.usage.plan_worth) : null;
  const list = lines.length
    ? `<div class="k-list" style="--cols: minmax(0, 2fr) 110px 130px 110px; --cols-phone: minmax(0, 1fr) auto auto">
          <div class="k-list-head"><span class="k-label">Key · model</span><span class="k-label k-cell-end">Tokens</span><span class="k-label k-cell-end">At list price</span><span class="k-label">Counts as</span></div>
          ${lines.map((u) => {
            const all = BigInt(u.tokens_in) + BigInt(u.tokens_out) + BigInt(u.tokens_cache_read) + BigInt(u.tokens_cache_write);
            return `<div class="k-row"><span class="k-row-text"><b>${esc(u.key)}</b><span>${esc(`${u.provider} · ${u.model} · ${u.days} day${u.days === 1 ? "" : "s"}`)}</span></span><span class="k-num k-cell-end k-hide-phone">${esc(tokens(all))}</span><span class="k-num k-cell-end">${esc(displayMoney(u.value_minor, u.currency))}</span><span class="k-pill" data-tone="${u.billed ? "info" : "idle"}">${u.billed ? "Spent" : "Worth only"}</span></div>`;
          }).join("\n          ")}
        </div>`
    : `<div class="k-list"><p class="k-empty">${icon("inbox")}<span>No token usage for ${esc(view.label)} yet.</span></p></div>`;
  return `      <section class="k-band" data-band="usage" aria-labelledby="usage-h">
        <div class="k-band-head"><h2 id="usage-h">Tokens</h2><p>${worth ? `Plan tokens were worth ${esc(worth)} at API list price; that is not money out. ` : ""}Gateway (API) tokens are real money and are in Spent.</p></div>
        ${stateNotes.join("\n        ")}
        ${list}
      </section>`;
}

function itemDialog(it: Item, view: MonthView, ctx: PageContext): string {
  const id = `d-${it.key}`;
  const c = it.commitment;
  const facts: Array<[string, string]> = [];
  facts.push(["Vendor", it.vendor]);
  if (c) {
    facts.push(["Costs", `${displayMoney(c.amount_minor, c.currency)} ${per(c.period)}${c.state === "trial" ? ", after the trial" : ""}`]);
    facts.push(["Renews", renews(it, view)]);
    facts.push(["State", STATE[c.state]!.label]);
    facts.push(["Started", dayLabel(c.started_on, { current: view.today })]);
  } else {
    facts.push(["Kind", KIND_LABEL[it.kind]]);
  }
  facts.push([`${view.label}`, it.charges.length ? `${amountCell(it)}${it.gbp_minor !== null && it.original.some((m) => m.currency !== "GBP") ? ` (${moneyList(it.original)})` : ""}` : "nothing charged"]);
  if (it.worth) facts.push([`Worth at API list price, ${view.label}`, `${money(it.worth)}${it.worth.times !== null ? `, ${ratio(it.worth.times)} what it costs` : ""} (${tokens(it.worth.tokens)} tokens)`]);
  else if (c?.kind === "plan") facts.push([`Worth at API list price, ${view.label}`, c.usage_key ? `no tokens for ${c.usage_key} yet` : "no usage key set"]);
  facts.push(["Client", it.client || "none"]);
  facts.push(["Source", `${sourceLabel(c ? c.source : it.source)}`]);
  if (it.note) facts.push(["Note", it.note]);
  const charges = it.charges.length
    ? `<table class="k-table"><thead><tr><th>Date</th><th>Amount</th><th>Pounds</th><th>Rate</th></tr></thead><tbody>${it.charges.map((ch) =>
      `<tr><td>${esc(dayLabel(ch.charged_on, { current: view.today }))}</td><td class="k-num" data-label="Amount">${esc(displayMoney(ch.amount_minor, ch.currency))}</td><td class="k-num" data-label="Pounds">${ch.gbp_minor === null ? "no rate yet" : esc(gbp(ch.gbp_minor))}</td><td class="k-num" data-label="Rate">${ch.fx_rate === null ? "—" : esc(`${ch.fx_rate} on ${ch.fx_date}`)}</td></tr>`).join("")}</tbody></table>`
    : "";
  const end = c && ctx.can.write && c.state !== "ended"
    ? `<form class="spend-form" data-spend="end" data-id="${esc(c.id)}">
        <div class="k-field"><label for="${id}-end">End it on</label><input class="k-input" id="${id}-end" name="ended_on" type="date" value="${esc(c.state === "cancelling" && c.ended_on ? c.ended_on : view.today)}" required><small>A day still ahead keeps it until then (cancelling); its charges stop there.</small></div>
        <p class="spend-error" role="alert" hidden></p>
        <div><button class="k-btn" type="submit" data-kind="danger">${icon("x")}End ${esc(it.item)}</button></div>
      </form>`
    : "";
  return `<dialog class="k-drawer" id="${esc(id)}" aria-labelledby="${esc(id)}-h"><div class="k-drawer-head"><h2 id="${esc(id)}-h">${esc(it.item)}</h2><button class="k-icon-btn" type="button" data-close aria-label="Close">${icon("x")}</button></div><div class="k-drawer-body">
  <dl class="k-facts spend-facts">${facts.map(([dt, dd]) => `<dt>${esc(dt)}</dt><dd title="${esc(dd)}">${esc(dd)}</dd>`).join("")}</dl>
  ${charges}
  ${end}
</div></dialog>`;
}

function addDialog(view: MonthView, ctx: PageContext): string {
  const opt = (v: string, label: string, selected = false) => `<option value="${esc(v)}"${selected ? " selected" : ""}>${esc(label)}</option>`;
  const client = ctx.clients.length
    ? `<select class="k-input" id="add-client" name="client">${opt("", "None")}${ctx.clients.map((c) => opt(c, c)).join("")}</select>`
    : `<input class="k-input" id="add-client" name="client" maxlength="60" autocomplete="off">`;
  return `<dialog class="k-drawer" id="spend-add" aria-labelledby="spend-add-h"><div class="k-drawer-head"><h2 id="spend-add-h">Add a cost</h2><button class="k-icon-btn" type="button" data-close aria-label="Close">${icon("x")}</button></div><div class="k-drawer-body">
  <p class="k-muted">A plan seat or a subscription, entered once with its renewal date. Its charges post themselves on each renewal.</p>
  <form class="spend-form" data-spend="add">
    <div class="spend-pair">
      <div class="k-field"><label for="add-vendor">Vendor</label><input class="k-input" id="add-vendor" name="vendor" required maxlength="120" autocomplete="off" placeholder="Anthropic"></div>
      <div class="k-field"><label for="add-item">Item</label><input class="k-input" id="add-item" name="item" required maxlength="200" autocomplete="off" placeholder="Max 20x seat"></div>
    </div>
    <div class="spend-pair">
      <div class="k-field"><label for="add-amount">Amount</label><input class="k-input" id="add-amount" name="amount" required inputmode="decimal" pattern="[0-9]+([.][0-9]{1,3})?" placeholder="200.00"></div>
      <div class="k-field"><label for="add-currency">Currency</label><input class="k-input" id="add-currency" name="currency" required maxlength="3" pattern="[A-Za-z]{3}" value="USD" autocapitalize="characters"></div>
    </div>
    <div class="spend-pair">
      <div class="k-field"><label for="add-period">Every</label><select class="k-input" id="add-period" name="period">${opt("month", "Month", true)}${opt("year", "Year")}</select></div>
      <div class="k-field"><label for="add-kind">Kind</label><select class="k-input" id="add-kind" name="kind">${KINDS.map((k) => opt(k, KIND_LABEL[k], k === "plan")).join("")}</select></div>
    </div>
    <div class="spend-pair">
      <div class="k-field"><label for="add-started">Started on</label><input class="k-input" id="add-started" name="started_on" type="date" required value="${esc(view.today)}"></div>
      <div class="k-field"><label for="add-renews">Renews on</label><input class="k-input" id="add-renews" name="anchor_on" type="date" value="${esc(view.today)}"><small>Any one renewal date.</small></div>
    </div>
    <div class="spend-pair">
      <div class="k-field"><label for="add-state">State</label><select class="k-input" id="add-state" name="state">${opt("active", "Active", true)}${opt("trial", "Trial (not charged yet)")}</select></div>
      <div class="k-field"><label for="add-client">Client</label>${client}</div>
    </div>
    <div class="k-field"><label for="add-usage">Usage key</label><input class="k-input" id="add-usage" name="usage_key" maxlength="200" autocomplete="off" placeholder="the seat's token-ledger login"><small>Optional: shows what its tokens were worth at list price.</small></div>
    <div class="k-field"><label for="add-note">Note</label><input class="k-input" id="add-note" name="note" maxlength="2000" autocomplete="off"></div>
    <p class="spend-error" role="alert" hidden></p>
    <div><button class="k-btn" type="submit">${icon("check")}Add the cost</button></div>
  </form>
</div></dialog>`;
}

function importDialog(ctx: PageContext): string {
  void ctx;
  return `<dialog class="k-drawer" id="spend-import" aria-labelledby="spend-import-h"><div class="k-drawer-head"><h2 id="spend-import-h">Import a file</h2><button class="k-icon-btn" type="button" data-close aria-label="Close">${icon("x")}</button></div><div class="k-drawer-body">
  <p class="k-muted">CSV or JSON. The preview writes nothing; importing writes every row or none. The same file twice changes nothing.</p>
  <form class="spend-form" data-spend="import">
    <div class="k-field"><label for="imp-object">What the file holds</label><select class="k-input" id="imp-object" name="object">
      <option value="commitment">Plans and subscriptions (commitments)</option>
      <option value="charge">Charges</option>
      <option value="usage_day">Usage days</option>
      <option value="bifrost">Bifrost's request log (JSON)</option>
      <option value="token-ledger">token-ledger --rows (JSON)</option>
    </select></div>
    <div class="k-field"><label for="imp-file">File</label><input class="k-input" id="imp-file" name="file" type="file" accept=".csv,.json,.jsonl,text/csv,application/json" required></div>
    <p class="spend-error" role="alert" hidden></p>
    <div><button class="k-btn" type="submit">${icon("file-text")}Preview</button></div>
  </form>
  <div class="spend-preview" hidden></div>
</div></dialog>`;
}

/** The honest failure page: the ledger did not answer (or may not be read here), so no total is shown at all. */
export function renderError(ctx: PageContext, monthName: string, message: string, options: { heading?: string; retry?: boolean } = {}): string {
  const heading = options.heading ?? "The ledger didn't answer.";
  const retry = options.retry ?? true;
  const main = `      <div class="k-page-head" data-band="head"><div><h1>Spend, ${esc(monthName)}</h1><p>Nothing is shown rather than a wrong total.</p></div></div>
      <section class="k-band" data-band="error" aria-label="Error">
        <div class="k-note" data-tone="bad" role="alert">${icon("octagon-alert")}<span><b>${esc(heading)}</b> ${esc(message)}</span>${retry ? `<a class="k-btn" data-size="s" href="">${icon("rotate-cw")}Retry</a>` : ""}</div>
      </section>`;
  return shell(ctx, `Spend, ${monthName}`, monthName, main);
}

/** For the page's month name before the view exists. */
export const nameOfMonth = (m: string, today: string) => monthLabel(m, today);