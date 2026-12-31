// sso on a host that loads base's role map (host.access): the tools take their roles from the map (sso.<app>),
// and the server-drawn /b/sso/vao lets a signed-in person through a gate with no click and no script.
import { Hono } from "hono";
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { migrateBlock } from "@siso-blocks/host";
import { blockHost, freshDatabase, onError, person, requireSession, SESSION_COOKIE, type TestDb } from "@siso-blocks/host/testkit";
import { configFromEnv, createSsoBlock, rolesFromMap } from "../src/server.ts";

let db: TestDb;
let pool: pg.Pool;
let app: Hono;

const CFG = configFromEnv({
  SSO_ID_PREFIX: "demo", // the wire names these suites were written with (the default is neutral: "blocks")
  SSO_EMAIL_DOMAIN: "demo.local",
  SSO_HOST_URL: "https://os.test",
  SSO_WATCH_PUBLIC_URL: "https://watch.test",
  SSO_PAPERCLIP_PUBLIC_URL: "https://agents.test",
  SSO_MAILBOX_PUBLIC_URL: "https://mailbox.test",
  SSO_MAILBOX_ROLES: "SUPPORT",
});

/** The host's soft session on /b/* (as the blocks box gives it): the person when signed in, else nobody. */
function softSession(p: pg.Pool) {
  const guard = requireSession(p);
  return async (c: any, next: () => Promise<void>) => {
    // The guard's own lookup, with its refusal dropped: a page decides itself what nobody gets.
    await guard({ req: c.req, set: (k: string, v: unknown) => c.set(k, v), get: (k: string) => c.get(k), json: () => new Response(null) } as never, async () => {});
    return next();
  };
}

beforeAll(async () => {
  db = await freshDatabase("blocks_sso_spine");
  pool = db.pool;
  const block = createSsoBlock({ config: CFG, peopleCacheMs: 0, vaoPage: true, signInPath: "/sign-in" });
  await migrateBlock(pool, block);
  app = new Hono();
  app.use("/api/*", requireSession(pool) as never);
  app.use("/b/*", softSession(pool) as never);
  block.mount(app, blockHost(pool)); // no roles: base's map, offered as host.access
  app.onError((e, c) => onError(e, c as never));
});
afterAll(async () => {
  await db?.drop();
});

describe("the tools' roles come from the host's role map", () => {
  it("with the map: who holds sso.<app>; an app's SSO_<APP>_ROLES still wins; without a map: the block's defaults", () => {
    const host = blockHost({} as never);
    const mapped = rolesFromMap(CFG, host.access);
    expect(mapped.apps.find((a) => a.id === "paperclip")!.roles).toEqual(host.access!.rolesHolding("sso.paperclip"));
    expect(mapped.apps.find((a) => a.id === "paperclip")!.roles).toContain("AGENT");
    expect(mapped.apps.find((a) => a.id === "watch")!.roles).toEqual(["CEO", "MARKETING"]);
    expect(mapped.apps.find((a) => a.id === "mailbox")!.roles).toEqual(["SUPPORT"]);
    expect(rolesFromMap(CFG, undefined)).toBe(CFG);
    expect(CFG.apps.find((a) => a.id === "paperclip")!.roles).not.toContain("AGENT");
  });
});

describe("/b/sso/vao drawn on the server", () => {
  it("no session: to the host's sign-in, coming back to the same step", async () => {
    const r = await app.request("/b/sso/vao?app=paperclip&next=%2Fpaperclip%2Fenter");
    expect(r.status).toBe(302);
    const to = new URL(r.headers.get("location")!, "https://os.test");
    expect(to.pathname).toBe("/sign-in");
    expect(to.searchParams.get("next")).toBe("/b/sso/vao?app=paperclip&next=%2Fpaperclip%2Fenter");
  });

  it("an agent signed in: straight to Paperclip's callback with a ticket, then through the gate as themselves", async () => {
    const agent = await person(pool, "agent-one", "AGENT");
    const r = await app.request("/b/sso/vao?app=paperclip&next=%2Fpaperclip%2Fenter", { headers: { cookie: agent.cookie } });
    expect(r.status).toBe(302);
    const cb = new URL(r.headers.get("location")!);
    expect(`${cb.origin}${cb.pathname}`).toBe("https://agents.test/sso/paperclip/callback");
    const back = await app.request(`${cb.pathname}${cb.search}`);
    expect(back.status).toBe(302);
    expect(back.headers.get("location")).toBe("/paperclip/enter");
    const gate = await app.request("/sso/paperclip/gate", { headers: { cookie: back.headers.get("set-cookie")!.split(";")[0]!, "x-forwarded-method": "GET", "x-forwarded-uri": "/" } });
    expect(gate.status).toBe(200);
    expect(gate.headers.get("x-demo-user")).toBe("agent-one");
  });

  it("a role the map gives no sso.<app>: a plain 403 page, no ticket", async () => {
    const bot = await person(pool, "bot-one", "BOT");
    const r = await app.request("/b/sso/vao?app=paperclip", { headers: { cookie: bot.cookie } });
    expect(r.status).toBe(403);
    expect(await r.text()).toContain("Paperclip: only CEO");
    expect((await pool.query("SELECT count(*)::int AS n FROM sso.gate_tickets WHERE user_id=$1", [bot.id])).rows[0].n).toBe(0);
  });

  it("an unknown tool is a 404; a locked person is no session at all", async () => {
    const p = await person(pool, "agent-two", "AGENT");
    expect((await app.request("/b/sso/vao?app=nope", { headers: { cookie: p.cookie } })).status).toBe(404);
    await pool.query("UPDATE users SET active=false WHERE id=$1", [p.id]);
    const r = await app.request("/b/sso/vao?app=paperclip", { headers: { cookie: p.cookie } });
    expect(r.status).toBe(302);
    expect(r.headers.get("location")).toMatch(/^\/sign-in\?next=/);
  });

  it("off unless asked for: a host that draws the bridge itself keeps its page", async () => {
    const other = new Hono();
    const block = createSsoBlock({ config: CFG, peopleCacheMs: 0 });
    block.mount(other, blockHost(pool));
    expect((await other.request("/b/sso/vao?app=paperclip", { headers: { cookie: `${SESSION_COOKIE}=x` } })).status).toBe(404);
  });
});
