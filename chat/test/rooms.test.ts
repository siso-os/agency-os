// Access cases, on the real relay: a person cannot read or write a room they are not in (our check AND the relay's
// own), rosters follow host roles both ways, a new room, keys stable and per person, another tenant refused.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { person } from "@siso-blocks/host/testkit";
import { deriveKeys } from "../src/nostr.ts";
import { Relay } from "../src/relay.ts";
import { ChatService } from "../src/service.ts";
import { client, json, makeHost, relay, TEST_PACK, type Host } from "./helpers.ts";

// A local (never contacted) file store, so the attachment routes are on: GET signs locally, done on a ready file returns early.
const FILES = { MINIO_ENDPOINT: "http://minio.chat.test:9000", MINIO_ACCESS_KEY_ID: "chat-test", MINIO_SECRET_ACCESS_KEY: "chat-test-not-a-secret" };

describe.skipIf(!relay)("rooms follow host roles (on the relay)", () => {
  let h: Host;
  beforeAll(async () => { h = await makeHost({ env: FILES }); });
  afterAll(async () => { await h?.close(); });
  const svc = () => h.block.service()!;
  const relayClient = () => new Relay(process.env.CHAT_RELAY_URL!);
  const stockId = async () => (await h.db.pool.query("SELECT relay_id::text AS id FROM chat.rooms WHERE slug='stock'")).rows[0].id as string;
  const slugs = async (r: keyof Host["as"]) => (await json(await h.as[r].get("/api/b/chat/rooms"))).body.rooms.map((x: any) => x.slug);

  it("each role sees its rooms (MARKETING has no #stock, PRODUCT has no #sales), stores and teams by role", async () => {
    const stores = ["store-front", "store-market-a", "store-market-b", "store-market-c", "store-web"];
    expect(await slugs("CEO")).toEqual(["general", "sales", "stock", ...stores, "team-trade", "team-retail", "team-product", "team-marketing", "approvals", "alerts"]);
    expect(await slugs("MARKETING")).toEqual(["general", "sales", ...stores.slice(1), "team-marketing", "approvals", "alerts"]);
    expect(await slugs("PRODUCT")).toEqual(["general", "stock", "team-product", "approvals", "alerts"]);
    expect(await slugs("SUPPORT")).toEqual(["general", "sales", "stock", "store-front", "team-trade", "approvals", "alerts"]);
    expect(await slugs("SALES")).toEqual(["general", "sales", "stock", ...stores, "team-retail", "approvals", "alerts"]);
  });

  it("every room says its category; a new room defaults to general, a bad category is 422", async () => {
    const rooms = (await json(await h.as.CEO.get("/api/b/chat/rooms"))).body.rooms as Array<{ slug: string; category: string; mentions: number }>;
    const cat = Object.fromEntries(rooms.map((r) => [r.slug, r.category]));
    expect(cat).toMatchObject({ general: "general", stock: "general", "store-market-a": "store", "team-trade": "team", approvals: "automated", alerts: "automated" });
    expect(rooms.every((r) => r.mentions === 0)).toBe(true);
    expect((await h.as.CEO.post("/api/b/chat/rooms", { slug: "team-stock", category: "team", roles: ["CEO", "PRODUCT"] })).status).toBe(201);
    expect((await json(await h.as.PRODUCT.get("/api/b/chat/rooms"))).body.rooms.find((r: any) => r.slug === "team-stock")?.category).toBe("team");
    expect((await h.as.CEO.post("/api/b/chat/rooms", { slug: "plain-room" })).status).toBe(201);
    expect((await json(await h.as.SALES.get("/api/b/chat/rooms"))).body.rooms.find((r: any) => r.slug === "plain-room")?.category).toBe("general");
    expect((await h.as.CEO.post("/api/b/chat/rooms", { slug: "odd-room", category: "secret" })).status).toBe(422);
  });

  it("a room you are not in reads exactly like one that does not exist (404), for read, write, react and read-mark", async () => {
    await h.as.CEO.post("/api/b/chat/rooms/stock/messages", { text: "Tồn kho SKU A123: còn 2" });
    const stock = await json(await h.as.CEO.get("/api/b/chat/rooms/stock/messages"));
    const id = stock.body.messages[0].id;
    const m = h.as.MARKETING;
    const none = await json(await m.get("/api/b/chat/rooms/no-such-room/messages"));
    for (const r of [
      await m.get("/api/b/chat/rooms/stock/messages"),
      await m.post("/api/b/chat/rooms/stock/messages", { text: "let me in" }),
      await m.post(`/api/b/chat/rooms/stock/messages/${id}/reactions`, { emoji: "👍" }),
      await m.request("DELETE", `/api/b/chat/rooms/stock/messages/${id}`),
      await m.post("/api/b/chat/rooms/stock/read"),
    ]) {
      expect(r.status).toBe(404);
      expect(await r.json()).toEqual(none.body);
    }
  });

  it("a file in a room you are not in reads exactly like a file that does not exist (404), for get and done", async () => {
    // MARKETING uploaded it while in #stock (or lost #stock since): the row is theirs and ready, the room is not theirs.
    const id = crypto.randomUUID();
    await h.db.pool.query(
      `INSERT INTO chat.attachments (id, scope, file_name, content_type, byte_size, storage_key, storage_origin, storage_bucket, status, created_by, idempotency_key)
       VALUES ($1,'stock','stock-count.pdf','application/pdf',10,$2,$3,'block-files','ready',$4,$5)`,
      [id, `files/chat/${id}`, FILES.MINIO_ENDPOINT, h.users.MARKETING.id, `chat-file-${id}`],
    );
    expect((await h.as.CEO.get(`/api/b/chat/attachments/${id}`)).status).toBe(200); // someone in #stock reads it
    const m = h.as.MARKETING;
    const none = await json(await m.get(`/api/b/chat/attachments/${crypto.randomUUID()}`));
    expect(none).toEqual({ status: 404, body: { detail: "Không tìm thấy tệp", code: "NOT_FOUND" } });
    for (const r of [await m.get(`/api/b/chat/attachments/${id}`), await m.get(`/api/b/chat/attachments/${id}?mo=1`), await m.post(`/api/b/chat/attachments/${id}/done`)]) {
      expect(r.status).toBe(404);
      const body = await r.json();
      expect(body).toEqual(none.body);
      expect(JSON.stringify(body)).not.toContain("stock");
    }
  });

  it("the relay refuses on its own too: MARKETING's key reads nothing from #stock and cannot post there", async () => {
    await h.as.MARKETING.get("/api/b/chat/rooms"); // admitted to the relay
    const k = svc().keysFor({ id: h.users.MARKETING.id });
    expect(await relayClient().query(k, [{ kinds: [9], "#h": [await stockId()], limit: 5 }])).toEqual([]);
    await expect(relayClient().publish(k, { kind: 9, tags: [["h", await stockId()]], content: "x" })).rejects.toMatchObject({ reason: expect.stringMatching(/not a channel member/) });
  });

  it("role change: PRODUCT -> MARKETING loses #stock at once (our check) and on the relay; back again restores it", async () => {
    const u = await person(h.db.pool, "role-swap", "PRODUCT");
    const c = client(h.app, { cookie: u.cookie });
    expect((await c.get("/api/b/chat/rooms/stock/messages")).status).toBe(200);
    const k = svc().keysFor({ id: u.id });
    expect((await relayClient().query(k, [{ kinds: [9], "#h": [await stockId()], limit: 1 }])).length).toBe(1);
    await h.db.pool.query("UPDATE users SET role='MARKETING' WHERE id=$1", [u.id]);
    expect((await c.get("/api/b/chat/rooms/stock/messages")).status).toBe(404);
    expect((await json(await c.get("/api/b/chat/rooms"))).body.rooms.map((r: any) => r.slug)).not.toContain("stock");
    expect(await relayClient().query(k, [{ kinds: [9], "#h": [await stockId()], limit: 1 }])).toEqual([]);
    await h.db.pool.query("UPDATE users SET role='PRODUCT' WHERE id=$1", [u.id]);
    const back = await json(await c.get("/api/b/chat/rooms/stock/messages"));
    expect(back.status).toBe(200);
    expect(back.body.messages.length).toBeGreaterThan(0);
  });

  it("a manager creates a room for some roles; staff cannot create rooms", async () => {
    expect((await h.as.SALES.post("/api/b/chat/rooms", { slug: "secret" })).status).toBe(403);
    const r = await json(await h.as.CEO.post("/api/b/chat/rooms", { slug: "deliveries", about: "Couriers", roles: ["CEO", "SUPPORT"] }));
    expect(r.status).toBe(201);
    expect((await h.as.SUPPORT.post("/api/b/chat/rooms/deliveries/messages", { text: "Courier at 3pm" })).status).toBe(201);
    expect((await h.as.SALES.get("/api/b/chat/rooms/deliveries/messages")).status).toBe(404);
    expect((await h.as.CEO.post("/api/b/chat/rooms", { slug: "deliveries" })).status).toBe(409);
    expect((await h.as.CEO.post("/api/b/chat/rooms", { slug: "Có Dấu" })).status).toBe(422);
  });

  it("first open of the same person from many requests at once: one member row, no error", async () => {
    const u = await person(h.db.pool, "many-tabs", "SUPPORT");
    const c = client(h.app, { cookie: u.cookie });
    const rs = await Promise.all(Array.from({ length: 8 }, () => c.get("/api/b/chat/rooms")));
    expect(rs.map((r) => r.status)).toEqual(Array(8).fill(200));
    expect((await h.db.pool.query("SELECT count(*)::int AS n FROM chat.members WHERE user_id=$1", [u.id])).rows[0].n).toBe(1);
  });

  it("keys: stable across restarts (a new service instance), different per person, and never the service's", async () => {
    await h.as.SALES.get("/api/b/chat/rooms");
    const stored = (await h.db.pool.query("SELECT pubkey FROM chat.members WHERE user_id=$1", [h.users.SALES.id])).rows[0].pubkey;
    const restarted = new ChatService(h.db.pool, { ...svc().cfg });
    expect(restarted.keysFor({ id: h.users.SALES.id }).publicKey).toBe(stored);
    const all = (await h.db.pool.query("SELECT pubkey FROM chat.members")).rows.map((r) => r.pubkey);
    expect(new Set(all).size).toBe(all.length);
    expect(all).not.toContain(svc().service.publicKey);
  });

  it("another tenant on the same relay: its server is not the relay owner, so it cannot admit anyone or read rooms", async () => {
    const other = new ChatService(h.db.pool, { ...svc().cfg, tenant: "another-company", rooms: TEST_PACK.rooms });
    const stranger = { id: h.users.CEO.id, username: "stranger", name: "Stranger", roles: ["CEO"] };
    const k = other.keysFor(stranger);
    expect(k.publicKey).not.toBe(svc().keysFor(stranger).publicKey);
    expect(k.publicKey).toBe(deriveKeys(svc().cfg.secret, "another-company", `user:${stranger.id}`).publicKey);
    await expect(relayClient().publish(other.service, { kind: 9030, tags: [["p", k.publicKey], ["role", "member"]], content: "" })).rejects.toBeTruthy();
    await expect(relayClient().query(k, [{ kinds: [9], "#h": [await stockId()], limit: 1 }])).rejects.toMatchObject({ reason: expect.stringMatching(/relay.member/) });
  });
});
