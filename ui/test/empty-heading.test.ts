// A page that is only an empty state still says what it is. The kit's EmptyTitle was a div, so such a page gave the page
// check (pagecheck.js, the one `hub.py check` runs) no heading: line 1 read "none on the page" (15 Nov). It is a heading
// now, h2 unless `as` says otherwise, and it looks the same at every level.
// Rendered on the server and read with the real pagecheck.js on jsdom, which lays nothing out, so a stand-in layout
// makes every element 100x20. No DOM types: a partner's typecheck takes blocks/*/test/**/*.ts without the DOM lib.
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "../src/empty/empty.tsx";

// ui-kit/bin in a release; packages/ui/bin, its one source, in the monorepo
const here = dirname(fileURLToPath(import.meta.url));
const PAGECHECK = [join(here, "../../ui-kit/bin/pagecheck.js"), join(here, "../../../ui/bin/pagecheck.js")].find((p) => existsSync(p));
const { JSDOM } = createRequire(import.meta.url)("jsdom") as { JSDOM: new (html: string, options: object) => { window: any } };
type Heading = { text: string; level: number } | null;

function check(body: string): { heading: Heading } {
  const { window: w } = new JSDOM(`<!doctype html><html><head><title>App</title></head><body>${body}</body></html>`, { runScripts: "outside-only" });
  w.Element.prototype.getBoundingClientRect = function (this: any) {
    const size = this.closest("[hidden]") ? 0 : 20;
    return { x: 0, y: 0, top: 0, left: 0, right: size ? 100 : 0, bottom: size, width: size ? 100 : 0, height: size };
  };
  return JSON.parse(w.eval(readFileSync(PAGECHECK!, "utf8")));
}

/** A page whose whole content is the kit's empty state. */
const page = (title: Parameters<typeof EmptyTitle>[0]) =>
  renderToStaticMarkup(h("main", null, h(Empty, null, h(EmptyHeader, null, h(EmptyTitle, title), h(EmptyDescription, null, "Rows you add show here.")))));

describe("EmptyTitle: a page that is only an empty state has a heading", () => {
  it("finds pagecheck.js", () => {
    expect(PAGECHECK, "ui-kit/bin/pagecheck.js or packages/ui/bin/pagecheck.js").toBeDefined();
  });

  it("is an h2 by default, and the page check returns it as the page's heading", () => {
    expect(page({ children: "Nothing here yet" })).toContain('<h2 data-slot="empty-title"');
    expect(check(page({ children: "Nothing here yet" })).heading).toEqual({ text: "Nothing here yet", level: 2 });
  });

  it("takes the page's h1 when asked, and is no heading at all as a div", () => {
    expect(check(page({ as: "h1", children: "Chat is not ready" })).heading).toEqual({ text: "Chat is not ready", level: 1 });
    expect(check(page({ as: "h3", children: "No rows" })).heading).toEqual({ text: "No rows", level: 3 });
    expect(check(page({ as: "div", children: "No rows" })).heading).toBeNull();
  });

  it("looks the same at every level: the same classes, no heading margin, and a caller's class still wins", () => {
    const classes = (as?: "h1" | "h2" | "div") => {
      const doc = new JSDOM(page({ as, children: "Nothing here yet" }), {}).window.document;
      return doc.querySelector('[data-slot="empty-title"]').className as string;
    };
    expect(classes()).toBe("cn-font-heading m-0 text-sm font-medium tracking-tight");
    expect(classes("h1")).toBe(classes());
    expect(classes("div")).toBe(classes());
    const mine = new JSDOM(page({ className: "text-base", children: "x" }), {}).window.document.querySelector("h2").className;
    expect(mine).toBe("cn-font-heading m-0 font-medium tracking-tight text-base");
  });
});
