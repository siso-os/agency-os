// The People block on the reference host: base's map as host.access, the host's users(), lock through setActive().
import { Hono } from "hono";
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { blockHost, freshDatabase, onError, person, requireSession, type TestDb } from "@siso-blocks/host/testkit";
import { createPeopleBlock, readPeople } from "../src/server.ts";

let db: TestDb;
let pool: pg.Pool;
let app: Hono;
let owner: Awaited<ReturnType<typeof person>>;
let agent: Awaited<ReturnType<typeof person>>;
let bot: Awaited<ReturnType<typeof person>>;

/** The host's soft session on /b/* (as the blocks box gives it): the person when signed in, else nobody. */
function softSession(p: pg.Pool) {
  const guard = requireSession(p);
  return async (c: any, next: () => Promise<void>) => {
    await guard({ req: c.req, set: (k: string, v: unknown) => c.set(k, v), get: (k: string) => c.get(k), json: () => new Response(null) } as never, async () => {});
    return next();
  };
}

beforeAll(async () => {
  db = await freshDatabase("blocks_people");
  pool = db.pool;
  owner = await person(pool, "owner", "CEO");
  agent = await person(pool, "agent-a", "AGENT");
  bot = await person(pool, "bot-a", "BOT");
  app = new Hono();
  app.use("/api/*", requireSession(pool) as never);
  app.use("/b/*", softSession(pool) as never);
  createPeopleBlock({ hostName: "Test box", env: {} }).mount(app, blockHost(pool));
  app.onError((e, c) => onError(e, c as never));
});
afterAll(async () => {
  await db?.drop();
});

const get = (path: string, cookie?: string) => app.request(path, { headers: cookie ? { cookie } : {} });
const post = (path: string, cookie: string) => app.request(path, { method: "POST", headers: { cookie } });
// biome-ignore lint: a JSON answer, read loosely in a test
const body = async (r: Response): Promise<any> => r.json();

describe("who may do what, from the host alone", () => {
  it("every person the host knows, with what their roles hold in base's map", async () => {
    const r = await get("/api/b/people", owner.cookie);
    expect(r.status).toBe(200);
    const { data } = await body(r);
    expect(data.map).toBe("host");
    const of = (u: string) => data.people.find((p: { username: string }) => p.username === u);
    expect(of("owner").capabilities).toContain("people.manage");
    expect(of("agent-a").capabilities).toContain("docs.write");
    expect(of("agent-a").capabilities).not.toContain("people.manage");
    expect(of("bot-a").capabilities).toEqual([]);
    expect(data.roles.map((x: { id: string }) => x.id)).toEqual(["CEO", "SALES", "MARKETING", "SUPPORT", "PRODUCT", "ACCOUNTANT", "AGENT", "BOT"]);
    expect(data.capabilities.length).toBeGreaterThan(20);
  });

  it("a host with no map offered is asked capability by capability", async () => {
    const host = blockHost(pool, { CEO: ["*"], AGENT: ["*.read"] });
    const data = await readPeople(host, { id: owner.id, username: "owner", name: "owner", roles: ["CEO"] });
    expect(data.map).toBe("can");
    expect(data.people.find((p) => p.username === "agent-a")!.capabilities.every((c) => c.endsWith(".read"))).toBe(true);
  });

  it("me: anyone signed in sees what they may do; no people.read is a 403 on the list", async () => {
    const me = (await body(await get("/api/b/people/me", bot.cookie))).data;
    expect(me.username).toBe("bot-a");
    expect(me.capabilities).toEqual([]);
    expect((await get("/api/b/people", bot.cookie)).status).toBe(403);
    expect((await get("/api/b/people/me", agent.cookie)).status).toBe(200);
  });
});

describe("the page", () => {
  it("no session: to sign in and back; no people.read: a plain 403 page", async () => {
    const r = await get("/b/people");
    expect(r.status).toBe(302);
    expect(r.headers.get("location")).toBe("/sign-in?next=%2Fb%2Fpeople");
    const f = await get("/b/people", bot.cookie);
    expect(f.status).toBe(403);
    expect(await f.text()).toContain("people.read");
  });

  it("the owner sees everyone, the role table and Lock buttons; an agent sees no buttons", async () => {
    const html = await (await get("/b/people", owner.cookie)).text();
    expect(html).toContain('class="k-app" data-nav="hub"');
    expect(html).toContain("<code>people.manage</code>");
    expect(html).toContain(`action="/b/people/${agent.id}/lock"`);
    expect(html).not.toContain(`action="/b/people/${owner.id}/lock"`);
    expect(html).toMatch(/\/b\/people\/assets\/kit\.css\?v=[0-9a-f]{10}/);
    // On a phone, one row a capability with the roles that hold it, not eight columns.
    const phone = html.slice(html.indexOf('data-map="phone"'));
    expect(phone).toContain("<code>people.manage</code>");
    expect(phone).toMatch(/<code>docs\.read<\/code><\/b><span data-wrap>[^<]+<\/span><span data-wrap>Owner · [^<]*Agent<\/span>/);
    const seen = await (await get("/b/people", agent.cookie)).text();
    expect(seen).toContain("Agent");
    expect(seen).not.toContain('method="post"');
  });

  it("the kit's files are served, hashed", async () => {
    const r = await get("/b/people/assets/kit.css");
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toMatch(/text\/css/);
    expect((await get("/b/people/assets/nope.js")).status).toBe(404);
  });
});

describe("lock and unlock through the host", () => {
  it("only people.manage; never yourself", async () => {
    expect((await post(`/api/b/people/${bot.id}/lock`, agent.cookie)).status).toBe(403);
    const self = await post(`/api/b/people/${owner.id}/lock`, owner.cookie);
    expect(self.status).toBe(409);
    expect((await post("/api/b/people/999999/lock", owner.cookie)).status).toBe(404);
  });

  it("a locked person is refused at once, everywhere the host guards; unlock lets them sign in again", async () => {
    const p = await person(pool, "agent-b", "AGENT");
    expect((await get("/api/b/people/me", p.cookie)).status).toBe(200);
    const form = await post(`/b/people/${p.id}/lock`, owner.cookie);
    expect(form.status).toBe(303);
    expect(form.headers.get("location")).toBe("/b/people?note=locked");
    expect((await get("/api/b/people/me", p.cookie)).status).toBe(401);
    const list = (await body(await get("/api/b/people", owner.cookie))).data.people;
    expect(list.find((x: { username: string }) => x.username === "agent-b").active).toBe(false);
    expect(list.at(-1).username).toBe("agent-b"); // the locked go last
    const page = await (await get("/b/people?note=locked", owner.cookie)).text();
    expect(page).toContain("Locked. Their sessions ended");
    expect(page).toContain(`action="/b/people/${p.id}/unlock"`);
    // The locked open in place from one button; who can sign in stays the list.
    const fold = page.slice(page.indexOf('<details class="k-more"'), page.indexOf("</details>"));
    expect(fold).toMatch(/^<details class="k-more" data-band="locked"><summary class="k-btn">.*Show 1 locked person<\/summary>/);
    expect(fold).toContain(`action="/b/people/${p.id}/unlock"`);
    expect(fold).not.toContain(`action="/b/people/${agent.id}/lock"`);
    const r = await post(`/api/b/people/${p.id}/unlock`, owner.cookie);
    expect((await body(r)).data).toEqual({ id: p.id, active: true });
    expect((await pool.query("SELECT active FROM users WHERE id=$1", [p.id])).rows[0].active).toBe(true);
  });

  it("a host with no setActive: no buttons, and the route says where people live", async () => {
    const other = new Hono();
    other.use("/api/*", requireSession(pool) as never);
    const host = { ...blockHost(pool), setActive: undefined };
    createPeopleBlock({ env: {} }).mount(other, host);
    const r = await other.request(`/api/b/people/${bot.id}/lock`, { method: "POST", headers: { cookie: owner.cookie } });
    expect(r.status).toBe(501);
  });

  it("a client's page has that client's name and no mark it did not ask for, and an owner is not told to ask an owner", async () => {
    const page = async (hostName: string): Promise<string> => {
      const box = new Hono();
      box.use("/b/*", softSession(pool) as never);
      createPeopleBlock({ hostName, env: {} }).mount(box, { ...blockHost(pool), setActive: undefined });
      return (await box.request("/b/people", { headers: { cookie: owner.cookie } })).text();
    };
    const client = await page("Maple Street");
    expect(client).toContain("<b>Maple Street</b>");
    expect(client).not.toContain("i-lion");
    expect(client).toContain("where Maple Street keeps them");
    expect(client).not.toContain("Only an owner");
    // A host that forgot its name gets no mark of ours either, and one with a mark gets its own.
    expect(await page("Agency OS")).not.toMatch(/s[i]so|lion/i);
    expect(client).not.toMatch(/s[i]so|lion/i);
    const marked = new Hono();
    marked.use("/b/*", softSession(pool) as never);
    createPeopleBlock({ hostName: "Maple Street", mark: "house", env: {} }).mount(marked, blockHost(pool));
    const html = await (await marked.request("/b/people", { headers: { cookie: owner.cookie } })).text();
    expect(html).toContain('<svg class="k-mark" aria-hidden="true"><use href="#i-house"/></svg>');
    for (const [, path] of html.matchAll(/(?:href|src)="(\/b\/people\/assets\/[^"]+)"/g)) expect(await (await marked.request(path!)).text(), path).not.toMatch(/s[i]so|lion/i);
  });
});
