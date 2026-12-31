// Metabase ("Số liệu") and Gatus ("Trạng thái"): the CEO's tools, each behind the gate on its own door. The gate's answer
// names the person (X-<Prefix>-User, -Email, -Name, -Roles): Metabase's door passes that on with its secret, and a
// Metabase that reads it signs that same person in. Real Postgres behind the test host.
import { Hono } from "hono";
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { migrateBlock } from "@siso-blocks/host";
import { blockHost, freshDatabase, person as hostPerson, requireSession, type Person, type TestDb } from "@siso-blocks/host/testkit";
import { configFromEnv, createSsoBlock, emailFor } from "../src/server.ts";

const ENV = {
  SSO_HOST_URL: "https://os.test",
  SSO_EMAIL_DOMAIN: "shop.test",
  SSO_REPORTS_PUBLIC_URL: "https://reports.test",
  SSO_STATUS_PUBLIC_URL: "https://status.test",
};

let db: TestDb;
let pool: pg.Pool;
let app: Hono;

const person = (username: string, role: string, name?: string): Promise<Person> => hostPerson(pool, username, role, name ? { name } : {});
const get = (path: string, cookie?: string, headers: Record<string, string> = {}) =>
  Promise.resolve(app.request(path, { headers: { ...(cookie ? { cookie } : {}), ...headers } }));
const post = (path: string, as: Person, body: unknown) =>
  Promise.resolve(app.request(path, { method: "POST", headers: { cookie: as.cookie, "content-type": "application/json" }, body: JSON.stringify(body) }));
/** The identity headers in a gate answer (x-blocks-*: this suite's install prefix). */
const identity = (res: Response) =>
  Object.fromEntries([...res.headers].filter(([k]) => /^x-blocks-/.test(k)));

/** A walk through the gate for `appId`: ticket from the OS, callback on the tool's origin. The gate cookie. */
async function gateCookie(appId: "reports" | "status", who: Person): Promise<string> {
  const ve = await post("/api/b/sso/ve", who, { app: appId, next: "/" });
  expect(ve.status).toBe(200);
  const cb = new URL(((await ve.json()) as { redirect: string }).redirect);
  expect(`${cb.origin}${cb.pathname}`).toBe(`https://${appId}.test/sso/${appId}/callback`);
  const back = await get(`${cb.pathname}${cb.search}`);
  expect(back.status).toBe(302);
  return back.headers.get("set-cookie")!.split(";")[0]!;
}

function mount(env: Record<string, string>): Hono {
  const h = new Hono();
  h.use("/api/*", requireSession(pool) as never);
  createSsoBlock({ config: configFromEnv(env), peopleCacheMs: 0 }).mount(h, blockHost(pool, {}));
  return h;
}

beforeAll(async () => {
  db = await freshDatabase("blocks_sso_reports_test");
  pool = db.pool;
  const block = createSsoBlock({ config: configFromEnv(ENV), peopleCacheMs: 0 });
  await migrateBlock(pool, block);
  app = mount(ENV);
});
afterAll(async () => {
  await db?.drop();
});

describe("who sees Số liệu and Trạng thái (CEO only)", () => {
  it("config: both are gate apps for CEO, and the nav opens each on its own origin (no start step)", async () => {
    const c = configFromEnv(ENV);
    expect(c.apps.map((a) => [a.id, a.kind, a.roles.join(","), a.upstream])).toEqual([["reports", "gate", "CEO", ""], ["status", "gate", "CEO", ""]]);
    const ceo = await person("tuan-r", "CEO");
    const list = ((await (await get("/api/b/sso/apps", ceo.cookie)).json()) as { apps: { id: string; ten: string; tool: string; url: string }[] }).apps;
    expect(list).toEqual([
      { id: "reports", ten: "Số liệu (Metabase)", tool: "Metabase", url: "https://reports.test" },
      { id: "status", ten: "Trạng thái (Gatus)", tool: "Gatus", url: "https://status.test" },
    ]);
    for (const role of ["MARKETING", "SALES", "ACCOUNTANT"]) {
      const p = await person(`not-ceo-${role.toLowerCase()}`, role);
      expect(((await (await get("/api/b/sso/apps", p.cookie)).json()) as { apps: unknown[] }).apps).toEqual([]);
    }
  });

  it("the shared-admin start step is gone: /sso/reports/start is not a route, with or without a gate cookie", async () => {
    const ceo = await person("tuan-nostart", "CEO");
    const gate = await gateCookie("reports", ceo);
    for (const cookie of [undefined, gate]) {
      const res = await get("/sso/reports/start?next=%2F", cookie);
      expect(res.status).toBe(404);
      expect(res.headers.get("set-cookie")).toBeNull();
    }
  });

  it("the gate refuses anyone but a CEO: no ticket for MARKETING or SALES, and a CEO moved to SALES is out at the next request", async () => {
    for (const role of ["MARKETING", "SALES"]) {
      const p = await person(`gate-${role.toLowerCase()}`, role);
      for (const appId of ["reports", "status"]) {
        const ve = await post("/api/b/sso/ve", p, { app: appId, next: "/" });
        expect(ve.status).toBe(403);
        expect(((await ve.json()) as { detail: string }).detail).toContain(appId === "reports" ? "Metabase" : "Gatus");
      }
    }
    const ceo = await person("tuan-moved", "CEO");
    const cookie = await gateCookie("status", ceo);
    const fwd = { "x-forwarded-method": "GET", "x-forwarded-uri": "/endpoints/core_os" };
    const ok = await get("/sso/status/gate", cookie, fwd);
    expect(ok.status).toBe(200);
    expect(ok.headers.get("x-blocks-user")).toBe("tuan-moved");
    await pool.query("UPDATE users SET role='SALES' WHERE id=$1", [ceo.id]);
    const out = await get("/sso/status/gate", cookie, fwd);
    expect(out.status).toBe(302);
    expect(identity(out)).toEqual({});
    const loc = new URL(out.headers.get("location")!);
    expect(`${loc.origin}${loc.pathname}`).toBe("https://os.test/b/sso/vao");
    expect(loc.searchParams.get("app")).toBe("status");
    expect(loc.searchParams.get("next")).toBe("/endpoints/core_os");
  });

  it("each tool's gate cookie opens that tool only", async () => {
    const ceo = await person("tuan-two", "CEO");
    const statusCookie = await gateCookie("status", ceo);
    const asReports = statusCookie.replace("blocks_sso_status=", "blocks_sso_reports=");
    expect((await get("/sso/reports/gate", asReports)).status).toBe(302);
    expect((await get("/sso/reports/gate", statusCookie)).status).toBe(302);
  });
});

describe("the gate's answer names the person, for Metabase's door to pass on", () => {
  it("login, email, name and roles, each encoded as encodeURIComponent writes it (a Vietnamese name survives)", async () => {
    const ceo = await person("Tuấn.Nguyễn", "CEO", "Nguyễn Văn Tuấn");
    const gate = await gateCookie("reports", ceo);
    const res = await get("/sso/reports/gate", gate, { "x-forwarded-method": "GET", "x-forwarded-uri": "/question/7" });
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const email = emailFor({ id: ceo.id, username: "Tuấn.Nguyễn" }, "shop.test");
    expect(email).toMatch(/^tuan\.nguyen\.\d+@shop\.test$/);
    expect(identity(res)).toEqual({
      "x-blocks-user": "Tu%E1%BA%A5n.Nguy%E1%BB%85n",
      "x-blocks-email": encodeURIComponent(email),
      "x-blocks-name": "Nguy%E1%BB%85n%20V%C4%83n%20Tu%E1%BA%A5n",
      "x-blocks-roles": "CEO",
    });
    // Every value is plain ASCII on the wire, and decodes back to what the OS holds.
    for (const v of Object.values(identity(res))) expect(v).toMatch(/^[\x21-\x7e]*$/);
    expect(decodeURIComponent(res.headers.get("x-blocks-name")!)).toBe("Nguyễn Văn Tuấn");
    expect(decodeURIComponent(res.headers.get("x-blocks-email")!)).toBe(email);
  });

  it("roles are current: with Metabase open to CEO and SALES, a CEO moved to SALES is SALES at the next request", async () => {
    app = mount({ ...ENV, SSO_REPORTS_ROLES: "CEO,SALES" });
    try {
      const ceo = await person("lan-roles", "CEO", "Trần Thị Lan");
      const gate = await gateCookie("reports", ceo);
      const first = await get("/sso/reports/gate", gate);
      expect(first.status).toBe(200);
      expect(first.headers.get("x-blocks-roles")).toBe("CEO");
      await pool.query("UPDATE users SET role='SALES' WHERE id=$1", [ceo.id]);
      const next = await get("/sso/reports/gate", gate);
      expect(next.status).toBe(200);
      expect(next.headers.get("x-blocks-roles")).toBe("SALES");
      expect(next.headers.get("x-blocks-user")).toBe("lan-roles");
      // Moved out of every role Metabase is for: no answer at all.
      await pool.query("UPDATE users SET role='MARKETING' WHERE id=$1", [ceo.id]);
      const out = await get("/sso/reports/gate", gate);
      expect(out.status).toBe(302);
      expect(identity(out)).toEqual({});
    } finally {
      app = mount(ENV);
    }
  });

  it("nothing for a visitor the OS has not signed in: no cookie, the OS's own session, a forged or locked one", async () => {
    const ceo = await person("tuan-unsigned", "CEO");
    const locked = await person("tuan-locked", "CEO");
    const lockedGate = await gateCookie("reports", locked);
    await pool.query("UPDATE users SET active=false WHERE id=$1", [locked.id]);
    for (const cookie of [undefined, ceo.cookie, "blocks_sso_reports=forged", lockedGate]) {
      // A visitor's own identity headers are not echoed back either.
      const res = await get("/sso/reports/gate", cookie, { "x-blocks-user": "boss", "x-blocks-roles": "CEO", "x-forwarded-method": "GET", "x-forwarded-uri": "/" });
      expect(res.status).toBe(302);
      expect(identity(res)).toEqual({});
      expect(new URL(res.headers.get("location")!).pathname).toBe("/b/sso/vao");
    }
  });
});
