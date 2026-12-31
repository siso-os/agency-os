// uihub: siso:kit-shell-side, siso:kit-pattern-list, siso:kit-pattern-item
// The People page as an HTML string, in the UI kit's side shell (packages/ui/kit/shells/side.html, as atlas and spend
// build it). Pure. Three tabs, one view at a time: People (everyone the host knows, active first, Lock and Unlock),
// Who may do what (base's role map as a table: a capability a row, a role a column) and You (what you may do).
import type { KitNav } from "@siso-blocks/host";
import type { PeopleData } from "./server.ts";

export type PageContext = {
  hostName: string;
  /** The kit's icon beside the name; none when left out. */
  mark?: string;
  homePath: string;
  user: { id: string; name: string };
  links: { page: string; asset: (name: string) => string; lock: (id: string, active: boolean) => string };
  /** The host's places as the kit's nav (BlockHost.places, kitNav): the same rows as every other page of the host. */
  nav?: KitNav;
};

export type PeopleView = PeopleData & {
  me: PeopleData["people"][number];
  /** The signed-in person may lock and unlock, and the host can. */
  manage: boolean;
  /** The host keeps its people somewhere else, so nobody locks anyone on this page. */
  keptElsewhere: boolean;
  /** The note after a Lock or Unlock (?note=). */
  note: string | null;
};

export const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!);
const i = (name: string, cls = "i") => `<svg class="${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
/** The mark beside the host's name, when the host asks for one: a client's page carries the client's name and no mark of anybody else's. */
const mark = (icon: string | undefined) => (icon ? i(icon, "k-mark") : "");
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";

const NOTES: Record<string, { tone: string; icon: string; text: string }> = {
  locked: { tone: "ok", icon: "lock", text: "Locked. Their sessions ended, and every tool on this box refuses them within 90 seconds." },
  unlocked: { tone: "ok", icon: "circle-check", text: "Unlocked. They can sign in again." },
  self: { tone: "warn", icon: "circle-alert", text: "You cannot lock yourself out." },
  not_found: { tone: "warn", icon: "circle-alert", text: "No such person here." },
  not_here: { tone: "warn", icon: "circle-alert", text: "This host keeps its people elsewhere: lock them there." },
};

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
<script defer src="${esc(ctx.links.asset("kit.js"))}"></script>
</head>`;
}

function shell(ctx: PageContext, o: { title: string; main: string }): string {
  return `${head(`${o.title} · ${ctx.hostName}`, ctx)}
<body class="k">
<a class="k-skip" href="#main">Skip to the page</a>
<div class="k-app" data-nav="hub">
  <aside class="k-nav" aria-label="${esc(ctx.hostName)}">
    <div class="k-brand">
      ${mark(ctx.mark)}
      <b>${esc(ctx.hostName)}</b>
      <button class="k-icon-btn k-only-wide" type="button" data-fold aria-label="Fold the side nav (Ctrl+B)" aria-expanded="true">${i("panel-left")}</button>
    </div>
    <nav class="k-nav-body">
      <span class="k-nav-label">${ctx.nav ? ctx.nav.label : esc(ctx.hostName)}</span>
      ${ctx.nav ? ctx.nav.rows : `<a class="k-nav-row" href="${esc(ctx.homePath)}">${i("house")}<span>Home</span></a>
      <a class="k-nav-row" href="${esc(ctx.links.page)}" aria-current="page">${i("users")}<span>People</span></a>`}
    </nav>
    <div class="k-nav-foot">
      <span class="k-muted">${esc(ctx.user.name)}</span>
      <button class="k-icon-btn" type="button" data-theme-toggle aria-label="Light or dark">${i("sun")}</button>
    </div>
  </aside>
  <button class="k-scrim" type="button" aria-label="Close the menu" tabindex="-1"></button>

  <header class="k-top">
    <button class="k-icon-btn k-only-phone" type="button" data-nav-open aria-label="Open the menu" aria-expanded="false">${i("menu")}</button>
    <nav class="k-crumbs" aria-label="Where you are"><a href="${esc(ctx.homePath)}">${esc(ctx.hostName)}</a>${i("chevron-right")}<span aria-current="page">${esc(o.title)}</span></nav>
  </header>

  <div class="k-sheet">
    <main class="k-main" id="main">
${o.main}
    </main>
  </div>
  <div class="k-rim" aria-hidden="true"></div>

  <nav class="k-dock" aria-label="Places">
    ${ctx.nav ? ctx.nav.dock : `<a href="${esc(ctx.homePath)}">${i("house")}Home</a>
    <a href="${esc(ctx.links.page)}" aria-current="page">${i("users")}People</a>`}
  </nav>
</div>
</body>
</html>
`;
}

function personRow(p: PeopleView["people"][number], v: PeopleView, ctx: PageContext): string {
  const roleWords = p.roles.map((r) => v.roles.find((x) => x.id === r)?.name ?? r).join(", ") || "No role";
  const state = p.active
    ? `<span class="k-pill" data-tone="ok">${i("circle-check")}Can sign in</span>`
    : `<span class="k-pill" data-tone="warn">${i("lock")}Locked</span>`;
  const you = p.id === ctx.user.id;
  const action = !v.manage
    ? "<span></span>"
    : you
      ? `<span class="k-muted k-cell-end">You</span>`
      : `<form class="k-cell-end" method="post" action="${esc(ctx.links.lock(p.id, !p.active))}"><button class="k-btn" type="submit"${p.active ? ' data-kind="ghost"' : ""} aria-label="${p.active ? "Lock" : "Unlock"} ${esc(p.name || p.username)}">${i(p.active ? "lock" : "key")}${p.active ? "Lock" : "Unlock"}</button></form>`;
  return `<div class="k-row"><span class="k-row-main"><span class="k-avatar">${esc(initials(p.name || p.username))}</span><span class="k-row-text"><b>${esc(p.name || p.username)}</b><span>${esc(p.username)} · ${esc(roleWords)}</span></span></span>${state}<span class="k-row-text k-hide-phone"><span>${esc(plural(p.capabilities.length, "thing"))} they may do</span></span>${action}</div>`;
}

function peopleView(v: PeopleView, ctx: PageContext): string {
  const cols = `--cols: minmax(220px, 1.4fr) 132px minmax(0, 1fr) 112px; --cols-phone: minmax(0, 1fr) auto${v.manage ? " auto" : ""}`;
  const head = `<div class="k-list-head"><span class="k-label">Person</span><span class="k-label">State</span><span class="k-label k-hide-phone">May do</span><span class="k-label k-cell-end">${v.manage ? "Lock" : ""}</span></div>`;
  // Who can sign in is the list. The locked (a box's proofs lock every test account they make, and nobody is deleted,
  // so there can be hundreds) open in place from one button, the kit's k-more. After a Lock the note says so.
  const active = v.people.filter((p) => p.active);
  const locked = v.people.filter((p) => !p.active);
  const fold = locked.length
    ? `<details class="k-more" data-band="locked"><summary class="k-btn">${i("lock")}Show ${esc(plural(locked.length, "locked person", "locked people"))}</summary><div class="k-list" style="${cols}">${head}${locked.map((p) => personRow(p, v, ctx)).join("")}</div></details>`
    : "";
  return `<section class="k-view" id="people" role="tabpanel" aria-labelledby="t-people" data-band="people">
          <div class="k-list" style="${cols}">${head}${active.map((p) => personRow(p, v, ctx)).join("")}</div>
          ${fold}
          <p class="k-muted">${v.manage ? "A person you lock is signed out now, and every tool on this box refuses them within 90 seconds. Nobody is deleted." : v.keptElsewhere ? `People are locked and unlocked where ${esc(ctx.hostName)} keeps them, not on this page.` : "Only an owner can lock or unlock people here."}</p>
        </section>`;
}

function mapView(v: PeopleView): string {
  const ths = v.roles.map((r) => `<th scope="col" title="${esc(r.about)}">${esc(r.name)}</th>`).join("");
  const rows = v.capabilities.map((c) => {
    const cells = v.roles.map((r) => {
      const yes = r.capabilities.includes(c.id);
      return `<td data-label="${esc(r.name)}">${yes ? `${i("check")}<span class="k-sr">yes</span>` : `<span class="k-muted" aria-label="no">–</span>`}</td>`;
    }).join("");
    return `<tr><td><code>${esc(c.id)}</code><br><span class="k-muted">${esc(c.about)}</span></td>${cells}</tr>`;
  }).join("\n");
  // On a phone eight role columns become eight labels per capability (6.7 screens): there, one row a capability says
  // which roles hold it, in one line. The wrappers carry k-only-wide / k-only-phone because the kit's table and list
  // set their own display, which would win over those classes on the table or list itself.
  const phoneRows = v.capabilities.map((c) => {
    const who = v.roles.filter((r) => r.capabilities.includes(c.id)).map((r) => r.name);
    return `<div class="k-row"><span class="k-row-text"><b><code>${esc(c.id)}</code></b><span data-wrap>${esc(c.about)}</span><span data-wrap>${who.length ? esc(who.join(" · ")) : "No role holds it"}</span></span></div>`;
  }).join("");
  const source = v.map === "host"
    ? "The role map ships in base (host/access.json); this box loads it, and every block asks it. A capability that is not in it is refused."
    : "This host has not loaded base's role map: each capability is asked of the host's own rules.";
  return `<section class="k-view" id="map" role="tabpanel" aria-labelledby="t-map" hidden data-band="map">
          <p class="k-muted">${esc(source)}</p>
          <div class="k-only-wide">
          <table class="k-table">
            <thead><tr><th scope="col">Capability</th>${ths}</tr></thead>
            <tbody>
${rows}
            </tbody>
          </table>
          </div>
          <div class="k-only-phone" data-map="phone"><div class="k-list" style="--cols-phone: minmax(0, 1fr)">${phoneRows}</div></div>
        </section>`;
}

function youView(v: PeopleView): string {
  const mine = new Set(v.me.capabilities);
  const held = v.capabilities.filter((c) => mine.has(c.id));
  const list = held.length
    ? `<ul class="k-checks">${held.map((c) => `<li class="k-check" data-tone="ok">${i("circle-check")}<p><b>${esc(c.about)}.</b> <code class="k-mono">${esc(c.id)}</code></p></li>`).join("")}</ul>`
    : `<p class="k-empty">${i("lock")}<span>Your roles hold nothing on this box.</span></p>`;
  return `<section class="k-view" id="you" role="tabpanel" aria-labelledby="t-you" hidden data-band="you">${list}</section>`;
}

export function renderPeople(v: PeopleView, ctx: PageContext): string {
  const active = v.people.filter((p) => p.active).length;
  const locked = v.people.length - active;
  const myRoles = v.me.roles.map((r) => v.roles.find((x) => x.id === r)?.name ?? r).join(", ") || "no role";
  const note = v.note && NOTES[v.note] ? `<p class="k-note" data-tone="${NOTES[v.note]!.tone}" role="status">${i(NOTES[v.note]!.icon)}<span>${esc(NOTES[v.note]!.text)}</span></p>` : "";
  const main = `      <div class="k-page-head" data-band="head">
        <div><h1>People</h1><p>${esc(plural(active, "person", "people"))} can sign in to ${esc(ctx.hostName)}${locked ? `; ${locked} locked` : ""}. You are ${esc(ctx.user.name)} (${esc(myRoles)}).</p></div>
      </div>
      ${note}
      <div class="k-tabs" role="tablist" aria-label="People">
        <button class="k-tab" role="tab" type="button" id="t-people" aria-controls="people" aria-selected="true">${i("users")}People <span class="k-count">${v.people.length}</span></button>
        <button class="k-tab" role="tab" type="button" id="t-map" aria-controls="map" aria-selected="false">${i("layout-grid")}Who may do what</button>
        <button class="k-tab" role="tab" type="button" id="t-you" aria-controls="you" aria-selected="false">${i("user")}You <span class="k-count">${v.me.capabilities.length}</span></button>
      </div>
      ${peopleView(v, ctx)}
      ${mapView(v)}
      ${youView(v)}`;
  return shell(ctx, { title: "People", main });
}

export function renderForbidden(ctx: PageContext): string {
  const main = `      <div class="k-page-head" data-band="head"><div><h1>Not open to you</h1><p>Your account can't open People here: it needs the people.read permission. Ask whoever runs this box to add it.</p></div></div>
      <p class="k-empty">${i("lock")}<span><a class="k-link" href="${esc(ctx.homePath)}">Back to ${esc(ctx.hostName)}</a></span></p>`;
  return shell(ctx, { title: "Not open to you", main });
}
