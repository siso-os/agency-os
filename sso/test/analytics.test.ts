// Umami ("Phân tích web", gate app analytics): who sees it, and the start step that signs a person into Umami's own
// accounts (src/umami.ts). Real Postgres behind the SISO test host; Umami is a stand-in that keeps Umami 3.5's rules
// that matter here: names are stored lowercased, a token is bound to the password it was made with (a new password ends
// the old tokens), only its admin may make or change accounts, and a second team join answers 400 "already a member".
import { Hono } from "hono";
import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { migrateBlock } from "@siso-blocks/host";
import { blockHost, freshDatabase, person as hostPerson, requireSession, type Person, type TestDb } from "@siso-blocks/host/testkit";
import { configFromEnv, createSsoBlock } from "../src/server.ts";
import { umamiNext, umamiUserId } from "../src/umami.ts";

const ADMIN_PASSWORD = "umami-admin-pass-0123";
const ENV = {
  SSO_HOST_URL: "https://os.test",
  SSO_EMAIL_DOMAIN: "shop.test",
  SSO_ANALYTICS_PUBLIC_URL: "https://analytics.test",
  SSO_ANALYTICS_UPSTREAM: "http://umami.internal:3000",
  SSO_ANALYTICS_ADMIN_PASSWORD: ADMIN_PASSWORD,
  SSO_ANALYTICS_TEAM_ID: "team-shop",
};

/** zod 4's z.uuid(), which Umami 3.5's POST /api/users holds an `id` to. */
const UUID = /^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$/;

/** Umami 3.5 as far as the start step sees it (src/app/api: auth/login, admin/users, users, users/[userId],
 *  teams/[teamId]/users, teams/[teamId]/users/[userId]). `slow` makes every answer wait a little, so two starts at once
 *  interleave the way two browser tabs do. */
function fakeUmami({ slow = false } = {}) {
  type U = { id: string; username: string; password: string; role: string };
  const users: U[] = [{ id: "u-admin", username: "admin", password: ADMIN_PASSWORD, role: "admin" }];
  const team: { userId: string; role: string }[] = [];
  const calls: string[] = [];
  const bodies: string[] = [];
  let down = false;
  const tokenFor = (u: U) => `tok:${u.id}:${u.password.length}:${u.password.slice(0, 6)}`;
  const userOf = (auth: string | null) => users.find((u) => auth === `Bearer ${tokenFor(u)}`);
  const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
  const fetchFn = (async (input: string | URL | Request, init?: RequestInit) => {
    if (slow) await new Promise((r) => setTimeout(r, 5));
    if (down) throw new TypeError("fetch failed");
    const url = new URL(String(input));
    const method = init?.method ?? "GET";
    calls.push(`${method} ${url.pathname}`);
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    if (init?.body) bodies.push(String(init.body));
    const me = userOf(new Headers(init?.headers).get("authorization"));
    if (method === "POST" && url.pathname === "/api/auth/login") {
      const u = users.find((x) => x.username === String(body.username).toLowerCase() && x.password === body.password);
      return u ? json({ token: tokenFor(u), user: { id: u.id, username: u.username, role: u.role } }) : json({ error: { message: "incorrect-username-password" } }, 401);
    }
    if (!me || me.role !== "admin") return json({ error: { message: "Unauthorized" } }, 401);
    if (method === "GET" && url.pathname === "/api/admin/users") {
      const q = url.searchParams.get("search") ?? "";
      return json({ data: users.filter((u) => u.username.includes(q)).map(({ password: _p, ...u }) => u), count: users.length });
    }
    if (method === "POST" && url.pathname === "/api/users") {
      if (body.id !== undefined && !UUID.test(String(body.id))) return json({ error: { message: "Invalid UUID" } }, 400);
      if (users.some((u) => u.username === String(body.username).toLowerCase())) return json({ error: { message: "User already exists" } }, 400);
      if (body.id !== undefined && users.some((u) => u.id === body.id)) return json({ error: { message: "Unique constraint failed on the fields: (`user_id`)" } }, 500);
      const u = { id: String(body.id ?? `u-${users.length}`), username: String(body.username).toLowerCase(), password: body.password, role: body.role };
      users.push(u);
      return json({ id: u.id, username: u.username, role: u.role });
    }
    const one = /^\/api\/users\/([^/]+)$/.exec(url.pathname);
    if (method === "GET" && one) {
      const u = users.find((x) => x.id === one[1]);
      return json(u ? { id: u.id, username: u.username, role: u.role } : null);
    }
    if (method === "POST" && one) {
      const u = users.find((x) => x.id === one[1]);
      if (!u) return json({ error: { message: "Not found" } }, 404);
      const name = body.username === undefined ? u.username : String(body.username).toLowerCase();
      if (users.some((x) => x.username === name && x.id !== u.id)) return json({ error: { message: "User already exists" } }, 400);
      Object.assign(u, { password: body.password ?? u.password, role: body.role ?? u.role, username: name });
      return json({ id: u.id, username: u.username, role: u.role });
    }
    if (method === "POST" && url.pathname === "/api/teams/team-shop/users") {
      if (team.some((t) => t.userId === body.userId)) return json({ error: { message: "User is already a member of the Team." } }, 400);
      team.push({ userId: body.userId, role: body.role });
      return json({ ok: true });
    }
    const member = /^\/api\/teams\/team-shop\/users\/([^/]+)$/.exec(url.pathname);
    if (method === "POST" && member) {
      const t = team.find((x) => x.userId === member[1]);
      if (!t) return json({ error: { message: "The User does not exists on this team." } }, 400);
      t.role = String(body.role);
      return json(t);
    }
    return json({ error: { message: "Not found" } }, 404);
  }) as typeof fetch;
  /** The account a token signs in as, while Umami still accepts it (a new password ends it); else null. */
  const accountOf = (token: string) => userOf(`Bearer ${token}`) ?? null;
  /** What a token may do in Umami now: its account's role and its role in the shop's team; null once refused. */
  const rights = (token: string) => {
    const u = accountOf(token);
    return u ? { role: u.role, team: team.find((t) => t.userId === u.id)?.role ?? null } : null;
  };
  const people = () => users.filter((u) => u.username !== "admin");
  return { users, team, calls, bodies, fetchFn, tokenFor, accountOf, rights, people, setDown: (v: boolean) => { down = v; } };
}

let db: TestDb;
let pool: pg.Pool;
let app: Hono;
let umami: ReturnType<typeof fakeUmami>;

const person = (username: string, role: string): Promise<Person> => hostPerson(pool, username, role);
const get = (path: string, cookie?: string) => Promise.resolve(app.request(path, { headers: cookie ? { cookie } : {} }));
const post = (path: string, as: Person, body: unknown) =>
  Promise.resolve(app.request(path, { method: "POST", headers: { cookie: as.cookie, "content-type": "application/json" }, body: JSON.stringify(body) }));
const navIds = async (p: Person) => ((await (await get("/api/b/sso/apps", p.cookie)).json()) as { apps: { id: string; url: string }[] }).apps;

function mount(env: Record<string, string>): Hono {
  const h = new Hono();
  h.use("/api/*", requireSession(pool) as never);
  createSsoBlock({ config: configFromEnv(env), peopleCacheMs: 0, fetchFn: umami.fetchFn }).mount(h, blockHost(pool, {}));
  return h;
}

/** Through the gate the way a browser goes: a ticket from the OS, the callback on Umami's origin. The gate cookie. */
async function gateCookie(who: Person, next = "/sso/analytics/start"): Promise<string> {
  const ve = await post("/api/b/sso/ve", who, { app: "analytics", next });
  expect(ve.status).toBe(200);
  const cb = new URL(((await ve.json()) as { redirect: string }).redirect);
  expect(`${cb.origin}${cb.pathname}`).toBe("https://analytics.test/sso/analytics/callback");
  const back = await get(`${cb.pathname}${cb.search}`);
  expect(back.status).toBe(302);
  expect(back.headers.get("location")).toBe(next);
  return back.headers.get("set-cookie")!.split(";")[0]!;
}

/** The start step's answer: the token handed to Umami's /sso page, and where it sends the person. */
function handed(res: Response): { token: string; url: string } {
  expect(res.status).toBe(302);
  const loc = new URL(res.headers.get("location")!, "https://analytics.test");
  expect(loc.pathname).toBe("/sso");
  expect(res.headers.get("cache-control")).toBe("no-store");
  expect(res.headers.get("referrer-policy")).toBe("no-referrer");
  return { token: loc.searchParams.get("token")!, url: loc.searchParams.get("url")! };
}

beforeAll(async () => {
  db = await freshDatabase("blocks_sso_analytics_test");
  pool = db.pool;
  umami = fakeUmami();
  await migrateBlock(pool, createSsoBlock({ config: configFromEnv(ENV), peopleCacheMs: 0 }));
});
beforeEach(() => {
  umami = fakeUmami();
  app = mount(ENV);
});
afterAll(async () => {
  await db?.drop();
});

describe("who sees Phân tích web (Umami)", () => {
  it("is a gate app for CEO and MARKETING, and the nav opens its start step on Umami's origin", async () => {
    const a = configFromEnv(ENV).apps.find((x) => x.id === "analytics")!;
    expect([a.kind, a.roles, a.upstream, a.toolAdmin?.managerRoles, a.toolAdmin?.teamId]).toEqual(["gate", ["CEO", "MARKETING"], "http://umami.internal:3000", ["CEO"], "team-shop"]);
    for (const role of ["CEO", "MARKETING"]) {
      const p = await person(`see-${role.toLowerCase()}`, role);
      expect(await navIds(p)).toEqual([{ id: "analytics", ten: "Phân tích web (Umami)", tool: "Umami", url: "https://analytics.test/sso/analytics/start?lang=vi" }]);
    }
  });

  it("is not listed, and its gate refuses, for every other role", async () => {
    for (const role of ["SALE_LE", "CS_SI", "KE_TOAN", "SAN_PHAM", "DEALER", "KHACH"]) {
      const p = await person(`nosee-${role.toLowerCase()}`, role);
      expect(await navIds(p)).toEqual([]);
      expect((await post("/api/b/sso/ve", p, { app: "analytics", next: "/" })).status).toBe(403);
    }
    expect(umami.calls).toEqual([]);
  });

  it("is off, not listed and with no gate, until its public URL, Umami's server, admin password and team are all set", async () => {
    const ceo = await person("tuan-nopw", "CEO");
    for (const key of ["SSO_ANALYTICS_PUBLIC_URL", "SSO_ANALYTICS_UPSTREAM", "SSO_ANALYTICS_ADMIN_PASSWORD", "SSO_ANALYTICS_TEAM_ID"] as const) {
      const { [key]: _gone, ...env } = ENV;
      expect(configFromEnv(env).apps.map((x) => x.id), key).not.toContain("analytics");
      app = mount(env);
      expect(await navIds(ceo), key).toEqual([]);
      expect((await get("/sso/analytics/gate")).status, key).toBe(404);
      expect((await get(START)).status, key).toBe(404);
    }
    expect(configFromEnv({ ...ENV, SSO_ANALYTICS_ADMIN_PASSWORD: "short" }).apps.map((x) => x.id)).not.toContain("analytics");
  });
});

describe("the start step signs the person into Umami as themselves", () => {
  it("with no gate session goes to the OS's sign-in first, and asks Umami nothing", async () => {
    const res = await get("/sso/analytics/start?next=%2Fwebsites%2Fw1");
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe(`https://os.test/b/sso/vao?app=analytics&next=${encodeURIComponent("/sso/analytics/start?next=%2Fwebsites%2Fw1")}`);
    expect(umami.calls).toEqual([]);
  });

  it("the CEO: their own account, found by an id made from their OS id, manager of the shop's team, never a Umami admin", async () => {
    const ceo = await person("Tuấn", "CEO");
    const out = handed(await get("/sso/analytics/start", await gateCookie(ceo)));
    const u = umami.users.find((x) => x.username.startsWith("tuan."))!;
    expect([u.id, u.username, u.role]).toEqual([umamiUserId(ceo.id), `tuan.${ceo.id}`, "view-only"]);
    expect(out).toEqual({ token: umami.tokenFor(u), url: "/teams/team-shop/websites" });
    expect(umami.team).toEqual([{ userId: u.id, role: "team-manager" }]);
  });

  it("MARKETING: view-only, in the shop's team view-only; a second visit gives a new password, ending the first token", async () => {
    const mkt = await person("lan-mkt", "MARKETING");
    const cookie = await gateCookie(mkt);
    const first = handed(await get("/sso/analytics/start?next=%2Fwebsites%2Fw1%2Futm", cookie));
    const u = umami.users.find((x) => x.username === `lan-mkt.${mkt.id}`)!;
    expect([u.role, first.url]).toEqual(["view-only", "/websites/w1/utm"]);
    expect(umami.team).toEqual([{ userId: u.id, role: "team-view-only" }]);
    const second = handed(await get("/sso/analytics/start", cookie));
    expect(second.token).toBe(umami.tokenFor(u));
    expect(second.token).not.toBe(first.token);
    expect(umami.users.filter((x) => x.username === u.username)).toHaveLength(1);
    expect(umami.team).toHaveLength(1);
  });

  it("a person locked or moved to another role after the gate let them in is sent back to the sign-in, and Umami is not asked", async () => {
    const mkt = await person("hoa-mkt", "MARKETING");
    const cookie = await gateCookie(mkt);
    await pool.query("UPDATE users SET role='SALE_LE' WHERE id=$1", [mkt.id]);
    expect((await get("/sso/analytics/start", cookie)).headers.get("location")).toMatch(/^https:\/\/os\.test\/b\/sso\/vao\?app=analytics/);
    const ceo = await person("minh-ceo", "CEO");
    const ceoCookie = await gateCookie(ceo);
    await pool.query("UPDATE users SET active=false WHERE id=$1", [ceo.id]);
    expect((await get("/sso/analytics/start", ceoCookie)).headers.get("location")).toMatch(/^https:\/\/os\.test\/b\/sso\/vao/);
    expect(umami.calls).toEqual([]);
  });

  it("another tool's gate cookie does not open Umami", async () => {
    const env = { ...ENV, SSO_WATCH_PUBLIC_URL: "https://watch.test" };
    app = mount(env);
    const mkt = await person("an-mkt", "MARKETING");
    const ve = await post("/api/b/sso/ve", mkt, { app: "watch", next: "/" });
    const cb = new URL(((await ve.json()) as { redirect: string }).redirect);
    const watchCookie = (await get(`${cb.pathname}${cb.search}`)).headers.get("set-cookie")!.split(";")[0]!;
    expect(watchCookie).toMatch(/^blocks_sso_watch=/);
    expect((await get("/sso/analytics/start", watchCookie)).status).toBe(302);
    expect((await get("/sso/analytics/start", watchCookie)).headers.get("location")).toMatch(/\/b\/sso\/vao\?app=analytics/);
    expect(umami.calls).toEqual([]);
  });

  it("Umami down or refusing: a plain page in both languages, never a token, never the admin password", async () => {
    const ceo = await person("khoa-ceo", "CEO");
    const cookie = await gateCookie(ceo);
    umami.setDown(true);
    let res = await get("/sso/analytics/start", cookie);
    expect(res.status).toBe(502);
    let page = await res.text();
    expect(page).toContain("Umami chưa sẵn sàng đăng nhập bằng");
    expect(page).toContain("Umami cannot sign you in with");
    umami.setDown(false);
    umami.users[0]!.password = "rotated-elsewhere";
    res = await get("/sso/analytics/start", cookie);
    expect(res.status).toBe(502);
    page = await res.text();
    expect(page).not.toContain(ADMIN_PASSWORD);
    expect(res.headers.get("location")).toBeNull();
    const logged = JSON.stringify((await pool.query("SELECT detail FROM sso.activity WHERE app='analytics'")).rows);
    expect(logged).not.toContain(ADMIN_PASSWORD);
    expect(logged).not.toContain("tok:");
  });

  it("the admin password goes only to Umami's own sign-in, and each person's password is fresh and long", async () => {
    const ceo = await person("vy-ceo", "CEO");
    handed(await get("/sso/analytics/start", await gateCookie(ceo)));
    const sent = umami.bodies.map((b) => JSON.parse(b) as Record<string, string>);
    expect(sent.filter((b) => b.password === ADMIN_PASSWORD).map((b) => b.username)).toEqual(["admin"]);
    const own = sent.filter((b) => b.password && b.password !== ADMIN_PASSWORD).map((b) => b.password!);
    expect(own.length).toBeGreaterThanOrEqual(2);
    expect(new Set(own).size).toBe(1);
    expect(own[0]!.length).toBeGreaterThanOrEqual(32);
  });
});

describe("where Umami's /sso page may send the person", () => {
  it.each([
    ["/websites/w1", "/websites/w1"], ["", "/land"], ["/", "/land"], [undefined, "/land"], ["/sso?token=x&url=/", "/land"],
    ["//evil.test/x", null], ["https://evil.test", null], ["/a:b", null], ["/\\evil.test", null], ["/\t/x", null], ["/%0a/x", null],
    ["/%5Cx", null], ["/%2f%2fx", null], ["/%zz", null], [42, null],
  ])("next %j -> %j", (raw, want) => {
    expect(umamiNext(raw, "/land")).toBe(want);
  });

  it("an account id is a version 5 UUID of the OS id: the same for the same person, different for another", () => {
    expect(umamiUserId("9")).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(umamiUserId("9")).toBe(umamiUserId("9"));
    expect(new Set(["9", "09", "9 ", "nguyen-thu.9", "10"].map(umamiUserId)).size).toBe(5);
  });
});

const START = "/sso/analytics/start";
/** The question the door's forward_auth asks the gate before a request reaches Umami. */
const ask = (cookie: string, uri: string, method = "GET") =>
  Promise.resolve(app.request("/sso/analytics/gate", { headers: { cookie, "x-forwarded-uri": uri, "x-forwarded-method": method } }));

describe("the start step's next address: a plain local path, or 400 and no redirect", () => {
  // Umami's /sso page checks only "starts with /, not //, no colon" (src/app/sso/SSOPage.tsx); a browser drops a TAB,
  // LF or CR from a URL, so "/<TAB>/evil.test" became //evil.test, another site.
  it.each([
    ["TAB", "/\t/evil.test"], ["LF", "/\n/evil.test"], ["CR", "/\r/evil.test"],
    ["TAB encoded", "/%09/evil.test"], ["LF encoded", "/%0A/evil.test"], ["CR encoded", "/%0d/evil.test"],
    ["two slashes", "//evil.test"], ["slash backslash", "/\\evil.test"], ["slashes encoded", "/%2F%2Fevil.test"],
    ["a scheme", "https://evil.test/"], ["javascript", "javascript:alert(1)"], ["an @", "/x@evil.test"],
    ["a space", "/a b"], ["a NUL encoded", "/a%00b"],
  ])("refuses %s", async (_label, next) => {
    const cookie = await gateCookie(await person(`next-${Math.random().toString(36).slice(2, 10)}`, "MARKETING"));
    const before = umami.calls.length;
    const res = await get(`${START}?next=${encodeURIComponent(next)}`, cookie);
    expect([res.status, res.headers.get("location")]).toEqual([400, null]);
    expect(umami.calls.length).toBe(before);
  });

  it.each([
    "/websites/7f3c2d1e-0b1a-4c2d-9e8f-1a2b3c4d5e6f/utm", "/teams/team-shop/websites", "/websites/7f3c2d1e?date=30day&unit=day",
  ])("accepts the honest path %s", async (next) => {
    const cookie = await gateCookie(await person(`ok-${Math.random().toString(36).slice(2, 10)}`, "MARKETING"));
    expect(handed(await get(`${START}?next=${encodeURIComponent(next)}`, cookie)).url).toBe(next);
  });
});

describe("one Umami account per OS person, found by their OS id, never by a name from anywhere", () => {
  it("two people whose names collide get two accounts, and a renamed person keeps theirs", async () => {
    const a = await person("Nguyễn Thử", "CEO");
    const b = await person(`nguyen-thu.${a.id}`, "MARKETING");
    const aCookie = await gateCookie(a);
    const ta = handed(await get(START, aCookie)).token;
    const tb = handed(await get(START, await gateCookie(b))).token;
    const [accA, accB] = [umami.accountOf(ta), umami.accountOf(tb)];
    expect(accB).not.toBeNull();
    expect(accA?.id).not.toBe(accB?.id);
    expect(umami.accountOf(ta)?.id).toBe(accA?.id);
    await pool.query("UPDATE users SET username='Nguyễn Thử Mới' WHERE id=$1", [a.id]);
    const ta2 = handed(await get(START, aCookie)).token;
    expect(umami.accountOf(ta2)?.id).toBe(accA?.id);
    expect(umami.people()).toHaveLength(2);
  });

  it("a start that names someone else (?as=, x-acme-user) still signs in the gate's person only", async () => {
    const victim = await person("chi-victim", "CEO");
    const vt = handed(await get(START, await gateCookie(victim))).token;
    const victimAccount = umami.accountOf(vt)!;
    const mkt = await person("kha-mkt", "MARKETING");
    const cookie = await gateCookie(mkt);
    for (const as of [victim.id, victimAccount.username, "chi-victim"]) {
      const res = await app.request(`${START}?as=${encodeURIComponent(as)}`, {
        headers: { cookie, "x-acme-user": as, "x-acme-email": victimAccount.username },
      });
      const mine = umami.accountOf(handed(res).token)!;
      expect(mine.id).not.toBe(victimAccount.id);
      expect(mine.username).toContain("kha-mkt");
      expect(umami.accountOf(vt)?.id).toBe(victimAccount.id);
    }
    expect(umami.people()).toHaveLength(2);
  });

  it("two tabs starting at the same moment: the second finds the account the first made", async () => {
    umami = fakeUmami({ slow: true });
    app = mount(ENV);
    const cookie = await gateCookie(await person("hai-tab", "MARKETING"));
    const [one, two] = await Promise.all([get(START, cookie), get(START, cookie)]);
    expect([one.status, two.status]).toEqual([302, 302]);
    expect(umami.people()).toHaveLength(1);
    const alive = [handed(one).token, handed(two).token].filter((t) => umami.accountOf(t));
    expect(alive).toHaveLength(1);
  });
});

describe("a person's Umami rights follow their OS role on every request through the door", () => {
  it("nobody is a Umami admin through the door: the CEO manages the shop's team, everyone else views it", async () => {
    const ceo = await person("thanh-ceo", "CEO");
    const mkt = await person("ngoc-mkt", "MARKETING");
    expect(umami.rights(handed(await get(START, await gateCookie(ceo))).token)).toEqual({ role: "view-only", team: "team-manager" });
    expect(umami.rights(handed(await get(START, await gateCookie(mkt))).token)).toEqual({ role: "view-only", team: "team-view-only" });
    expect(umami.users.filter((u) => u.role === "admin").map((u) => u.username)).toEqual(["admin"]);
  });

  it("a CEO moved to MARKETING: the very next request carries no more than MARKETING's rights", async () => {
    const boss = await person("bao-ceo", "CEO");
    const cookie = await gateCookie(boss);
    const t1 = handed(await get(START, cookie)).token;
    expect((await ask(cookie, "/api/websites/w1", "POST")).status).toBe(200);
    await pool.query("UPDATE users SET role='MARKETING' WHERE id=$1", [boss.id]);
    // The very next request: an API call is refused, a page goes back through the start step.
    expect((await ask(cookie, "/api/websites/w1", "POST")).status).toBe(401);
    const page = await ask(cookie, "/websites/w1");
    expect([page.status, page.headers.get("location")]).toEqual([302, "https://analytics.test/sso/analytics/start?next=%2Fwebsites%2Fw1"]);
    // The start step sets the role again before anything reaches Umami, and the old token dies with the old password.
    const t2 = handed(await get(START, cookie)).token;
    expect(umami.rights(t1)).toBeNull();
    expect(umami.rights(t2)).toEqual({ role: "view-only", team: "team-view-only" });
    expect((await ask(cookie, "/api/websites/w1", "POST")).status).toBe(200);
  });

  it("the role is set again on every start, even after someone changed it inside Umami", async () => {
    const mkt = await person("duc-mkt", "MARKETING");
    const cookie = await gateCookie(mkt);
    const t1 = handed(await get(START, cookie)).token;
    const id = umami.accountOf(t1)!.id;
    umami.team.find((t) => t.userId === id)!.role = "team-owner";
    expect(umami.rights(handed(await get(START, cookie)).token)).toEqual({ role: "view-only", team: "team-view-only" });
  });

  it("the gate passes only the Umami token the start step made for this gate session", async () => {
    const a = await person("hien-mkt", "MARKETING");
    const b = await person("son-mkt", "MARKETING");
    const [aCookie, bCookie] = [await gateCookie(a), await gateCookie(b)];
    const ta = handed(await get(START, aCookie)).token;
    const tb = handed(await get(START, bCookie)).token;
    const withToken = (cookie: string, token: string) => Promise.resolve(app.request("/sso/analytics/gate", {
      headers: { cookie, authorization: `Bearer ${token}`, "x-forwarded-uri": "/api/websites/w1", "x-forwarded-method": "GET" },
    }));
    expect((await withToken(aCookie, ta)).status).toBe(200);
    expect((await withToken(aCookie, tb)).status).toBe(401);
    expect((await withToken(aCookie, "umami_0123456789abcdefghijklmnopqrstuv")).status).toBe(401);
    const ta2 = handed(await get(START, aCookie)).token;
    expect((await withToken(aCookie, ta)).status).toBe(401);
    expect((await withToken(aCookie, ta2)).status).toBe(200);
  });

  it("a gate session that has not been through the start step is sent there, never straight to Umami", async () => {
    const cookie = await gateCookie(await person("phuc-mkt", "MARKETING"), "/");
    expect((await ask(cookie, "/api/auth/verify", "POST")).status).toBe(401);
    const page = await ask(cookie, "/teams/team-shop/websites");
    expect([page.status, page.headers.get("location")]).toEqual([302, "https://analytics.test/sso/analytics/start?next=%2Fteams%2Fteam-shop%2Fwebsites"]);
  });
});

describe("where the person lands, and in which language", () => {
  it("lands on the shop team's sites list, not Umami's empty personal page", async () => {
    const cookie = await gateCookie(await person("vu-mkt", "MARKETING"));
    expect(handed(await get(START, cookie)).url).toBe("/teams/team-shop/websites");
    expect(handed(await get(`${START}?next=%2F`, cookie)).url).toBe("/teams/team-shop/websites");
  });

  it("opens Umami in Vietnamese, or in English when the person's OS page is English, and remembers it", async () => {
    const p = await person("linh-mkt", "MARKETING");
    const en = (await (await app.request("/api/b/sso/apps", { headers: { cookie: p.cookie, "accept-language": "en" } })).json()) as { apps: { url: string }[] };
    expect(en.apps[0]!.url).toBe("https://analytics.test/sso/analytics/start?lang=en");
    const vi = (await (await app.request("/api/b/sso/apps", { headers: { cookie: p.cookie, "accept-language": "vi" } })).json()) as { apps: { url: string }[] };
    expect(vi.apps[0]!.url).toBe("https://analytics.test/sso/analytics/start?lang=vi");
    const cookie = await gateCookie(p);
    const locale = (res: Response) => new URL(res.headers.get("location")!, "https://analytics.test").searchParams.get("locale");
    expect(locale(await get(`${START}?lang=en`, cookie))).toBe("en-US");
    expect(locale(await get(START, cookie))).toBe("en-US");
    expect(locale(await get(`${START}?lang=vi`, cookie))).toBe("vi-VN");
    const other = await gateCookie(await person("quan-mkt", "MARKETING"));
    expect(locale(await get(START, other))).toBe("vi-VN");
  });
});
