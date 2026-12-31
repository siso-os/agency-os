// Campaign links (src/umami-links.ts): who lists and makes them, and the one address a link may send its visitor to.
// Real Postgres behind the SISO test host; Umami is a stand-in that keeps what Umami 3.5.0 does with links (read from
// its image): POST /api/links takes name, url (anything `new URL()` parses), a slug of 8+ and a teamId, and
// answers the link; GET /api/teams/<id>/links answers {data}; GET /api/links/charts?ids= answers {data: {id: {total}}}.
// The stand-in accepts javascript: too, as Umami does: the OS must refuse it before Umami sees it.
import { Hono } from "hono";
import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { migrateBlock } from "@siso-blocks/host";
import { blockHost, freshDatabase, person as hostPerson, requireSession, type Person, type TestDb } from "@siso-blocks/host/testkit";
import { configFromEnv, createSsoBlock } from "../src/server.ts";
import { diaChiLink, slugMoi } from "../src/umami-links.ts";

const ADMIN_PASSWORD = "umami-admin-pass-0123"; // gitleaks:allow (a made-up test password)
const ENV = {
  SSO_HOST_URL: "https://os.test", SSO_EMAIL_DOMAIN: "shop.test",
  SSO_ANALYTICS_PUBLIC_URL: "https://analytics.test", SSO_ANALYTICS_UPSTREAM: "http://umami.internal:3000",
  SSO_ANALYTICS_ADMIN_PASSWORD: ADMIN_PASSWORD, SSO_ANALYTICS_TEAM_ID: "team-shop",
  SSO_ANALYTICS_LINK_HOSTS: "shop.test, www.shop.test",
};

function fakeUmami() {
  const links: { id: string; name: string; url: string; slug: string; teamId: string; createdAt: string }[] = [];
  const clicks = new Map<string, number>();
  const calls: string[] = [];
  let down = false;
  const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
  const fetchFn = (async (input: string | URL | Request, init?: RequestInit) => {
    if (down) throw new TypeError("fetch failed");
    const url = new URL(String(input));
    const method = init?.method ?? "GET";
    calls.push(`${method} ${url.pathname}${url.search}`);
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    if (method === "POST" && url.pathname === "/api/auth/login") {
      return body.username === "admin" && body.password === ADMIN_PASSWORD ? json({ token: "tok-admin" }) : json({ error: "no" }, 401);
    }
    if (new Headers(init?.headers).get("authorization") !== "Bearer tok-admin") return json({ error: "Unauthorized" }, 401);
    if (method === "POST" && url.pathname === "/api/links") {
      try { new URL(body.url); } catch { return json({ error: { message: "Invalid URL." } }, 400); }
      if (String(body.slug).length < 8 || links.some((l) => l.slug === body.slug)) return json({ error: { message: "slug" } }, 400);
      const l = { id: `00000000-0000-4000-8000-${String(links.length + 1).padStart(12, "0")}`, name: body.name, url: body.url, slug: body.slug, teamId: body.teamId, createdAt: new Date(Date.UTC(2026, 11, 3, 0, links.length)).toISOString() };
      links.push(l);
      return json(l);
    }
    if (method === "GET" && url.pathname === "/api/teams/team-shop/links") return json({ data: links, count: links.length, page: 1, pageSize: 100 });
    if (method === "GET" && url.pathname === "/api/links/charts") {
      const ids = (url.searchParams.get("ids") ?? "").split(",");
      if (ids.length > 20) return json({ error: "too many" }, 400);
      return json({ data: Object.fromEntries(ids.map((id) => [id, { values: [], total: clicks.get(id) ?? 0 }])) });
    }
    return json({ error: "Not found" }, 404);
  }) as typeof fetch;
  return { links, clicks, calls, fetchFn, setDown: (v: boolean) => { down = v; } };
}

let db: TestDb;
let pool: pg.Pool;
let umami: ReturnType<typeof fakeUmami>;
const person = (username: string, role: string): Promise<Person> => hostPerson(pool, username, role);
function mount(env: Record<string, string> = ENV): Hono {
  const h = new Hono();
  h.use("/api/*", requireSession(pool) as never);
  createSsoBlock({ config: configFromEnv(env), peopleCacheMs: 0, fetchFn: umami.fetchFn }).mount(h, blockHost(pool, {}));
  return h;
}
const list = (app: Hono, p?: Person) => Promise.resolve(app.request("/api/b/sso/analytics/links", { headers: p ? { cookie: p.cookie } : {} }));
const make = (app: Hono, p: Person, body: unknown) =>
  Promise.resolve(app.request("/api/b/sso/analytics/links", { method: "POST", headers: { cookie: p.cookie, "content-type": "application/json" }, body: JSON.stringify(body) }));
const GOOD = { ten: "Tết 2027 · bài Facebook 1", dich: "https://shop.test/san-pham/noi-chien?ref=home#top", nguon: "facebook", kenh: "social", chien_dich: "tet_2027", noi_dung: "post_1" };

beforeAll(async () => {
  db = await freshDatabase("blocks_sso_links_test");
  pool = db.pool;
  umami = fakeUmami();
  await migrateBlock(pool, createSsoBlock({ config: configFromEnv(ENV), peopleCacheMs: 0 }));
});
beforeEach(() => { umami = fakeUmami(); });
afterAll(async () => { await db?.drop(); });

describe("who lists and makes campaign links", () => {
  it("marketing makes one: the shop address with its UTM values, kept by Umami in the shop's team, logged by name", async () => {
    const app = mount();
    const mkt = await person("links.mkt", "MARKETING");
    const r = await make(app, mkt, GOOD);
    expect(r.status).toBe(200);
    const link = (await r.json()) as { slug: string; short_url: string; url: string; utm: Record<string, string> };
    expect(link.url).toBe("https://shop.test/san-pham/noi-chien?ref=home&utm_source=facebook&utm_medium=social&utm_campaign=tet_2027&utm_content=post_1");
    expect(link.slug).toMatch(/^[a-z2-7]{10}$/);
    expect(link.short_url).toBe(`https://analytics.test/q/${link.slug}`);
    expect(link.utm).toEqual({ source: "facebook", medium: "social", campaign: "tet_2027", content: "post_1" });
    expect(umami.links.map((l) => [l.teamId, l.name])).toEqual([["team-shop", GOOD.ten]]);
    const logged = (await pool.query("SELECT username, action, detail FROM sso.activity WHERE action='link.create'")).rows;
    expect(logged.at(-1)).toMatchObject({ username: "links.mkt", detail: { slug: link.slug } });
  });

  it("the CEO and marketing see every link with its clicks over 30 days, newest first; a seller, nobody signed in, refused", async () => {
    const app = mount();
    const ceo = await person("links.ceo", "CEO");
    const a = (await (await make(app, ceo, GOOD)).json()) as { id: string };
    const b = (await (await make(app, ceo, { ...GOOD, ten: "Zalo OA", nguon: "zalo", kenh: "message", noi_dung: "" })).json()) as { id: string };
    umami.clicks.set(a.id, 7);
    const r = await list(app, await person("links.mkt2", "MARKETING"));
    expect(r.status).toBe(200);
    const got = (await r.json()) as { items: { id: string; click_30n: number; utm: { source: string; content: string | null } }[]; hosts: string[] };
    expect(got.items.map((x) => [x.id, x.click_30n, x.utm.source, x.utm.content])).toEqual([[b.id, 0, "zalo", null], [a.id, 7, "facebook", "post_1"]]);
    expect(got.hosts).toEqual(["shop.test", "www.shop.test"]);
    expect((await list(app, await person("links.sale", "SALE_LE"))).status).toBe(403);
    expect((await make(app, await person("links.sale2", "SALE_LE"), GOOD)).status).toBe(403);
    expect((await list(app)).status).toBe(401);
    expect(umami.links).toHaveLength(2);
  });

  it("more than 20 links are counted 20 at a time (Umami's charts take at most 20 ids)", async () => {
    const app = mount();
    const ceo = await person("links.ceo2", "CEO");
    for (let i = 0; i < 23; i++) await make(app, ceo, { ...GOOD, ten: `Link ${i}` });
    const got = (await (await list(app, ceo)).json()) as { items: unknown[] };
    expect(got.items).toHaveLength(23);
    expect(umami.calls.filter((c) => c.startsWith("GET /api/links/charts"))).toHaveLength(2);
  });
});

describe("the one address a link may send its visitor to", () => {
  it.each([
    ["http", { dich: "http://shop.test/x" }], ["another host", { dich: "https://evil.test/x" }],
    ["a look-alike host", { dich: "https://shop.test.evil.test/x" }], ["a user in the address", { dich: "https://a:b@shop.test/x" }],
    ["javascript:", { dich: "javascript:alert(1)" }], ["data:", { dich: "data:text/html,hi" }], ["not an address", { dich: "shop.test/x" }],
    ["an upper-case UTM value", { nguon: "Facebook" }], ["a UTM value with a space", { chien_dich: "tet 2027" }],
    ["a UTM value with a quote", { noi_dung: "a\"b" }], ["no campaign", { chien_dich: "" }], ["no name", { ten: "  " }],
    ["a 65-character UTM value", { kenh: "a".repeat(65) }],
  ])("refuses %s with 400 before Umami is asked", async (_why, change) => {
    const app = mount();
    const r = await make(app, await person(`links.bad.${Math.random().toString(36).slice(2, 8)}`, "CEO"), { ...GOOD, ...change });
    expect(r.status).toBe(400);
    expect(umami.calls.filter((c) => c.startsWith("POST /api/links"))).toEqual([]);
  });

  it("replaces the destination's own utm_* values, keeps its other values, drops its #fragment", () => {
    const r = diaChiLink({ ...GOOD, dich: "https://WWW.shop.test/a?UTM_SOURCE=x&utm_campaign=old&color=red#y" }, ["www.shop.test"]);
    expect(r).toEqual({ url: "https://www.shop.test/a?color=red&utm_source=facebook&utm_medium=social&utm_campaign=tet_2027&utm_content=post_1" });
  });

  it("a slug is 10 characters of a-z and 2-7, a new one each time", () => {
    const s = new Set(Array.from({ length: 200 }, slugMoi));
    expect(s.size).toBe(200);
    for (const x of s) expect(x).toMatch(/^[a-z2-7]{10}$/);
  });
});

describe("when it is not set up, or Umami is away", () => {
  it("no SSO_ANALYTICS_LINK_HOSTS: links can be listed, none can be made (503, says who sets it)", async () => {
    const { SSO_ANALYTICS_LINK_HOSTS: _h, ...noHosts } = ENV;
    const app = mount(noHosts);
    const ceo = await person("links.ceo3", "CEO");
    expect((await list(app, ceo)).status).toBe(200);
    const r = await make(app, ceo, GOOD);
    expect([r.status, ((await r.json()) as { detail: string }).detail]).toEqual([503, expect.stringContaining("người quản trị máy chủ")]);
  });

  it("Umami down: 502 with a sentence, and nothing of the admin's sign-in in any answer", async () => {
    const app = mount();
    const ceo = await person("links.ceo4", "CEO");
    umami.setDown(true);
    for (const r of [await list(app, ceo), await make(app, ceo, GOOD)]) {
      const text = await r.text();
      expect(r.status).toBe(502);
      expect(text).not.toContain(ADMIN_PASSWORD);
      expect(text).not.toContain("tok-admin");
    }
  });

  it("without the analytics app at all, the routes are not there", async () => {
    const { SSO_ANALYTICS_PUBLIC_URL: _p, ...noApp } = ENV;
    const app = mount(noApp);
    expect((await list(app, await person("links.ceo5", "CEO"))).status).toBe(404);
  });
});
