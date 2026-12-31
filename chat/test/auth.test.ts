// Auth cases: no session, expired, deactivated, a bot account, sign-out during a live stream; every chat route is
// behind the host's session guard (walked from the app's own route list, so a new route cannot skip it).
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Hono } from "hono";
import { person } from "@siso-blocks/host/testkit";
import { chatBlock } from "../src/server.ts";
import { client, fill, forbiddenKeys, json, makeHost, readSse, relay, routes, signIn, signOut, type Host } from "./helpers.ts";

process.env.CHAT_STREAM_SECONDS = "3";
// A local file store (never contacted: GET signs locally), so GET /attachments/:id answers for real.
const MINIO = "http://minio.chat.test:9000";
const FILES = { MINIO_ENDPOINT: MINIO, MINIO_ACCESS_KEY_ID: "chat-test", MINIO_SECRET_ACCESS_KEY: "chat-test-not-a-secret" };
let h: Host;
beforeAll(async () => { h = await makeHost({ env: FILES }); });
afterAll(async () => { await h?.close(); });

const PARAMS = { slug: "general", id: "a".repeat(64), emoji: "👍" };

describe("every chat route needs a host session", () => {
  it("lists the routes it walks (a new route is covered without editing this test)", () => {
    expect(routes(h.app).length).toBeGreaterThanOrEqual(14);
  });
  it("no session: 401 everywhere", async () => {
    for (const [m, p] of routes(h.app)) {
      const r = await h.anon.request(m, fill(p, PARAMS), m === "GET" || m === "DELETE" ? undefined : {});
      expect(r.status, `${m} ${p}`).toBe(401);
    }
  });
  it("a Bearer header is not a session", async () => {
    const token = decodeURIComponent(h.users.CEO.cookie.split("=")[1]!);
    expect((await client(h.app, { authorization: `Bearer ${token}` }).get("/api/b/chat/rooms")).status).toBe(401);
  });
  it("a forged cookie: 401", async () => {
    expect((await client(h.app, { cookie: "blocks_test_session=not-a-real-token" }).get("/api/b/chat/rooms")).status).toBe(401);
  });
  it("an expired session: 401", async () => {
    const old = await person(h.db.pool, "expired", "SALES", { expired: true });
    const c = client(h.app, { cookie: old.cookie });
    expect((await c.get("/api/b/chat/auth")).status).toBe(401);
    expect((await c.get("/api/b/chat/rooms")).status).toBe(401);
  });
});

it("a bot account with a live session is refused (403) on every chat route, before chat runs", async () => {
  // The health probe is the one route with no capability: it answers a status and nothing else, to anyone signed in.
  for (const [m, p] of routes(h.app).filter(([, p]) => p !== "/api/b/chat/health")) {
    const r = await h.as.BOT.request(m, fill(p, PARAMS), m === "GET" || m === "DELETE" ? undefined : {});
    expect(r.status, `${m} ${p}`).toBe(403);
  }
  expect(Object.keys((await json(await h.as.BOT.get("/api/b/chat/health"))).body)).toEqual(["status"]);
  expect((await h.as.BOT.post("/api/b/chat/post", { room: "general", bot: "x1", text: "hi" })).status).toBe(403);
});

it("staff without chat.manage cannot create rooms or post as a bot (403), before chat runs", async () => {
  expect((await h.as.SALES.post("/api/b/chat/rooms", { slug: "secret" })).status).toBe(403);
  expect((await h.as.SALES.post("/api/b/chat/post", { room: "general", bot: "fake-bot", text: "I am the CEO" })).status).toBe(403);
});

it("a host without chat configured mounts no chat route and still boots", async () => {
  const app = new Hono();
  chatBlock({ env: {} }).mount(app, { pool: h.db.pool, user: () => null, can: () => true });
  expect(app.routes.filter((r) => r.path.startsWith("/api/b/chat"))).toEqual([]);
  expect((await app.request("/api/b/chat/rooms")).status).toBe(404);
});

describe.skipIf(!relay)("on the relay", () => {
  it("expired session: 204 then 401 on chat and on the relay forward-auth", async () => {
    const c = await signIn(h.db.pool, h.users.SALES, h.app);
    expect((await c.get("/api/b/chat/auth")).status).toBe(204);
    await h.db.pool.query("UPDATE sessions SET expires = now() - interval '1 second' WHERE user_id=$1", [h.users.SALES.id]);
    expect((await c.get("/api/b/chat/auth")).status).toBe(401);
    expect((await c.get("/api/b/chat/rooms")).status).toBe(401);
    await h.db.pool.query("UPDATE sessions SET expires = now() + interval '1 hour' WHERE user_id=$1", [h.users.SALES.id]);
  });

  it("deactivated user: 401 at once, even with a live session", async () => {
    const u = await person(h.db.pool, "leaver", "SALES");
    const c = client(h.app, { cookie: u.cookie });
    expect((await c.get("/api/b/chat/rooms")).status).toBe(200);
    await h.db.pool.query("UPDATE users SET active=false WHERE id=$1", [u.id]);
    expect((await c.get("/api/b/chat/rooms")).status).toBe(401);
    expect((await c.post("/api/b/chat/rooms/general/messages", { text: "vẫn gửi được?" })).status).toBe(401);
    expect((await c.post("/api/b/chat/bridge/sign", { kind: 22242, tags: [], content: "" })).status).toBe(401);
  });

  it("forward-auth (block.caddy): 204 with the person's relay pubkey, never a secret", async () => {
    const r = await h.as.SUPPORT.get("/api/b/chat/auth");
    expect(r.status).toBe(204);
    expect(r.headers.get("x-chat-pubkey")).toMatch(/^[0-9a-f]{64}$/);
    const id = await json(await h.as.SUPPORT.get("/api/b/chat/bridge/identity"));
    expect(id.body.pubkey).toBe(r.headers.get("x-chat-pubkey"));
    expect(JSON.stringify(id.body)).not.toMatch(/secret|private|nsec/i);
    const sk = Buffer.from(h.block.service()!.keysFor({ id: h.users.SUPPORT.id }).secretKey).toString("hex");
    expect(sk).toMatch(/^[0-9a-f]{64}$/);
    for (const path of ["/api/b/chat/bridge/identity", "/api/b/chat/bridge/people", "/api/b/chat/rooms", "/api/b/chat/rooms/general/messages"]) {
      expect(await (await h.as.SUPPORT.get(path)).text(), path).not.toContain(sk);
    }
  });

  it("sign-out during a live stream: the stream ends within its window and cannot reconnect", async () => {
    const c = await signIn(h.db.pool, h.users.MARKETING, h.app);
    const res = await c.get("/api/b/chat/stream");
    expect(res.status).toBe(200);
    await signOut(h.db.pool, h.users.MARKETING);
    const t0 = Date.now();
    const { ended } = await readSse(res, () => false, 10_000);
    expect(ended).toBe(true);
    expect(Date.now() - t0).toBeLessThan(6_000);
    expect((await c.get("/api/b/chat/stream")).status).toBe(401);
    h.as.MARKETING = await signIn(h.db.pool, h.users.MARKETING, h.app);
  });

  it("the bridge signs only the person's own AUTH and room events in their rooms", async () => {
    const auth = await json(await h.as.MARKETING.post("/api/b/chat/bridge/sign", { kind: 22242, tags: [["relay", "ws://x"], ["challenge", "c1"]], content: "" }));
    expect(auth.status).toBe(200);
    const me = await json(await h.as.MARKETING.get("/api/b/chat/bridge/identity"));
    expect(auth.body.pubkey).toBe(me.body.pubkey);
    expect(auth.body.sig).toMatch(/^[0-9a-f]{128}$/);
    // relay membership edits, deletions of groups, profile spoofing: never signed for a person
    for (const kind of [9000, 9001, 9007, 9008, 9030, 0, 1059]) {
      expect((await h.as.MARKETING.post("/api/b/chat/bridge/sign", { kind, tags: [], content: "" })).status, `kind ${kind}`).toBe(403);
    }
    const ceo = await json(await h.as.CEO.get("/api/b/chat/bridge/identity"));
    const stockId = ceo.body.rooms.find((r: any) => r.slug === "stock").relay_id;
    expect((await h.as.MARKETING.post("/api/b/chat/bridge/sign", { kind: 9, tags: [["h", stockId]], content: "sneaking in" })).status).toBe(404);
    const generalId = me.body.rooms.find((r: any) => r.slug === "general").relay_id;
    expect((await h.as.MARKETING.post("/api/b/chat/bridge/sign", { kind: 9, tags: [["h", generalId]], content: "ok" })).status).toBe(200);
  });

  it("every chat GET route, every role: real handlers answer, no forbidden key", async () => {
    const gets = routes(h.app).filter(([m, p]) => m === "GET" && p !== "/api/b/chat/stream");
    expect(gets.length).toBeGreaterThanOrEqual(6);
    // thread and search need a real message and a query to answer 200, so their answers are scanned too.
    const real = await json(await h.as.CEO.post("/api/b/chat/rooms/general/messages", { text: "scan for keys @mkt" }));
    const params = { ...PARAMS, id: real.body.id };
    // GET /attachments/:id answers 200 only for a ready file in a room the person is in (#general: everyone).
    const fileId = crypto.randomUUID();
    await h.db.pool.query(
      `INSERT INTO chat.attachments (id, scope, file_name, content_type, byte_size, storage_key, storage_origin, storage_bucket, status, created_by, idempotency_key)
       VALUES ($1,'general','scan.pdf','application/pdf',10,$2,$3,'block-files','ready',$4,$5)`,
      [fileId, `files/chat/${fileId}`, MINIO, h.users.CEO.id, `chat-scan-${fileId}`],
    );
    const url = (p: string) => fill(p, p.includes("/attachments/") ? { ...params, id: fileId } : params) + (p.endsWith("/search") ? "?q=scan" : "");
    for (const role of ["CEO", "SUPPORT", "SALES", "PRODUCT", "MARKETING"] as const) {
      for (const [, p] of gets) {
        const r = await h.as[role].get(url(p));
        expect([200, 204], `${role} ${p}`).toContain(r.status);
        const text = await r.text();
        if (text) expect(forbiddenKeys(JSON.parse(text)), `${role} ${p}`).toEqual([]);
      }
    }
  });
});
