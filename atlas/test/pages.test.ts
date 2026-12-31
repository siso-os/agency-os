import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { OPEN_RECORDS, renderDay, renderHome, renderMissingDay } from "../src/pages.ts";
import { atlasReader, type House } from "../src/read.ts";
import { summaryOf } from "../src/rows.ts";
import { atlasSettings } from "../src/settings.ts";
import { dayView, fileTokens, homeView, notesOf, type Tokens } from "../src/view.ts";
import { BARE, FIXTURES, HOUSE, TODAY, WRAPPED, houseOf, staticCtx, texts } from "./helpers.ts";

const house = atlasReader(HOUSE).read();
const tokens = fileTokens(house);
const home = (h: House = house, t: Tokens = fileTokens(h)) => renderHome(homeView(h, t, TODAY), notesOf(h, t), staticCtx());
const day = (d: string, h: House = house, t: Tokens = fileTokens(h)) => renderDay(dayView(h, t, TODAY, d), notesOf(h, t), staticCtx());
const NOT_READ: Tokens = { state: "not_read", status: 403, why: "The spend block answered 403" };

describe("the home page", () => {
  const html = home();

  it("has the house's name as its heading, in the kit's side shell", () => {
    expect(html).toContain("<h1>Maple Street Tiles</h1>");
    expect(html).toContain('<div class="k-app" data-nav="hub">');
    expect(html).toContain('href="/assets/kit.css?v=test"');
    expect(html).toContain('href="/assets/atlas.css?v=test"');
  });

  it("draws a mark beside the name only when the host asks for one", () => {
    expect(html).not.toContain("i-lion");
    expect(renderHome(homeView(house, tokens, TODAY), notesOf(house, tokens), { ...staticCtx(), mark: "lion" })).toContain("#i-lion");
    expect(atlasSettings({ hostName: "Maple Street" }, {}).mark).toBe("");
    expect(atlasSettings({}, {}).mark).toBe("");
    expect(atlasSettings({}, { ATLAS_HOST_NAME: "Maple Street", ATLAS_MARK: "house" }).mark).toBe("house");
    expect(() => atlasSettings({ mark: '"><b' }, {})).toThrow(/icons/);
  });

  it("has no sign-in parts in a built site", () => {
    expect(html).not.toContain("sign-in");
    expect(html).not.toContain(">Home<");
    expect(html).not.toContain("Agency OS");
  });

  it("glances at goals in work, needing you and done, the week's records and the week's tokens", () => {
    const stats = texts(html, /<div class="k-stat"[^>]*>([\s\S]*?)<\/div>/g);
    expect(stats).toEqual([
      "2goals in work",
      "2need you",
      "2done",
      "42records in the last 7 days",
      "10.7Mtokens in the last 7 days · €0.40 + $1.13 billed · $60.45 plan worth",
    ]);
  });

  it("draws the bands in order: needs you, in work, on the horizon, then done, closed, with its count", () => {
    const at = (s: string) => html.indexOf(s);
    expect(at('id="b-you">Needs you')).toBeGreaterThan(0);
    expect(at('id="b-you"')).toBeLessThan(at('id="b-doing"'));
    expect(at('id="b-doing"')).toBeLessThan(at('id="b-todo"'));
    expect(at('id="b-todo"')).toBeLessThan(at('id="b-done"'));
    expect(at('id="b-done"')).toBeLessThan(at('id="b-days"'));
    expect(html).toMatch(/<details class="a-fold"><summary class="k-band-head"><h2 id="b-done">Done <span class="k-count">2<\/span>/);
  });

  it("draws each goal as one sentence that opens to its note and marked sub-lines", () => {
    const says = texts(html, /<span class="k-claim-say">([\s\S]*?)<\/span>/g);
    expect(says).toEqual([
      "Delivery dates at checkout", "Share the warehouse sheet with the orders owner",
      "Sample orders on the site", "Stock counts from the warehouse sheet",
      "Trade accounts", "Low-stock alerts", "Gift cards",
      "Photo gallery per tile", "Weekly orders report",
    ]);
    expect(html).toContain("needs the courier's account details".replace("'", "&#39;"));
    expect(html).toMatch(/Pay for samples by card<span class="k-muted"> · In work<\/span>/);
    expect(html).toContain("· no mark");
    expect(html).toContain("Part of <b>2.1 Stock counts from the warehouse sheet</b>");
  });

  it("lists day by day the days with a record or tokens, newest first, each linking to its run page", () => {
    const days = [...html.matchAll(/<a class="k-row" href="([^"]+)">/g)].map((m) => m[1]);
    expect(days).toEqual(["/run/2026-11-14/", "/run/2026-11-13/", "/run/2026-11-12/"]);
    expect(html).toContain("17 records: 3 merged · 7 landed · 3 said · 4 report");
    expect(html).toContain("€0.40 billed · $15.80 plan worth");
  });

  it("says how many rows were left out, and why", () => {
    expect(html).toContain("<b>3 rows left out.</b> 1 no readable day, 1 an unknown kind, 1 no text.");
    expect(html).not.toContain("/api/b/atlas");
  });
});

describe("one day, hour by hour", () => {
  const html = day("2026-11-14");

  it("glances at the day: its records by kind, owners at work, tokens and their value", () => {
    const stats = texts(html, /<div class="k-stat"[^>]*>([\s\S]*?)<\/div>/g);
    expect(stats).toEqual(["17records: 3 merged · 7 landed · 3 said · 4 report", "2owners at work", "2.4Mtokens on the day", "€0.40billed", "$15.80plan worth at list price"]);
  });

  it("draws the newest hour first, one group per owner, rows with no time last", () => {
    const hours = texts(html, /<span class="r-hour-at">([^<]*)<\/span>/g);
    expect(hours).toEqual(["16:00", "15:00", "14:00", "13:00", "12:00", "11:00", "10:00", "09:00", "08:00", "Time not recorded"]);
    expect(html).toContain('<span class="r-name" data-none>Owner not recorded</span>');
  });

  it("draws every record as its time, its kind and one sentence in its own words", () => {
    const rows = house.records.set.rows.filter((r) => r.day === "2026-11-14");
    const says = texts(html, /<span class="k-claim-say">([\s\S]*?)<\/span>/g);
    expect(says).toHaveLength(rows.length);
    expect(new Set(says)).toEqual(new Set(rows.map((r) => summaryOf(r))));
    expect(html).toContain('<time class="r-at" datetime="2026-11-14T16:00:00.000Z">16:00</time>');
    for (const word of ["Merged", "Landed", "Said", "Report"]) expect(html).toContain(`</svg>${word}`);
  });

  it("puts quotation marks on what was said, and marks a report a self-report", () => {
    expect(html).toContain("<q>Two orders already this morning.</q>");
    expect(html).toContain('<q class="r-plain">Card payments for samples switched to live.</q>');
    expect(html).toContain('Report<span class="k-muted"> · self-report</span>');
    expect(html).toContain("A self-report: the owner's own words, not checked here.");
  });

  it("links the day before and the day after", () => {
    expect(html).toContain('<a class="k-link r-day" href="/run/2026-11-13/">');
    expect(html).toContain('<a class="k-link r-day" href="/run/2026-11-15/">');
    const first = day("2026-11-12");
    expect(first).not.toContain('href="/run/2026-11-11/"');
    expect(day(TODAY)).not.toContain('href="/run/2026-11-16/"');
  });

  it("opens a record to the rest of it and its links, an image link shown as a lazy image too", () => {
    const d12 = day("2026-11-12");
    expect(d12).toContain("<p>Each tile page now has a <b>Sample</b> button that puts a 10 cm square in the basket.</p>");
    expect(d12).toContain('<a class="k-link" href="https://github.com/maple-street-tiles/shop/pull/41" target="_blank" rel="noopener noreferrer">#41');
    expect(d12).toContain('<img src="https://upload.wikimedia.org/wikipedia/commons/4/47/PNG_transparency_demonstration_1.png" alt="Gallery on a tile page" loading="lazy" decoding="async" referrerpolicy="no-referrer">');
    expect(d12).not.toContain("not-https");
    expect(d12.match(/<img /g)).toHaveLength(1);
  });

  it("cuts a very long sentence at a word, and the whole of it opens in place", () => {
    const d13 = day("2026-11-13");
    const long = house.records.set.rows.find((r) => r.text.startsWith("Checkout was walked"))!;
    const say = summaryOf(long);
    expect(say.endsWith("…")).toBe(true);
    expect(say.length).toBeLessThanOrEqual(221);
    expect(d13).toContain(`<q class="r-plain">${say}</q>`);
    expect(d13).toContain("nothing charged twice.");
  });

  it("draws a day with 200 records: the newest hours open with about a dozen records shown, the rest a click away", () => {
    const rows = Array.from({ length: 200 }, (_, n) => ({
      at: `2026-11-14T${String(8 + Math.floor(n / 20)).padStart(2, "0")}:${String((n % 20) * 3).padStart(2, "0")}:00Z`,
      day: "2026-11-14", owner: `o${n % 4}`, ownerName: `Owner ${n % 4}`, kind: ["merged", "landed", "said", "report"][n % 4],
      text: `Record number ${n} of the busy day.`, detail: null, links: [], goal: null,
    }));
    const h = houseOf(rows);
    const html = day("2026-11-14", h, { state: "none" });
    expect(html.match(/<details class="k-claim"/g)).toHaveLength(200);
    expect(html.match(/<details class="r-hour"[^>]* open>/g)).toHaveLength(1);
    expect(html.match(/<details class="r-hour"/g)).toHaveLength(10);
    // Each hour holds 20 records from 4 owners: 3 shown per owner (12, the open budget), the other 2 behind "more".
    const open = html.slice(html.indexOf(" open>"), html.indexOf('<details class="r-hour"', html.indexOf(" open>")));
    const all = open.match(/<details class="k-claim"/g)!.length;
    const hidden = [...open.matchAll(/>(\d+) more records?</g)].reduce((n, m) => n + Number(m[1]), 0);
    expect([all, all - hidden]).toEqual([20, OPEN_RECORDS]);
    expect(open.match(/>2 more records</g)).toHaveLength(4);
    expect(html).toContain("200 records, newest first");
  });
});

describe("every state, drawn", () => {
  it("no folder set", () => {
    const h = atlasReader(null).read();
    const html = home(h);
    expect(html).toContain("<b>No Atlas folder is set.</b>");
    expect(html).toContain("No goals to show until the Atlas folder can be read.");
    expect(html).toContain("No day has a record or tokens yet.");
    expect(day(TODAY, h)).toContain("No record on this day");
  });

  it("the folder missing", () => {
    const h = atlasReader(join(FIXTURES, "no-such-house")).read();
    expect(home(h)).toContain("<b>The Atlas folder is not there.</b> Nothing is drawn until the folder “no-such-house” exists");
  });

  it("no records.json, no GOALS.md and no token record", () => {
    const h = atlasReader(BARE).read();
    const html = home(h);
    expect(html).toContain("<h1>Corner Bakery</h1>");
    expect(html).toContain("<b>No records yet.</b>");
    expect(html).toContain("No GOALS.md in the folder, so there are no goals to show.");
    expect(html).toContain("<b>–</b><span>tokens: no token record</span>");
    expect(html).toContain("Days and times in Europe/Paris.");
    expect(day(TODAY, h)).toContain("<b>–</b><span>tokens: no token record</span>");
  });

  it("no rows on a day", () => {
    const html = day(TODAY);
    expect(html).toContain("No record on this day");
    expect(html).toContain("<b>0</b><span>records</span>");
  });

  it("tokens not read", () => {
    const html = home(house, NOT_READ);
    expect(html).toContain("<b>Tokens not read.</b> The spend block answered 403. No number here is estimated.");
    expect(html).toContain("<b>–</b><span>tokens not read</span>");
    expect(html).toContain('<p class="k-note" data-tone="bad" role="alert">');
    expect(day("2026-11-14", house, NOT_READ)).toContain("<span>tokens not read</span>");
  });

  it("a records file that is not JSON, a zone nobody knows, and a usage.json that is not JSON", () => {
    const h = atlasReader(WRAPPED).read();
    const html = home(h);
    expect(html).toContain("<b>records/broken.json could not be read.</b> It is not JSON; its rows are not drawn.");
    expect(html).toContain("<b>atlas.json names the zone “Mars/Olympus”, which this server does not know.</b> Days and times are in UTC.");
    expect(html).toContain("<b>usage.json could not be read.</b> It is not JSON; no tokens are drawn from it.");
    expect(html).toContain('href="/run/2026-11-10/"');
  });

  it("a day that is not a day", () => {
    const html = renderMissingDay(staticCtx(), "Maple Street Tiles", "2026-13-01");
    expect(html).toContain("<h1>No such day</h1>");
    expect(html).toContain("“2026-13-01” is not a day the Atlas can show");
  });

  it("escapes what the files say", () => {
    const h = houseOf([{ at: null, day: TODAY, owner: null, ownerName: "<b>x</b>", kind: "landed", text: '<script>alert("x")</script> done.', detail: null, links: [], goal: null }]);
    const html = day(TODAY, h, { state: "none" });
    expect(html).not.toContain("<script>alert");
    expect(html).toContain("&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; done.");
    expect(html).toContain("&lt;b&gt;x&lt;/b&gt;");
  });
});
