// A block's built screen on a host (host/src/screen.ts): the host writes its facts into the page, serves it at /b/<id>
// on a session and sends a stranger to its sign-in. No database. The release's build of each screen is tested beside
// the build (bin/test/screens.test.ts), since a partner's tree holds the blocks and not the release's bin/.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Hono } from "hono";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mountScreen, SCREEN_SLOT, screenDir, screenPage, screenParts } from "../src/screen.ts";

const scratch = mkdtempSync(join(tmpdir(), "blocks-screen-test-"));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

const PAGE = `<!doctype html>\n<html lang="vi">\n<head>\n<meta name="block-screen" content="chat">\n${SCREEN_SLOT}\n<script type="module" src="/b/chat/assets/index-abc.js"></script>\n</head>\n<body><div id="root"></div></body>\n</html>\n`;
const facts = (html: string) => JSON.parse(/<script type="application\/json" id="block-host">([^<]*)<\/script>/.exec(html)![1]!);

describe("screenPage: the host's facts in the built page", () => {
  it("fills the slot, sets <html lang> and keeps a name that holds </script> inert", () => {
    const html = screenPage(PAGE, { hostName: "Demo", lang: "en", user: { name: "A </script><script>alert(1)</script> & B" }, nav: [{ id: "chat", name: "Chat", href: "/b/chat" }] });
    expect(html).toContain('<html lang="en">');
    expect(html).not.toContain(SCREEN_SLOT);
    expect(html.match(/<\/script>/g)?.length).toBe(PAGE.match(/<\/script>/g)?.length);
    expect(facts(html)).toEqual({ hostName: "Demo", lang: "en", user: { name: "A </script><script>alert(1)</script> & B" }, nav: [{ id: "chat", name: "Chat", href: "/b/chat" }] });
  });

  it("leaves <html lang> alone when the host asks for no language, and refuses a page with no slot", () => {
    expect(screenPage(PAGE, {})).toContain('<html lang="vi">');
    expect(() => screenPage("<html><body></body></html>", {})).toThrow(/no block-host slot/);
  });
});

describe("mountScreen: /b/<id> on the person's session", () => {
  let dir = "";
  let app: Hono;
  beforeAll(() => {
    dir = join(scratch, "chat", "dist");
    mkdirSync(join(dir, "assets"), { recursive: true });
    writeFileSync(join(dir, "index.html"), PAGE);
    writeFileSync(join(dir, "assets", "index-abc.js"), "console.log(1)");
    app = new Hono();
    // A block's own route under /b/chat/ mounted first keeps winning.
    app.get("/b/chat/relay", (c) => c.body(null, 204));
    mountScreen(app, {
      id: "chat",
      dir,
      // Hono's context: the test's "session" is the cookie s=1.
      host: (c) => ((c as unknown as { req: { header(n: string): string | undefined } }).req.header("cookie") === "s=1"
        ? { hostName: "Demo", lang: "en", user: { name: "Agent Zero", role: "Agent" } } : null),
    });
  });

  it("with no session: 302 to the sign-in, coming back to the same page", async () => {
    const r = await app.request("/b/chat?room=general");
    expect(r.status).toBe(302);
    expect(r.headers.get("location")).toBe(`/sign-in?next=${encodeURIComponent("/b/chat?room=general")}`);
  });

  it("signed in: the built page with the host's facts, per person and never cached", async () => {
    const r = await app.request("/b/chat", { headers: { cookie: "s=1" } });
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toMatch(/^text\/html/);
    expect(r.headers.get("cache-control")).toBe("no-store");
    const html = await r.text();
    expect(facts(html)).toMatchObject({ user: { name: "Agent Zero" }, signInPath: "/sign-in", lang: "en" });
    // a place inside the screen is the same page (the screen reads the address)
    expect((await app.request("/b/chat/anything?x=1", { headers: { cookie: "s=1" } })).status).toBe(200);
  });

  it("serves its hashed assets, and nothing outside its assets folder", async () => {
    const js = await app.request("/b/chat/assets/index-abc.js");
    expect(js.status).toBe(200);
    expect(js.headers.get("content-type")).toMatch(/^text\/javascript/);
    expect(js.headers.get("cache-control")).toContain("immutable");
    for (const bad of ["/b/chat/assets/..%2Findex.html", "/b/chat/assets/%2e%2e%2f%2e%2e%2fsecret.js", "/b/chat/assets/missing.js", "/b/chat/assets/index-abc.exe"]) {
      expect((await app.request(bad)).status, bad).toBe(404);
    }
  });

  it("a block's own route under /b/<id>/ still wins", async () => {
    expect((await app.request("/b/chat/relay")).status).toBe(204);
  });

  it("screenDir finds a release's build, and none where there is none", () => {
    expect(screenDir(scratch, "chat")).toBe(dir);
    expect(screenDir(scratch, "docs")).toBeNull();
  });
});

describe("a host's frame: the screen in the host's own shell", () => {
  it("screenParts: the head without charset, viewport or title, and the body", () => {
    const filled = screenPage(PAGE.replace("</head>", '<meta charset="utf-8">\n<meta name="viewport" content="width=device-width">\n<title>chat</title>\n<link rel="stylesheet" href="/b/chat/assets/index-abc.css">\n</head>'), { lang: "en", user: { name: "A" } });
    const parts = screenParts(filled, "en");
    expect(parts.lang).toBe("en");
    expect(parts.body).toBe('<div id="root"></div>');
    expect(parts.head).toContain('<meta name="block-screen" content="chat">');
    expect(parts.head).toContain('<script type="module" src="/b/chat/assets/index-abc.js"></script>');
    expect(parts.head).toContain('<link rel="stylesheet" href="/b/chat/assets/index-abc.css">');
    expect(facts(parts.head)).toEqual({ lang: "en", user: { name: "A" } });
    expect(parts.head).not.toMatch(/<meta charset|name="viewport"|<title>/);
  });

  it("mountScreen with a frame serves the host's page around the screen's parts, per person", async () => {
    const dir = join(scratch, "framed", "chat", "dist");
    mkdirSync(join(dir, "assets"), { recursive: true });
    writeFileSync(join(dir, "index.html"), PAGE);
    const app = new Hono();
    mountScreen(app, {
      id: "chat",
      dir,
      host: () => ({ hostName: "Demo", lang: "en", user: { name: "Agent Zero" } }),
      frame: (_c, who, parts) => `<!doctype html><html lang="${parts.lang}"><head>${parts.head}</head><body class="k"><div class="k-app"><nav>${who.hostName}</nav><main>${parts.body}</main></div></body></html>`,
    });
    const r = await app.request("/b/chat");
    expect(r.status).toBe(200);
    expect(r.headers.get("cache-control")).toBe("no-store");
    const html = await r.text();
    expect(html).toMatch(/^<!doctype html><html lang="en"><head>/);
    expect(html).toContain('<main><div id="root"></div></main>');
    expect(facts(html)).toMatchObject({ user: { name: "Agent Zero" }, signInPath: "/sign-in" });
  });
});
