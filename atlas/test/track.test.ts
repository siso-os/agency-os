// The tracking parts of the house page (src/track.ts, src/track-page.ts) on the fixture house test/fixtures/track/:
// Now, Next, Later, the branches not on main (a branch older than a day with no pull request flagged in red, one with a
// pull request and one younger than a day not), the status checks; every text a line of the house's files; a house
// without the files unchanged; a file not written for over 15 minutes called out; a long list folded; the reader picks
// up a rewritten file. No network.
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { renderHome } from "../src/pages.ts";
import { atlasReader, type House } from "../src/read.ts";
import { SHOWN } from "../src/track-page.ts";
import { fileTokens, homeView, notesOf } from "../src/view.ts";
import { FIXTURES, HOUSE, NOW, TODAY, staticCtx } from "./helpers.ts";

const TRACK = join(FIXTURES, "track");
const page = (h: House, now = NOW) => renderHome(homeView(h, fileTokens(h), TODAY, now), notesOf(h, fileTokens(h)), staticCtx());
const band = (html: string, key: string) => html.match(new RegExp(`<section class="k-band a-track" data-band="${key}"[\\s\\S]*?</section>`))?.[0] ?? "";
const rows = (html: string) => [...html.matchAll(/<li class="a-trow"( data-tone="(\w+)")?>([\s\S]*?)<\/li>/g)].map((m) => ({ tone: m[2] ?? "", html: m[3]! }));

let tmp = "";
afterEach(() => { if (tmp) rmSync(tmp, { recursive: true, force: true }); tmp = ""; });

describe("the tracking parts", () => {
  const html = page(atlasReader(TRACK).read());

  it("draws the six parts in order: where we are (the goals), now, next, later, the branches, the checks", () => {
    const order = [...html.matchAll(/data-band="(\w+)"/g)].map((m) => m[1]!);
    const at = ["doing", "now", "next", "later", "branches", "checks", "days"].map((k) => order.indexOf(k));
    expect(at.every((n) => n >= 0), JSON.stringify(order)).toBe(true);
    expect(at).toEqual([...at].sort((x, y) => x - y));
  });

  it("now: the lanes, the threads with their states and a count, Paperclip not yet; a row with no name left out", () => {
    const now = band(html, "now");
    expect(now).toContain("the tile catalogue&#39;s filters, in review");
    expect(now).toContain("paused until the showroom&#39;s hours are known");
    expect(now).not.toContain("a row with no name is left out");
    expect(now).toContain("1 left out");
    expect(now).toContain("Catalogue filters");
    expect(rows(now).find((r) => r.html.includes("Bookings calendar"))?.html).toContain('data-tone="bad"');
    expect(now).toMatch(/Threads <span class="k-count">5<\/span>/);
    expect(now).toContain("Not yet: the Paperclip runs show here once its usage route is in place.");
  });

  it("next: the build order from GOALS.md's line, each item and its share", () => {
    const next = band(html, "next");
    expect(next).toContain("Owner, 14 Nov");
    expect(rows(next).map((r) => r.html.replace(/<[^>]+>/g, "").trim())).toEqual(["1the tile catalogue (1.1) 50%", "2the showroom bookings (1.2) 30%", "3the delivery planner 20%"]);
  });

  it("later: each item with who it waits on and its own lines", () => {
    const later = band(html, "later");
    const items = rows(later);
    expect(items).toHaveLength(2);
    expect(items[0]!.html).toContain("The card terminal");
    expect(items[0]!.html).toContain("Waits on: the bank&#39;s contract, signed by the owner");
    expect(items[0]!.html).toContain("Why: card payments in the showroom");
    expect(items[1]!.html).toContain("Owner, to ask the courier");
  });

  it("the branches: one older than a day with no pull request flagged in red; one with a pull request and one younger not", () => {
    const b = band(html, "branches");
    const by = (name: string) => rows(b).find((r) => r.html.includes(`<b>${name}</b>`))!;
    expect(by("old-bookings").tone).toBe("bad");
    expect(by("old-bookings").html).toContain("No pull request, older than a day");
    expect(by("catalogue-filters").tone).toBe("");
    expect(by("catalogue-filters").html).toContain("PR #12");
    expect(by("fresh-planner").tone).toBe("");
    expect(by("fresh-planner").html).not.toContain("older than a day");
    expect(b).toContain('role="alert"');
    expect(b).toContain("<b>1 branch</b> older than a day with no pull request.");
    expect(b).toContain("3 ahead · 9 behind");
  });

  it("the branches: GitHub's list first; the mirror's only from the last 3 days, the older ones one count line", () => {
    const b = band(html, "branches");
    expect(b.indexOf("On GitHub")).toBeLessThan(b.indexOf("On the Mini&#39;s mirror"));
    expect(b.indexOf("<b>catalogue-filters</b>"), "GitHub's branch, 5 days old, still shown").toBeGreaterThan(-1);
    expect(b.indexOf("<b>catalogue-filters</b>")).toBeLessThan(b.indexOf("<b>fresh-planner</b>"));
    expect(b).not.toContain("<b>winter-sale-draft</b>");
    expect(b).not.toContain("<b>spring-promo</b>");
    expect(b).toContain("2 older lane branches on the Mini, not shown.");
    expect(b, "the older ones are not in the alert's count").toContain("<b>1 branch</b> older than a day");
  });

  it("the checks: a failing endpoint and a NOT OK line in red, the check's exit said", () => {
    const c = band(html, "checks");
    expect(rows(c).find((r) => r.html.includes("Bookings api"))!.tone).toBe("bad");
    expect(rows(c).find((r) => r.html.includes("Storefront"))!.tone).toBe("");
    expect(rows(c).find((r) => r.html.includes("the minute walk has not run for 9 min"))!.tone).toBe("bad");
    expect(c).toContain("Status page: 1 failing");
    expect(c).toContain("Production&#39;s own check: not all ok");
  });

  it("every text in a row is a line of the house's files (only the tags and labels are the page's own)", () => {
    const files = ["now.json", "branches.json", "checks.json", "GOALS.md"].map((f) => readFileSync(join(TRACK, f), "utf8")).join("\n");
    const said = [...html.matchAll(/<span class="a-tmain">([\s\S]*?)<\/span><\/li>/g)].flatMap((m) =>
      m[1]!.replace(/<span class="k-muted">[^<]*<\/span>|<code>[^<]*<\/code>/g, "|").split(/<[^>]+>|\|/).map((s) => s.replace(/&#39;/g, "'").replace(/&amp;/g, "&").trim()).filter((s) => s.length > 3));
    expect(said.length).toBeGreaterThan(10);
    for (const s of said) expect(files.includes(s) || files.includes(s.replace(/^NOT OK\s+|^ok\s+/, "")), s).toBe(true);
  });
});

describe("the tracking parts, by the state of their files", () => {
  it("a house without the files looks as before: no tracking part", () => {
    const html = page(atlasReader(HOUSE).read());
    expect(html).not.toMatch(/data-band="(now|next|later|branches|checks)"/);
  });

  it("a file not written for over 15 minutes is called out; one written within is not", () => {
    const fresh = page(atlasReader(TRACK).read(), new Date("2026-11-15T10:10:00Z"));
    const stale = page(atlasReader(TRACK).read(), new Date("2026-11-15T10:20:00Z"));
    expect(band(fresh, "now")).not.toContain("Not fresh.");
    expect(band(stale, "now")).toContain("now.json was last written 22 minutes ago: the feeder may have stopped.");
  });

  it("a file that is not JSON says so, and a long list shows its first rows and folds the rest", () => {
    tmp = mkdtempSync(join(tmpdir(), "atlas-track-"));
    cpSync(TRACK, tmp, { recursive: true });
    writeFileSync(join(tmp, "checks.json"), "{ not json");
    const now = JSON.parse(readFileSync(join(tmp, "now.json"), "utf8"));
    now.lanes.rows = Array.from({ length: SHOWN + 5 }, (_, n) => ({ state: "builder", name: `lane ${n + 1}`, text: `lane ${n + 1}'s work` }));
    writeFileSync(join(tmp, "now.json"), JSON.stringify(now));
    const html = page(atlasReader(tmp).read());
    expect(band(html, "checks")).toContain("checks.json could not be read (it is not JSON).");
    expect(band(html, "now")).toContain("Show the other 5");
    expect(band(html, "now").indexOf(`<b>lane ${SHOWN + 1}</b>`)).toBeGreaterThan(band(html, "now").indexOf("<details class=\"a-more\">"));
  });

  it("the reader picks up a rewritten file on the next read", () => {
    tmp = mkdtempSync(join(tmpdir(), "atlas-track-"));
    cpSync(TRACK, tmp, { recursive: true });
    const reader = atlasReader(tmp);
    expect(reader.read().track.now.value?.at).toBe("2026-11-15T09:58:00Z");
    const now = JSON.parse(readFileSync(join(tmp, "now.json"), "utf8"));
    writeFileSync(join(tmp, "now.json"), JSON.stringify({ ...now, at: "2026-11-15T10:03:00Z" }));
    expect(reader.read().track.now.value?.at).toBe("2026-11-15T10:03:00Z");
  });
});
