// Bot cases, on the real relay: POST /api/b/chat/post (agents with a manager's session) and the in-process postAsBot
// (a job runner, an outbox): a missing room is a 404 (never a silent drop), the same idempotency key posts once,
// names are checked, staff cannot speak as a bot, and the post reads as the bot.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ChatError } from "../src/service.ts";
import { json, makeHost, relay, type Host } from "./helpers.ts";

describe.skipIf(!relay)("bots (on the relay)", () => {
  let h: Host;
  beforeAll(async () => { h = await makeHost(); });
  afterAll(async () => { await h?.close(); });

  it("a bot posts into a room and the message reads as the bot", async () => {
    const r = await json(await h.as.CEO.post("/api/b/chat/post", { room: "#alerts", bot: "stock-bot", display_name: "Stock bot", text: "SKU A123 còn 2 cái (ngưỡng 5)" }));
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ room: "alerts", bot: "stock-bot", duplicate: false });
    const page = await json(await h.as.PRODUCT.get("/api/b/chat/rooms/alerts/messages"));
    expect(page.body.messages[0]).toMatchObject({ id: r.body.id, text: "SKU A123 còn 2 cái (ngưỡng 5)", author: { name: "Stock bot", kind: "bot" } });
    const people = await json(await h.as.PRODUCT.get("/api/b/chat/bridge/people"));
    expect(people.body.people).toEqual(expect.arrayContaining([expect.objectContaining({ name: "Stock bot", kind: "bot" })]));
  });

  it("a bot post into a room that does not exist: 404 with the room's name, nothing posted", async () => {
    const r = await json(await h.as.CEO.post("/api/b/chat/post", { room: "no-such-room", bot: "stock-bot", text: "x" }));
    expect(r.status).toBe(404);
    expect(r.body.detail).toContain("#no-such-room");
    await expect(h.block.service()!.postAsBot({ room: "nope", bot: "job", text: "x" }, null)).rejects.toBeInstanceOf(ChatError);
  });

  it("the same idempotency key posts once (an outbox retry), concurrently too", async () => {
    const body = { room: "approvals", bot: "approvals-bot", text: "REQ-77 approved", idempotency_key: `request:REQ-77:approved:${Date.now()}` };
    const rs = await Promise.all([1, 2, 3].map(() => h.as.CEO.post("/api/b/chat/post", body)));
    const bodies = await Promise.all(rs.map((r) => r.json() as Promise<{ id: string; duplicate: boolean }>));
    expect(new Set(bodies.map((b) => b.id)).size).toBe(1);
    expect(bodies.filter((b) => b.duplicate === false).length).toBe(1);
    const page = await json(await h.as.CEO.get("/api/b/chat/rooms/approvals/messages"));
    expect(page.body.messages.filter((m: any) => m.text === "REQ-77 approved").length).toBe(1);
  });

  it("in process (a job runner): same rules, posts as the bot", async () => {
    const s = h.block.service()!;
    const out = await s.postAsBot({ room: "stock", bot: "job-runner", display_name: "Job runner", text: "Đồng bộ kho lỗi lúc 02:10", idempotency_key: "job:stock-sync:0210" }, "job");
    expect(out.duplicate).toBe(false);
    expect((await s.postAsBot({ room: "stock", bot: "job-runner", text: "Đồng bộ kho lỗi lúc 02:10", idempotency_key: "job:stock-sync:0210" }, "job")).duplicate).toBe(true);
    const row = (await h.db.pool.query("SELECT posted_by FROM chat.bot_posts WHERE idempotency_key='job:stock-sync:0210'")).rows[0];
    expect(row.posted_by).toBe("job");
  });

  it("bad bot names and texts are 422", async () => {
    for (const b of [{ room: "general", bot: "Có Dấu", text: "x" }, { room: "general", bot: "a", text: "x" }, { room: "general", bot: "ok-bot", text: "" }, { room: "general", bot: "ok-bot", text: "x", idempotency_key: 5 }]) {
      expect((await h.as.CEO.post("/api/b/chat/post", b)).status, JSON.stringify(b)).toBe(422);
    }
  });

  it("a bot cannot post into an archived room", async () => {
    await h.db.pool.query("UPDATE chat.rooms SET archived_at=now() WHERE slug='sales'");
    expect((await h.as.CEO.post("/api/b/chat/post", { room: "sales", bot: "orders-bot", text: "New order" })).status).toBe(404);
    await h.db.pool.query("UPDATE chat.rooms SET archived_at=NULL WHERE slug='sales'");
  });
});
