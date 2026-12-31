// @vitest-environment jsdom
// The chat screen when it is not ready (the server has no chat routes, the relay is off, or the server cannot be
// reached) offers one way on: "Thử lại". The kit Button is 32 px tall (h-8); under 640 px this one is 44 px
// (max-sm:h-11), a finger's floor on a phone. Rendered under jsdom with the kit's real Button and the identity call
// answered by a stub: no database, no relay.
// A .tsx file on purpose: it needs a DOM, and a server typecheck or a test run that takes `*/test/**/*.ts` (ours, and a
// partner's) leaves it alone. tsconfig.web-test.json typechecks it; the chat project in vitest.config.ts runs it.
// The not-ready state is the whole page, so its title is the page's h1: the page check (pagecheck.js, the one `hub.py
// check` runs) reads it on its first line, where it read "none on the page" before (a box with the relay down, 15 Nov).
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { act, createElement as h, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Button, Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@siso-blocks/ui";
import { ChatBlockPage, type ChatKit } from "../../web/index.tsx";

const part = ({ className, children }: { className?: string; children?: ReactNode }) => h("div", { className }, children);
const kit = {
  Button: Button as ChatKit["Button"], Textarea: () => null, Skeleton: part,
  Empty, EmptyHeader, EmptyMedia: EmptyMedia as ChatKit["EmptyMedia"], EmptyTitle, EmptyDescription,
} satisfies ChatKit;

// ui-kit/bin in a release; packages/ui/bin, its one source, in the monorepo. Paths, not URL objects: under jsdom the
// global URL is jsdom's, which node's fs does not take.
const here = dirname(fileURLToPath(import.meta.url));
const PAGECHECK = [join(here, "../../../ui-kit/bin/pagecheck.js"), join(here, "../../../../ui/bin/pagecheck.js")].find((p) => existsSync(p));
const { JSDOM } = createRequire(import.meta.url)("jsdom") as { JSDOM: new (html: string, options: object) => { window: any } };
type Heading = { text: string; level: number } | null;

/** The page check on rendered markup, as ui-kit/test/pagecheck.test.ts runs it: jsdom lays nothing out, so every element
 *  is 100x20 unless it sits in [hidden]. Returns the string `hub.py check --from-json` reads. */
function pagecheck(body: string): string {
  const { window: w } = new JSDOM(`<!doctype html><html><head><title>App</title></head><body>${body}</body></html>`, { runScripts: "outside-only" });
  w.Element.prototype.getBoundingClientRect = function (this: any) {
    const size = this.closest("[hidden]") ? 0 : 20;
    return { x: 0, y: 0, top: 0, left: 0, right: size ? 100 : 0, bottom: size, width: size ? 100 : 0, height: size };
  };
  return w.eval(readFileSync(PAGECHECK!, "utf8")) as string;
}

// A host kit whose EmptyTitle is shadcn's own: a div that never heard of `as`. With it the not-ready page had no heading
// (a partner's /chat, /b/chat and /m/chat printed "heading: none on the page", 15 Nov): the h1 is the block's own now.
const divTitleKit = { ...kit, EmptyTitle: (({ className, children }: { className?: string; children?: ReactNode }) => h("div", { className, "data-slot": "empty-title" }, children)) as ChatKit["EmptyTitle"] } satisfies ChatKit;

async function retryButton(identity: () => Promise<Response>, withKit: ChatKit = kit) {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  vi.stubGlobal("fetch", vi.fn(identity));
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await act(async () => root.render(h(ChatBlockPage, { kit: withKit })));
  for (let i = 0; i < 50 && !host.querySelector("button"); i++) await act(() => new Promise((r) => setTimeout(r, 10)));
  const title = host.textContent ?? "";
  const button = [...host.querySelectorAll("button")].find((b) => b.textContent?.trim() === "Thử lại");
  const classes = button?.className.split(/\s+/) ?? [];
  const html = host.innerHTML;
  act(() => root.unmount());
  host.remove();
  return { title, classes, html };
}

afterEach(() => vi.unstubAllGlobals());

describe("chat not ready: the retry button", () => {
  it("is 44 px tall under 640 px and 32 px above when the server's chat is off", async () => {
    const { title, classes } = await retryButton(async () => new Response(JSON.stringify({ detail: "Relay tắt." }), { status: 503 }));
    expect(title).toContain("Trò chuyện chưa sẵn sàng");
    expect(classes).toContain("max-sm:h-11");
    expect(classes).toContain("h-8");
  });

  it("is the same when the server cannot be reached", async () => {
    const { title, classes } = await retryButton(async () => { throw new TypeError("fetch failed"); });
    expect(title).toContain("Chat đang khởi động lại");
    expect(classes).toContain("max-sm:h-11");
    expect(classes).toContain("h-8");
  });
});

describe("chat not ready: the page says which page it is", () => {
  const relayOff = async () => new Response(JSON.stringify({ detail: "Relay tắt." }), { status: 503 });
  const unreachable = async () => { throw new TypeError("fetch failed"); };

  it("finds pagecheck.js", () => {
    expect(PAGECHECK, "ui-kit/bin/pagecheck.js or packages/ui/bin/pagecheck.js").toBeDefined();
  });

  it("its title is the page's one h1, and the page check returns it as the heading", async ({ annotate }) => {
    for (const [answer, title] of [[relayOff, "Trò chuyện chưa sẵn sàng"], [unreachable, "Chat đang khởi động lại"]] as const) {
      const { html } = await retryButton(answer);
      const doc = new JSDOM(html, {}).window.document;
      expect([...doc.querySelectorAll("h1")].map((e: any) => e.textContent)).toEqual([title]);
      const result = pagecheck(html);
      expect((JSON.parse(result) as { heading: Heading }).heading).toEqual({ text: title, level: 1 });
      await annotate(result, "pagecheck");
    }
  });

  it("has its h1 on a host kit whose EmptyTitle is a div that drops `as`", async () => {
    for (const [answer, title] of [[relayOff, "Trò chuyện chưa sẵn sàng"], [unreachable, "Chat đang khởi động lại"]] as const) {
      const { html } = await retryButton(answer, divTitleKit);
      const doc = new JSDOM(html, {}).window.document;
      expect([...doc.querySelectorAll("h1")].map((e: any) => e.textContent)).toEqual([title]);
      expect((JSON.parse(pagecheck(html)) as { heading: Heading }).heading).toEqual({ text: title, level: 1 });
    }
  });
});
