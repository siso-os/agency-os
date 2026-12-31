#!/usr/bin/env node
// atlas-agent: drives the Atlas block the way a visitor does, with no browser. It mounts the real block on Hono with a
// stand-in host (bearer tokens for sessions, a stand-in spend block), sends the same requests a browser would, and reads
// the pages back as text. Feature ids and journeys are the ones in ../FEATURE-MAP.md.
//
//   node atlas/verify/atlas-agent.mjs <command> [options]        (from packages/siso-blocks; Node 22.18 or newer)
//
// Commands
//   doctor                     is this checkout worth driving? Node, hono, the kit's files, the house folder
//   features                   the feature ids and what each proves
//   page <path> [--as who]     GET a page (/b/atlas, /b/atlas/run/<day>) and print it as text: status, headings,
//                              glance numbers, notes, hours, owners, day links. who: ceo | viewer | bot | none
//   api <path> [--as who]      GET an API route (/api/b/atlas/goals | days | day?day=) and print status and JSON
//   check [ids...]             run each feature's journey (all by default); one line per step, then PASS n/m
//
// Options
//   --dir <folder>             a house folder (default: the fixture house, test/fixtures/house). With --dir, journeys
//                              check that pages and the API agree; fixture facts (counts, names) are checked only on
//                              the fixture.
//   --spend answers|absent|forbidden   what the stand-in spend block does (default: answers on the fixture, absent
//                              with --dir, so tokens come from the folder's usage.json)
//   --now <ISO time>           the clock (default 2026-11-15T10:00:00Z on the fixture, the real clock with --dir)
//   --proof <file>             with check: write every step and what it observed as JSON to <file>
//   --json                     print JSON instead of text
//
// Exit 0 passed, 1 a journey step or a doctor check failed, 2 asked wrong.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const BLOCK = resolve(HERE, "..");
const FIXTURE = join(BLOCK, "test/fixtures/house");
const BARE = join(BLOCK, "test/fixtures/bare");
const WRAPPED = join(BLOCK, "test/fixtures/wrapped");
const FIXTURE_NOW = "2026-11-15T10:00:00Z";
const USAGE = "usage: atlas-agent.mjs doctor | features | page <path> [--as who] | api <path> [--as who] | check [ids...] [--dir <folder>] [--spend answers|absent|forbidden] [--now <iso>] [--proof <file>] [--json]";

const argv = process.argv.slice(2);
const VALUED = new Set(["--dir", "--spend", "--now", "--proof", "--as"]);
const opts = {};
const words = [];
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (VALUED.has(a)) {
    const v = argv[++i];
    if (v === undefined || v.startsWith("--")) bad(`${a} needs a value`);
    opts[a.slice(2)] = v;
  } else if (a === "--json") opts.json = true;
  else if (a.startsWith("--")) bad(`unknown option ${a}`);
  else words.push(a);
}
const [command, ...rest] = words;
function bad(why) {
  console.error(`atlas-agent: ${why}\n${USAGE}`);
  process.exit(2);
}
if (!command) bad("no command");
if (opts.spend && !["answers", "absent", "forbidden"].includes(opts.spend)) bad("--spend is answers, absent or forbidden");
if (opts.now && Number.isNaN(Date.parse(opts.now))) bad("--now is an ISO time");
if (opts.as && !["ceo", "viewer", "bot", "none"].includes(opts.as)) bad("--as is ceo, viewer, bot or none");

const onFixture = !opts.dir;
const DIR = opts.dir ? resolve(opts.dir) : FIXTURE;
const SPEND = opts.spend ?? (onFixture ? "answers" : "absent");
const NOW = new Date(opts.now ?? (onFixture ? FIXTURE_NOW : new Date().toISOString()));

// ---------- the features (FEATURE-MAP.md keeps the words; these ids must match its headings) ----------
const FEATURES = {
  house: "The house page: the glance, the goals in bands and the days, each number the same as the API's",
  day: "One day hour by hour: its records by owner and kind, its neighbours, the newest day at /run, and a 404 for a day that is not one",
  tokens: "Tokens and money: from the spend block, from usage.json when there is none, and 'Tokens not read' when spend refuses",
  states: "Every state says what it is: rows left out and duplicates counted, no records yet, a file that is not JSON, an unknown zone",
  access: "Who may look: no session goes to sign in, no atlas.read gets a 403, the API answers 401, 403 and 422",
  static: "The static site: scripts/build.mjs writes the same pages from the same code, with no sign-in parts",
};

// ---------- the bench: the real block on Hono, with a stand-in host ----------
const USERS = {
  ceo: { id: "1", username: "owner", name: "Owner One", roles: ["CEO"] },
  viewer: { id: "2", username: "reader", name: "Reader Two", roles: ["VIEWER"] },
  bot: { id: "3", username: "bot", name: "A Bot", roles: ["BOT"] },
};
const can = (user, capability) => user.roles.includes("CEO") || (!user.roles.includes("BOT") && capability.endsWith(".read"));
const SPEND_ANSWER = {
  data: {
    from: "2025-11-15", to: "2026-11-15", client: "Maple Street", by: "client", time_zone: "Europe/London",
    days: [{ day: "2026-11-14", client: "Maple Street", billed: true, currency: "GBP", tokens_in: "5000000", tokens_out: "0", tokens_cache_read: "0", tokens_cache_write: "0", requests: "9", value_minor: "700" }],
  },
};

async function bench({ dir = DIR, spend = SPEND, now = NOW } = {}) {
  const { Hono } = await import("hono");
  const { createAtlasBlock } = await import("../src/server.ts");
  const app = new Hono();
  const userOf = (c) => USERS[c.req.header("authorization")?.replace(/^Bearer /, "") ?? ""];
  app.use("/api/*", async (c, next) => {
    const user = userOf(c);
    if (!user) return c.json({ detail: "Not signed in" }, 401);
    c.set("user", user);
    await next();
  });
  app.use("/b/*", async (c, next) => {
    const user = userOf(c);
    if (user) c.set("user", user);
    await next();
  });
  if (spend !== "absent") app.get("/api/b/spend/usage", (c) => (spend === "forbidden" ? c.json({ detail: "no" }, 403) : c.json(SPEND_ANSWER)));
  app.notFound((c) => c.json({ detail: "Not found" }, 404));
  const host = { pool: null, user: (c) => c.get("user") ?? null, can };
  createAtlasBlock({ dir, env: {}, now: () => now }).mount(app, host);
  return async (path, who = "viewer") => {
    const res = await app.request(`http://box${path}`, { headers: who && who !== "none" ? { authorization: `Bearer ${who}` } : {} });
    const type = res.headers.get("content-type") ?? "";
    const body = type.includes("json") ? await res.json() : await res.text();
    return { status: res.status, headers: res.headers, body };
  };
}

// ---------- reading a page as text: what an agent reads instead of a screenshot ----------
const unescape = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
const plain = (s) => unescape(s.replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
const all = (html, re) => [...html.matchAll(re)].map((m) => plain(m[1]));
function outline(html) {
  return {
    title: all(html, /<title>([\s\S]*?)<\/title>/g)[0] ?? null,
    h1: all(html, /<h1[^>]*>([\s\S]*?)<\/h1>/g),
    bands: all(html, /<h2[^>]*>([\s\S]*?)<\/h2>/g),
    glance: [...html.matchAll(/<b>([^<]*)<\/b><span>([^<]*)<\/span>/g)].map((m) => `${unescape(m[1])} ${unescape(m[2])}`),
    notes: all(html, /<p class="k-note"[^>]*>([\s\S]*?)<\/p>/g),
    hours: [...html.matchAll(/<span class="r-hour-at">([^<]*)<\/span><span class="k-muted">([^<]*)<\/span>/g)].map((m) => `${m[1]} ${unescape(m[2])}`),
    owners: [...new Set(all(html, /<span class="r-name">([\s\S]*?)<\/span>/g))],
    dayLinks: [...new Set([...html.matchAll(/href="[^"]*\/run\/(\d{4}-\d{2}-\d{2})\/?"/g)].map((m) => m[1]))],
    nav: [...html.matchAll(/<a class="k-nav-row" href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => `${plain(m[2])} → ${unescape(m[1])}`),
  };
}
const glanceNum = (o, label) => {
  const line = o.glance.find((g) => g.slice(g.indexOf(" ") + 1).startsWith(label));
  return line ? line.slice(0, line.indexOf(" ")) : null;
};
const bandCount = (o, name) => {
  const b = o.bands.find((x) => x.startsWith(name));
  return b ? Number(b.slice(name.length).trim()) : null;
};
function printOutline(status, o, location) {
  console.log(`status ${status}${location ? ` → ${location}` : ""}`);
  for (const [k, v] of Object.entries(o)) {
    if (Array.isArray(v) ? v.length === 0 : v == null) continue;
    console.log(`${k}: ${Array.isArray(v) ? v.join(" | ") : v}`);
  }
}

// ---------- the journeys ----------
// Each step is [name, ok, observed]. A journey reads what a visitor would see and compares it with the API's numbers.
// On the fixture it also checks the made-up shop's known facts (README: three days, all four kinds, two owners, three
// rows to leave out, one duplicate).
const journeys = {
  async house() {
    const get = await bench();
    const steps = [];
    const page = await get("/b/atlas", "viewer");
    const o = outline(String(page.body));
    const goals = (await get("/api/b/atlas/goals", "viewer")).body.data;
    const days = (await get("/api/b/atlas/days", "viewer")).body.data;
    steps.push(["page answers 200 with the house's name as its heading", page.status === 200 && o.h1[0] === goals.name, `${page.status} h1="${o.h1[0]}" api name="${goals.name}"`]);
    if (goals.counts) {
      const c = goals.counts;
      steps.push(["glance 'goals in work' = API doing", glanceNum(o, "goals in work") === String(c.doing), `page ${glanceNum(o, "goals in work")} api ${c.doing}`]);
      steps.push(["glance 'need you' = API you + subsYou", glanceNum(o, "need you") === String(c.you + c.subsYou), `page ${glanceNum(o, "need you")} api ${c.you}+${c.subsYou}`]);
      steps.push(["band 'Done' = API done", bandCount(o, "Done") === c.done, `page ${bandCount(o, "Done")} api ${c.done}`]);
    }
    const shown = days.days.map((d) => d.day);
    steps.push(["day by day links every day the API lists", shown.every((d) => o.dayLinks.includes(d)), `api ${shown.join(",") || "none"} page ${o.dayLinks.join(",") || "none"}`]);
    if (onFixture) {
      steps.push(["fixture: Maple Street Tiles, bands 2/2/3/2", o.h1[0] === "Maple Street Tiles" && [bandCount(o, "Needs you"), bandCount(o, "In work"), bandCount(o, "On the horizon"), bandCount(o, "Done")].join("/") === "2/2/3/2", o.bands.slice(0, 4).join(" | ")]);
      steps.push(["fixture: 42 records in the last 7 days", glanceNum(o, "records in the last 7 days") === "42", glanceNum(o, "records in the last 7 days")]);
    }
    return steps;
  },

  async day() {
    const get = await bench();
    const steps = [];
    const days = (await get("/api/b/atlas/days", "viewer")).body.data;
    const newest = days.newest;
    const api = (await get(`/api/b/atlas/day?day=${newest}`, "viewer")).body.data;
    const page = await get(`/b/atlas/run/${newest}`, "viewer");
    const o = outline(String(page.body));
    steps.push([`/run/${newest} answers 200`, page.status === 200, `${page.status} h1="${o.h1[0]}"`]);
    steps.push(["glance records = API counts.rows", glanceNum(o, "records:") === String(api.counts.rows), `page ${glanceNum(o, "records:")} api ${api.counts.rows}`]);
    steps.push(["glance owners at work = API owners", glanceNum(o, "owners at work") === String(api.owners) || (api.owners === 0 && glanceNum(o, "owners at work") === null), `page ${glanceNum(o, "owners at work")} api ${api.owners}`]);
    const hourRows = o.hours.reduce((n, h) => n + Number(/(\d+) records?/.exec(h)?.[1] ?? 0), 0);
    const untimed = api.rows.filter((r) => r.at === null).length;
    steps.push(["the hour groups and the no-time group hold every record of the day", hourRows === api.counts.rows, `groups ${o.hours.length}, rows in them ${hourRows}, api ${api.counts.rows} (${untimed} with no time)`]);
    if (api.prev) steps.push(["links the day before", o.dayLinks.includes(api.prev), `prev ${api.prev}`]);
    steps.push(["the side nav links back to the house page", o.nav.some((n) => n.endsWith(` → /b/atlas`)), o.nav.join(" | ") || "no side nav"]);
    const run = outline(String((await get("/b/atlas/run", "viewer")).body));
    steps.push(["/run draws the newest day", run.h1[0] === o.h1[0], `/run h1="${run.h1[0]}"`]);
    const missing = await get("/b/atlas/run/not-a-day", "viewer");
    steps.push(["a day that is not one answers 404 'No such day'", missing.status === 404 && String(missing.body).includes("No such day"), `${missing.status}`]);
    if (onFixture) steps.push(["fixture: 2026-11-14 has 17 records, 2 owners, prev 2026-11-13", newest === "2026-11-14" && api.counts.rows === 17 && api.owners === 2 && api.prev === "2026-11-13", `${newest} ${api.counts.rows} ${api.owners} ${api.prev}`]);
    return steps;
  },

  async tokens() {
    const steps = [];
    const day = (await (await bench())("/api/b/atlas/days", "viewer")).body.data.newest;
    if (onFixture) {
      const fromSpend = outline(String((await (await bench({ spend: "answers" }))(`/b/atlas/run/${day}`, "ceo")).body));
      steps.push(["spend answers: 5.0M tokens on the day, £7 billed", glanceNum(fromSpend, "tokens on the day") === "5.0M" && glanceNum(fromSpend, "billed") === "£7", fromSpend.glance.slice(2, 4).join(" | ")]);
      const fromFile = await bench({ spend: "absent" });
      const api = (await fromFile(`/api/b/atlas/day?day=${day}`, "ceo")).body.data;
      const filePage = outline(String((await fromFile(`/b/atlas/run/${day}`, "ceo")).body));
      steps.push(["no spend block: tokens from usage.json, €0.40 billed", api.tokens.source === "file" && glanceNum(filePage, "billed") === "€0.40", `source ${api.tokens.source}, page ${glanceNum(filePage, "billed")}`]);
    }
    const refused = await bench({ spend: "forbidden" });
    const r = (await refused("/api/b/atlas/days", "viewer")).body.data;
    const home = outline(String((await refused("/b/atlas", "viewer")).body));
    const said = home.notes.some((n) => n.startsWith("Tokens not read."));
    steps.push(["spend refuses: API says not_read and the page says 'Tokens not read.'", r.tokens.state === (r.folder === "ok" ? "not_read" : "none") && said === (r.tokens.state === "not_read"), `api ${JSON.stringify(r.tokens)} note ${said}`]);
    const own = (await (await bench())("/api/b/atlas/days", "viewer")).body.data;
    steps.push([`tokens state with spend ${SPEND} is one the page can name`, ["ok", "none", "not_read"].includes(own.tokens.state), JSON.stringify(own.tokens)]);
    return steps;
  },

  async states() {
    const steps = [];
    const get = await bench();
    const days = (await get("/api/b/atlas/days", "viewer")).body.data;
    const home = outline(String((await get("/b/atlas", "viewer")).body));
    const leftNote = home.notes.find((n) => / left out\./.test(n));
    steps.push(["rows left out: the page's count = the API's", days.left_out === 0 ? !leftNote : leftNote?.startsWith(`${days.left_out} row`), `api ${days.left_out}, note "${leftNote ?? "none"}"`]);
    if (onFixture) {
      steps.push(["fixture: 42 rows, 3 left out, 1 duplicate drawn once", days.rows === 42 && days.left_out === 3 && days.duplicates === 1, `${days.rows} ${days.left_out} ${days.duplicates}`]);
      const bare = outline(String((await (await bench({ dir: BARE }))("/b/atlas", "viewer")).body));
      steps.push(["a folder with no records says 'No records yet.'", bare.notes.some((n) => n.startsWith("No records yet.")), bare.notes.join(" | ") || "no notes"]);
      const wrapped = outline(String((await (await bench({ dir: WRAPPED }))("/b/atlas", "viewer")).body));
      steps.push(["a file that is not JSON and an unknown zone are named", wrapped.notes.some((n) => /could not be read\./.test(n)) && wrapped.notes.some((n) => /which this server does not know/.test(n)), wrapped.notes.map((n) => n.slice(0, 60)).join(" | ")]);
      const unset = outline(String((await (await bench({ dir: null }))("/b/atlas", "viewer")).body));
      steps.push(["no folder set says so", unset.notes.some((n) => n.startsWith("No Atlas folder is set.")), unset.notes[0] ?? "no notes"]);
    }
    return steps;
  },

  async access() {
    const get = await bench();
    const steps = [];
    const anon = await get("/b/atlas/run/2026-11-14", "none");
    steps.push(["no session: 302 to sign in, and back after", anon.status === 302 && anon.headers.get("location") === "/sign-in?next=%2Fb%2Fatlas%2Frun%2F2026-11-14", `${anon.status} ${anon.headers.get("location")}`]);
    const bot = await get("/b/atlas", "bot");
    steps.push(["no atlas.read: a plain 403 that names the permission", bot.status === 403 && String(bot.body).includes("needs the atlas.read permission"), `${bot.status}`]);
    const ok = await get("/b/atlas", "viewer");
    steps.push(["a reader's page is never framed and never cached", ok.headers.get("x-frame-options") === "DENY" && ok.headers.get("content-security-policy") === "frame-ancestors 'none'" && ok.headers.get("cache-control") === "no-store", `${ok.headers.get("x-frame-options")} / ${ok.headers.get("cache-control")}`]);
    const codes = [];
    for (const path of ["/api/b/atlas/goals", "/api/b/atlas/days", "/api/b/atlas/day?day=2026-11-14"]) codes.push(`${(await get(path, "none")).status}/${(await get(path, "bot")).status}`);
    steps.push(["API: 401 with no session, 403 without atlas.read, on every route", codes.every((c) => c === "401/403"), codes.join(" ")]);
    const notDay = await get("/api/b/atlas/day?day=2026-02-30", "ceo");
    steps.push(["API: 422 for a day that is not a day", notDay.status === 422 && notDay.body?.error?.code === "INVALID_REQUEST", `${notDay.status} ${notDay.body?.error?.code}`]);
    return steps;
  },

  async static() {
    const steps = [];
    const out = mkdtempSync(join(tmpdir(), "atlas-agent-site-"));
    try {
      const today = NOW.toISOString().slice(0, 10);
      const r = spawnSync(process.execPath, [join(BLOCK, "scripts/build.mjs"), "--dir", DIR, "--out", out, "--today", today], { encoding: "utf8", timeout: 60_000 });
      steps.push(["build.mjs exits 0 and says what it wrote", r.status === 0 && /pages written/.test(r.stdout), (r.stdout || r.stderr).trim()]);
      if (r.status === 0) {
        const site = outline(readFileSync(join(out, "index.html"), "utf8"));
        const box = outline(String((await (await bench({ spend: "absent" }))("/b/atlas", "viewer")).body));
        steps.push(["the static home has the box page's heading and bands", site.h1[0] === box.h1[0] && site.bands.join("|") === box.bands.join("|"), `site "${site.h1[0]}" ${site.bands.length} bands, box "${box.h1[0]}" ${box.bands.length} bands`]);
        const html = readFileSync(join(out, "index.html"), "utf8");
        steps.push(["no sign-in parts in a static page", !/sign-in|Sign out/i.test(html), /sign-in|Sign out/i.test(html) ? "found sign-in text" : "none"]);
      }
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
    return steps;
  },
};

// ---------- commands ----------
async function doctor() {
  const checks = [];
  const [major, minor] = process.versions.node.split(".").map(Number);
  checks.push(["node runs .ts directly (22.18 or newer)", major > 22 || (major === 22 && minor >= 18), process.versions.node]);
  let hono = false;
  try {
    await import("hono");
    hono = true;
  } catch {}
  checks.push(["hono resolves (npm ci in the blocks package)", hono, hono ? "ok" : "missing"]);
  let kit = null;
  try {
    const { defaultKitDir } = await import("../src/settings.ts");
    kit = process.env.ATLAS_KIT_DIR?.trim() || defaultKitDir();
  } catch (error) {
    kit = `error: ${error.message}`;
  }
  checks.push(["the kit's siso.css and siso.js are there", ["siso.css", "siso.js"].every((f) => existsSync(join(kit, f))), kit]);
  let folder = "unknown";
  try {
    const { atlasReader } = await import("../src/read.ts");
    const house = atlasReader(DIR).read();
    folder = `${house.folder.state}; atlas.json ${house.config.file.state}; GOALS.md ${house.goals.file.state}; records ${house.records.found ? house.records.set.rows.length + " rows" : "none"}; usage.json ${house.usage.file.state}`;
    checks.push([`the house folder reads (${onFixture ? "fixture" : DIR})`, house.folder.state === "ok", folder]);
  } catch (error) {
    checks.push(["the house folder reads", false, error.message]);
  }
  return checks;
}

function print(lines, json, extra = {}) {
  const passed = lines.filter((l) => l.ok).length;
  if (json) console.log(JSON.stringify({ ...extra, passed, total: lines.length, lines }, null, 2));
  else {
    for (const l of lines) console.log(`${l.ok ? "PASS" : "FAIL"} ${l.feature ? `${l.feature.padEnd(7)} ` : ""}${l.name} — ${l.observed}`);
    console.log(`${passed === lines.length ? "PASS" : "FAIL"} ${passed}/${lines.length}`);
  }
  return passed === lines.length;
}

if (command === "doctor") {
  const lines = (await doctor()).map(([name, ok, observed]) => ({ name, ok, observed }));
  process.exit(print(lines, opts.json) ? 0 : 1);
} else if (command === "features") {
  for (const [id, what] of Object.entries(FEATURES)) console.log(`${id.padEnd(7)} ${what}`);
} else if (command === "page" || command === "api") {
  const path = rest[0];
  if (!path?.startsWith("/")) bad(`${command} needs a path starting with /`);
  const get = await bench();
  const res = await get(path, opts.as ?? "viewer");
  if (command === "api" || typeof res.body !== "string") console.log(`status ${res.status}\n${JSON.stringify(res.body, null, opts.json ? 2 : 0).slice(0, 4000)}`);
  else if (opts.json) console.log(JSON.stringify({ status: res.status, ...outline(res.body) }, null, 2));
  else printOutline(res.status, outline(res.body), res.headers.get("location"));
} else if (command === "check") {
  const ids = rest.length ? rest : Object.keys(journeys);
  const unknown = ids.filter((id) => !journeys[id]);
  if (unknown.length) bad(`no feature ${unknown.join(", ")}; features: ${Object.keys(journeys).join(", ")}`);
  const lines = [];
  for (const id of ids) {
    try {
      for (const [name, ok, observed] of await journeys[id]()) lines.push({ feature: id, name, ok: Boolean(ok), observed: String(observed) });
    } catch (error) {
      lines.push({ feature: id, name: "journey ran", ok: false, observed: error?.stack?.split("\n").slice(0, 2).join(" ") ?? String(error) });
    }
  }
  const meta = { at: new Date().toISOString(), driver: "atlas/verify/atlas-agent.mjs", dir: onFixture ? "test/fixtures/house" : DIR, spend: SPEND, now: NOW.toISOString(), features: ids };
  if (opts.proof) {
    mkdirSync(dirname(resolve(opts.proof)), { recursive: true });
    writeFileSync(resolve(opts.proof), JSON.stringify({ ...meta, passed: lines.filter((l) => l.ok).length, total: lines.length, lines }, null, 2));
  }
  process.exit(print(lines, opts.json, meta) ? 0 : 1);
} else bad(`unknown command ${command}`);
