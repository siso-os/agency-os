// The page check says which page it looked at. A single-page app keeps one title on every route, so its not-found
// screen passed the check as the page that was asked for (15 Nov). pagecheck.js now returns the page's first shown
// heading, and `hub.py check` prints it on its first line (--expect fails a check whose heading is not the one meant).
// The real pagecheck.js runs here on jsdom, which lays nothing out, so a stand-in layout makes every element 100x20
// unless it sits in [hidden]. No DOM types: a partner's typecheck takes blocks/*/test/**/*.ts without the DOM lib.
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

// ui-kit/bin in a release; packages/ui/bin, its one source, in the monorepo
const file = [new URL("../bin/pagecheck.js", import.meta.url), new URL("../../../ui/bin/pagecheck.js", import.meta.url)].find((u) => existsSync(u));
const { JSDOM } = createRequire(import.meta.url)("jsdom") as { JSDOM: new (html: string, options: object) => { window: any } };

type Heading = { text: string; level: number } | null;

function check(body: string): { title: string; heading: Heading } {
  const { window: w } = new JSDOM(`<!doctype html><html><head><title>App</title><style>* { opacity: 1 }</style></head><body>${body}</body></html>`, { runScripts: "outside-only" });
  w.Element.prototype.getBoundingClientRect = function (this: any) {
    const h = this.closest("[hidden]") ? 0 : 20;
    return { x: 0, y: 0, top: 0, left: 0, right: h ? 100 : 0, bottom: h, width: h ? 100 : 0, height: h };
  };
  return JSON.parse(w.eval(readFileSync(file!, "utf8")));
}

describe("pagecheck: which page it looked at", () => {
  it("finds pagecheck.js", () => {
    expect(file, "ui-kit/bin/pagecheck.js or packages/ui/bin/pagecheck.js").toBeDefined();
  });

  it("returns the h1 in <main>, not a brand heading in the nav; the title alone cannot tell two routes apart", () => {
    const page = check(`<nav><h1>Brand</h1></nav><main><h1>Spend, November</h1></main>`);
    const missing = check(`<nav><h1>Brand</h1></nav><main><h1>Page not found</h1></main>`);
    expect(page.heading).toEqual({ text: "Spend, November", level: 1 });
    expect(missing.heading).toEqual({ text: "Page not found", level: 1 });
    expect(page.title).toBe(missing.title);
  });

  it("with no h1, the first heading, <main> first; role=heading takes its aria-level", () => {
    expect(check(`<header><h2>Brand</h2></header><main><h3>Orders</h3></main>`).heading).toEqual({ text: "Orders", level: 3 });
    expect(check(`<div role="heading" aria-level="4">Stock</div>`).heading).toEqual({ text: "Stock", level: 4 });
  });

  it("skips a hidden heading, one in someone else's UI and one hidden from readers; spacing is collapsed", () => {
    const body = `<h1 hidden>Gone</h1><div data-uihub-exempt><h1>A mockup</h1></div><div aria-hidden="true"><h1>Decor</h1></div><h1>  Stock
      today </h1>`;
    expect(check(body).heading).toEqual({ text: "Stock today", level: 1 });
  });

  it("a page with no heading says so (null), and the rules still run", () => {
    const r = check(`<p>404 page not found</p>`) as { heading: Heading; no_shell?: { n: number } };
    expect(r.heading).toBeNull();
    expect(r.no_shell?.n).toBe(1);
  });
});
