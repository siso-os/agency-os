// The page at /b/spend: the kit's side shell titled "Spend, <Month>", a redirect to sign-in without a session, honest
// empty and failure states (Bifrost's empty log said plainly), the forms by capability, and the allowlisted assets.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ADMIN, BOT, READER, SEAT, STAFF, bench, readFixture, type Bench } from "./helpers.ts";

const text = (html: string) => html.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<[^>]+>/g, " ").replace(/&#39;/g, "'").replace(/&#34;/g, '"').replace(/&nbsp;/g, " ").replace(/\s+/g, " ");

describe("spend page", () => {
  let b: Bench;
  beforeAll(async () => {
    b = await bench();
  });
  afterAll(async () => {
    await b?.close();
  });
  beforeEach(async () => {
    await b.db.pool.query("TRUNCATE spend.charge, spend.commitment, spend.usage_day, spend.fx_rate, spend.waste_hour, spend.waste_read, spend.seat_limit, spend.audit RESTART IDENTITY CASCADE");
    b.clock.now = new Date("2026-11-14T10:00:00Z");
    b.block.store!.noRate.clear();
  });

  it("without a session it sends you to sign in and back", async () => {
    const r = await b.page(null, "/b/spend?m=2026-10");
    expect(r.status).toBe(302);
    expect(r.headers.get("location")).toBe("/sign-in?next=%2Fb%2Fspend%3Fm%3D2026-10");
  });

  it("empty: the kit shell, 'Spend, November', every state said plainly", async () => {
    const r = await b.page(ADMIN);
    expect(r.status).toBe(200);
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(r.headers.get("content-security-policy")).toBe("frame-ancestors 'none'");
    expect(r.headers.get("x-frame-options")).toBe("DENY");
    const html = await r.text();
    expect(html).toContain('<div class="k-app" data-nav="hub">');
    expect(html).toContain('<aside class="k-nav"');
    expect(html).toContain('<main class="k-main" id="main">');
    expect(html).toContain("<h1>Spend, November</h1>");
    const t = text(html);
    expect(t).toContain("£0 Spent in November");
    expect(t).toContain("None Plans each month");
    expect(t).toContain("None Next renewal");
    expect(t).toContain("No charges in November yet.");
    expect(t).toContain("Nothing in November. Add a plan seat with its renewal date, or import a file.");
    expect(t).toContain("Bifrost: no requests logged this month. Nothing has come in from it yet.");
    expect(t).toContain("Token ledger: no plan tokens imported for November yet.");
    expect(html).toContain('href="/api/b/spend/export?m=2026-11" download');
    expect(t).toContain("Export November");
    expect(html).toContain('data-drawer="spend-add"');
    expect(html).toContain('data-drawer="spend-import"');
    // one primary action on the page
    expect(html.match(/data-kind="primary"/g)).toHaveLength(1);
  });

  it("with a seat, a trial, a charge and usage: the glance, where it went, the rows and their drawers", async () => {
    const api = b.as(ADMIN);
    const seat = await api.data(api.post("/commitments", { ...SEAT, usage_key: "seat-one@example.com" }));
    await api.data(api.post("/commitments", { ...SEAT, vendor: "Sample Labs", item: "Pro seat", amount: "20", started_on: "2026-11-10", anchor_on: "2026-11-24", state: "trial" }));
    await api.data(api.post("/import", { object: "charge", text: readFixture("charges.csv"), commit: true }));
    await api.data(api.post("/import", { object: "token-ledger", text: readFixture("token-ledger-rows.json"), commit: true }));
    await api.data(api.post("/import", { object: "bifrost", text: readFixture("bifrost-logs.json"), commit: true }));
    const html = await (await b.page(ADMIN)).text();
    const t = text(html);
    // 150 + 9.74 + 3.00 + gateway 1.13 + 0.02
    expect(t).toContain("£163.89 Spent in November");
    expect(t).toContain("£150 Plans each month · +$20 if the Sample Labs trial turns paid");
    expect(t).toContain("Thu 3 Dec");
    expect(t).toContain("Next renewal · Team seat, $200");
    expect(t).toContain("+2 / −0 Adds and cancels · Example AI added and 1 more");
    expect(t).toContain("Where November went");
    expect(html).toMatch(/<div class="k-bar" role="img" aria-label="Plans 92%, API tokens 1%, Software 6%, Compute 2%">/);
    for (const kind of ["Plans", "API tokens", "Software", "Compute"]) expect(html).toContain(`>${kind}</h3>`);
    expect(t).toMatch(/Team seat Example AI typed in £150 Thu 3 Dec Active/);
    expect(t).toMatch(/Pro seat Sample Labs typed in — \$20\/mo after trial Trial/);
    // the seat's drawer: what it cost and what its tokens were worth
    const drawer = html.slice(html.indexOf(`id="d-c${seat.id}"`), html.indexOf("</dialog>", html.indexOf(`id="d-c${seat.id}"`)));
    expect(text(drawer)).toContain("Worth at API list price, November $4.23, 2% of what it costs (1.1M tokens)");
    expect(text(drawer)).toContain("November £150 ($200)");
    expect(drawer).toContain('data-spend="end"');
    expect(t).toContain("Plan tokens were worth $6.11 at API list price; that is not money out.");
    expect(t).not.toContain("Bifrost: no requests logged this month");
    expect(t).toContain("Worth only");
    expect(t).toContain("Spent");
  });

  it("where the plan was wasted: the two biggest kinds with dollars, share and who, runs with no owner, partners apart", async () => {
    const api = b.as(ADMIN);
    const empty = text(await (await b.page(ADMIN)).text());
    expect(empty).toContain("Where the plan was wasted No hour rows from the token ledger for November yet.");
    await api.data(api.post("/import", { object: "token-ledger-hours", text: readFixture("waste-hours.json"), commit: true }));
    b.clock.now = new Date("2026-11-14T12:10:00Z");
    const html = await (await b.page(ADMIN)).text();
    const band = html.slice(html.indexOf('data-band="waste"'), html.indexOf("</section>", html.indexOf('data-band="waste"')));
    const t = text(band);
    // the range is what the ledger read (08:30 to 11:30), not the whole hours it held (08:00 to 12:00)
    expect(t).toContain("14 Nov 08:30 – 14 Nov 11:30 UTC, as read by the token ledger on laptop-test. Shares are of $8.33, what the plan tokens were worth at list price; one call can count under two kinds.");
    expect(t).toContain("Waste Caused by At list price");
    expect(t).toMatch(/Long contexts Cache reads past 100k tokens of context, on every call\. Compacting at 100k saves it\. Owner A · \$2\.01 Owner B \$0\.25 \$2\.26 27\.1% of spend/);
    expect(t).toMatch(/Sub-agents on Opus or Fable Helper work that a Haiku does for a fraction of the price\. Owner B · \$0\.90 a tool in \/tmp \$0\.60 \$1\.50 18\.0% of spend/);
    expect(t).toMatch(/No owner thread 21 calls in runs that no thread started a tool in \/tmp · \$1\.23 a run in ~\/x, not named under \$0\.01 \$1\.23 14\.8% of spend/);
    expect(t).not.toContain("Cold restarts");
    expect(t).toContain("Partner houses, the same hours: Alpha $3 · Beta $1. One total each from their own seats, never split here, and apart from the shares above.");
    expect(t).not.toContain("Nothing read since");
    expect(band.match(/class="k-row"/g)).toHaveLength(3);
    // three hours after the ledger's last read with nothing newer, the band says the feed stopped
    b.clock.now = new Date("2026-11-14T14:30:00Z");
    expect(text(await (await b.page(ADMIN)).text())).not.toContain("Nothing read since");
    b.clock.now = new Date("2026-11-14T14:30:01Z");
    expect(text(await (await b.page(ADMIN)).text())).toContain("Nothing read since 14 Nov 11:30 UTC. The feed has sent no newer hours, so these lines stop there.");
    // a month with no waste in its hours says so
    await b.db.pool.query("UPDATE spend.waste_hour SET big_micro = 0, cold_micro = 0, fetch_micro = 0, opsub_micro = 0");
    expect(text(await (await b.page(ADMIN)).text())).toContain("No waste in these hours.");
  });

  it("plan limits: one row per seat with three bars, resets and the read time; stale and failed reads say so", async () => {
    const band = (html: string) => html.slice(html.indexOf('data-band="limits"'), html.indexOf("</section>", html.indexOf('data-band="limits"')));
    const empty = text(band(await (await b.page(ADMIN)).text()));
    expect(empty).toContain("Plan limits");
    expect(empty).toContain("No seat has sent its limits yet.");
    const api = b.as(ADMIN);
    await api.data(api.post("/import", { object: "seat-limits", text: readFixture("seat-limits.json"), commit: true }));
    const html = band(await (await b.page(ADMIN)).text());
    const t = text(html);
    expect(t).toContain("seat-one Max 20x · laptop-test 5 hours – Not reported Week 73% Tue 13:00 Week, Fable 100% Tue 13:00 20 min ago read 14 Nov 09:40");
    expect(t).toContain("seat-two Max 20x · laptop-test 5 hours – Not reported Week 85% Fri 00:00 Week, Fable 46% Fri 00:00 22 min ago read 14 Nov 09:38");
    expect(html).toContain('aria-label="Week, Fable: 100% used, resets Tue 17 Nov 13:00 UTC"');
    expect(html).toContain('<span class="spend-limit" data-tone="bad">');
    expect(html).toContain('<span class="spend-limit" data-tone="warn">');
    expect(html).toContain('<span data-tone="ok" style="--n:73"></span><span class="spend-limit-rest" style="--n:27"></span>');
    expect(html).not.toContain("data-stale");
    expect(t).not.toContain("Stale");
    // three hours on, both reads are stale: a note names them, each row says so and its bars go faint
    b.clock.now = new Date("2026-11-14T12:45:00Z");
    const stale = band(await (await b.page(ADMIN)).text());
    expect(text(stale)).toContain("seat-one read 3 h ago, seat-two read 3 h ago. Older than 2 hours, so their numbers may be out of date: the seat has not run since.");
    expect(text(stale)).toContain("3 h ago Stale, over 2 h");
    expect(stale.match(/data-stale/g)).toHaveLength(2);
    // a fresh read whose newest try failed says so, with the reason
    b.clock.now = new Date("2026-11-14T10:00:00Z");
    const failed = JSON.parse(readFixture("seat-limits.json"));
    failed.seats[0].error = { at: "2026-11-14T09:59:00Z", reason: "rate limited" };
    await api.data(api.post("/import", { object: "seat-limits", file: failed, commit: true }));
    expect(text(band(await (await b.page(ADMIN)).text()))).toContain("The newest read failed on seat-two (rate limited). The numbers shown are the read before it.");
    // another month has no limits band: the limits are now, not that month's
    expect(await (await b.page(ADMIN, "/b/spend?m=2026-10")).text()).not.toContain('data-band="limits"');
  });

  it("a charge with no rate yet is flagged, and not counted in pounds", async () => {
    const api = b.as(ADMIN);
    await api.data(api.post("/commitments", { ...SEAT, currency: "CHF", amount: "40" }));
    const t = text(await (await b.page(ADMIN)).text());
    expect(t).toContain("1 charge has no rate yet (CHF 40), so it is not in the pounds below.");
    expect(t).toContain("£0 Spent in November · + CHF 40 with no rate yet");
    expect(t).toContain("1 charge, none with a rate yet.");
    expect(t).toMatch(/Team seat Example AI typed in CHF 40/);
  });

  it("a reader sees the month and the export, not the forms; a role without spend.read gets 403", async () => {
    const html = await (await b.page(READER)).text();
    expect(html).toContain("<h1>Spend, November</h1>");
    expect(html).not.toContain('data-drawer="spend-add"');
    expect(html).not.toContain('data-drawer="spend-import"');
    expect(html).toContain("Export November");
    const staff = await (await b.page(STAFF)).text();
    expect(staff).toContain('data-drawer="spend-add"');
    expect(staff).not.toContain('data-drawer="spend-import"');
    const r = await b.page(BOT);
    expect(r.status).toBe(403);
    expect(text(await r.text())).toContain("This account may not see spend.");
  });

  it("other months: ?m=, the year when it is not this one, a bad m goes back to this month", async () => {
    const t = text(await (await b.page(ADMIN, "/b/spend?m=2025-12")).text());
    expect(t).toContain("Spend, December 2025");
    const bad = await b.page(ADMIN, "/b/spend?m=2026-13");
    expect(bad.status).toBe(302);
    expect(bad.headers.get("location")).toBe("/b/spend");
    const oct = await (await b.page(ADMIN, "/b/spend?m=2026-10")).text();
    expect(oct).toContain('href="/b/spend?m=2026-10" aria-current="page"');
    expect(oct).toContain('href="/b/spend">Nov</a>');
  });

  it("a ledger that does not answer shows the failure, never a total", async () => {
    const store = b.block.store!;
    const month = store.month;
    store.month = async () => {
      throw Object.assign(new Error("connect ECONNREFUSED"), { code: "ECONNREFUSED" });
    };
    try {
      const r = await b.page(ADMIN);
      expect(r.status).toBe(503);
      const t = text(await r.text());
      expect(t).toContain("The ledger didn't answer.");
      expect(t).toContain("Retry");
      expect(t).not.toContain("Spent in");
    } finally {
      store.month = month;
    }
  });

  it("serves the kit's and its own files, allowlisted, with a content hash in the page", async () => {
    const html = await (await b.page(ADMIN)).text();
    const css = /href="(\/b\/spend\/assets\/siso\.css\?v=[0-9a-f]{10})"/.exec(html)?.[1];
    expect(css).toBeTruthy();
    const r = await b.app.request("http://host" + css);
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("text/css; charset=utf-8");
    expect((await r.text()).length).toBeGreaterThan(1000);
    for (const name of ["siso.js", "spend.js", "spend.css"]) expect((await b.app.request(`http://host/b/spend/assets/${name}`)).status).toBe(200);
    expect((await b.app.request("http://host/b/spend/assets/package.json")).status).toBe(404);
    expect((await b.app.request("http://host/b/spend/assets/..%2Fsrc%2Fstore.ts")).status).toBe(404);
  });
});
