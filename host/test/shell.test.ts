// One shell (host/src/shell.ts): a host's places drawn as the kit's side nav, the same rows on every page. The blocks
// that draw their own page in the kit's shell (people, atlas, spend) carry exactly the host's rows when it gives them,
// and their own rows when it gives none. Pure: no database.
// Each of those blocks is loaded only where its folder is: a partner pins some blocks, not all (one partner's tree holds atlas,
// not people or spend; 16 Nov 2026 its run stopped here on a missing import), and the checks run on the pages it has.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";
import { cleanPlaces, kitNav, type BlockPlace, type KitNav } from "../src/shell.ts";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
type Page = (props: Record<string, unknown>, ...rest: string[]) => string;
/** A block's page function, or null where the tree does not hold that block. */
async function page(block: string, file: string, name: string): Promise<Page | null> {
  if (!existsSync(join(ROOT, block, file))) return null;
  const mod = (await import(pathToFileURL(join(ROOT, block, file)).href)) as Record<string, Page>;
  return mod[name] ?? null;
}
const peopleForbidden = await page("people", "src/page.ts", "renderForbidden");
const atlasForbidden = await page("atlas", "src/pages.ts", "renderForbidden");
const spendError = await page("spend", "src/page.ts", "renderError");

const PLACES: BlockPlace[] = [
  { id: "people", name: "People", href: "/b/people", icon: "users" },
  { id: "atlas", name: "Atlas", href: "/b/atlas", icon: "target" },
  { id: "spend", name: "Spend", href: "/b/spend", icon: "chart-column" },
  { id: "chat", name: "Chat", href: "/b/chat", icon: "message-square" },
  { id: "tool", name: "A <tool>", href: "https://tool.example/enter", icon: "bot" },
];
const navBody = (html: string) => /<nav class="k-nav-body">([\s\S]*?)<\/nav>/.exec(html)?.[1] ?? "";
const rowsOf = (html: string) => [...navBody(html).matchAll(/<a class="k-nav-row" href="([^"]*)"[^>]*>[\s\S]*?<span>([^<]*)<\/span><\/a>/g)].map((m) => `${m[2]} ${m[1]}`);
const unmarked = (html: string) => navBody(html).replace(/ aria-current="page"/g, "");

describe("kitNav: the host's places as the kit's side nav", () => {
  it("Home first, then every place in the host's order; the current one marked; names escaped", () => {
    const nav = kitNav({ hostName: "Box & co", home: "/", places: PLACES, current: "atlas" });
    expect(nav.label).toBe("Box &amp; co");
    const rows = [...nav.rows.matchAll(/<a class="k-nav-row" href="([^"]*)"( aria-current="page")?>/g)].map((m) => `${m[1]}${m[2] ? " *" : ""}`);
    expect(rows).toEqual(["/", "/b/people", "/b/atlas *", "/b/spend", "/b/chat", "https://tool.example/enter"]);
    expect(nav.rows).toContain("<span>A &lt;tool&gt;</span>");
    expect(nav.rows).not.toContain("<tool>");
    // The dock on a phone: Home and the first three places.
    expect([...nav.dock.matchAll(/<a href="([^"]*)"/g)].map((m) => m[1])).toEqual(["/", "/b/people", "/b/atlas", "/b/spend"]);
  });

  it("a wrong place is dropped, never drawn", () => {
    expect(cleanPlaces([{ id: "ok", name: "Ok", href: "/b/ok" }, { id: "x", name: "X", href: "javascript:alert(1)" }, { id: "y", name: " ", href: "/b/y" }, { id: "Z!", name: "Z", href: "/z" }, null, "people"]))
      .toEqual([{ id: "ok", name: "Ok", href: "/b/ok", icon: undefined }]);
    expect(cleanPlaces("people")).toEqual([]);
  });
});

describe("one nav on every page: people, atlas and spend draw the host's places", () => {
  const nav = (current: string): KitNav => kitNav({ hostName: "Test box", home: "/", places: PLACES, current });
  const people = (nav?: KitNav) => peopleForbidden!({
    hostName: "Test box", homePath: "/", user: { id: "1", name: "A" }, ...(nav ? { nav } : {}),
    links: { page: "/b/people", asset: (n: string) => (nav ? `/b/people/assets/${n}` : n), lock: () => "" },
  });
  const atlas = (nav: KitNav) => atlasForbidden!({
    mode: "box", hostName: "Test box", homePath: "/", user: { name: "A" }, nav,
    links: { home: "/b/atlas", run: "/b/atlas/run", day: (d: string) => `/b/atlas/run/${d}`, asset: (n: string) => `/b/atlas/assets/${n}` },
  }, "A house");
  const spend = (nav?: KitNav) => spendError!({
    hostName: "Test box", homePath: "/", pagePath: "/b/spend", apiBase: "/api/b/spend", assets: (n: string) => (nav ? `/b/spend/assets/${n}` : n),
    user: { name: "A" }, can: { read: true, write: false, manage: false }, clients: [], ...(nav ? { nav } : {}),
  }, "November 2026", "Try again.");
  const pages = [
    ["people", peopleForbidden && people(nav("people"))],
    ["atlas", atlasForbidden && atlas(nav("atlas"))],
    ["spend", spendError && spend(nav("spend"))],
  ].filter((p): p is [string, string] => typeof p[1] === "string");

  it.skipIf(!pages.length)("the same label and rows, in the host's order, each page marking itself", () => {
    const want = ["Home /", "People /b/people", "Atlas /b/atlas", "Spend /b/spend", "Chat /b/chat", "A &lt;tool&gt; https://tool.example/enter"];
    for (const [id, html] of pages) {
      expect(rowsOf(html), id).toEqual(want);
      expect(navBody(html), id).toContain('<span class="k-nav-label">Test box</span>');
      expect(navBody(html), id).toMatch(new RegExp(`href="/b/${id}" aria-current="page"`));
      expect(unmarked(html), id).toBe(unmarked(pages[0]![1]));
    }
    // Atlas's Hour by hour is no nav row then; its own page still links it.
    for (const [id, html] of pages) if (id === "atlas") expect(navBody(html)).not.toContain("Hour by hour");
  });

  it.skipIf(!peopleForbidden && !spendError)("a host with no places: each block keeps its own rows, as before", () => {
    if (peopleForbidden) expect(rowsOf(people())).toEqual(["Home /", "People /b/people"]);
    if (spendError) expect(rowsOf(spend())).toEqual(["Home /", "Spend /b/spend"]);
  });

  it("the monorepo and a release hold all three, so none is skipped there", () => {
    const partner = existsSync(join(ROOT, "RELEASE.json")) && !existsSync(join(ROOT, "bin", "screens.mjs"));
    if (!partner) expect(pages.map(([id]) => id)).toEqual(["people", "atlas", "spend"]);
  });
});
