// Data cases, on the real relay: Vietnamese diacritics and emoji, reactions, replies, delete (own / others' /
// manager), empty, huge paste, many people posting at once.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MAX_TEXT } from "../src/service.ts";
import { json, makeHost, relay, type Host } from "./helpers.ts";

const P = "/api/b/chat/rooms/general/messages";
describe.skipIf(!relay)("messages (on the relay)", () => {
  let h: Host;
  beforeAll(async () => { h = await makeHost(); });
  afterAll(async () => { await h?.close(); });

  it("Vietnamese with every tone mark and emoji round-trips exactly (NFC)", async () => {
    const text = "Đơn #DH-0042: khách ở Huế đặt 3 ấm trà gốm — giao thứ Bảy nhé! ạ ơi ữ ỹ ặ ẫ 🫖🚚✅ 👍🏽 👨‍👩‍👧";
    const decomposed = text.normalize("NFD");
    const s = await json(await h.as.SALES.post(P, { text: decomposed }));
    expect(s.status).toBe(201);
    expect(s.body.text).toBe(text);
    const page = await json(await h.as.SUPPORT.get(P));
    expect(page.body.messages[0].text).toBe(text);
    expect(page.body.messages[0].author).toMatchObject({ name: "Test sales", kind: "person" });
  });

  it("reactions: add, count across people, mine flag, withdraw", async () => {
    const m = (await json(await h.as.CEO.post(P, { text: "Duyệt giá mới cho SKU B7 chưa?" }))).body;
    const R = `${P}/${m.id}/reactions`;
    expect((await h.as.CEO.post(R, { emoji: "👍" })).status).toBe(201);
    expect((await h.as.SALES.post(R, { emoji: "👍" })).status).toBe(201);
    expect((await h.as.SALES.post(R, { emoji: "❤️" })).status).toBe(201);
    const read = async (c: Host["as"]["CEO"]) => (await json(await c.get(P))).body.messages.find((x: any) => x.id === m.id).reactions;
    expect(await read(h.as.CEO)).toEqual(expect.arrayContaining([{ emoji: "👍", count: 2, mine: true }, { emoji: "❤️", count: 1, mine: false }]));
    expect((await json(await h.as.SALES.request("DELETE", `${R}/${encodeURIComponent("👍")}`))).body).toEqual({ removed: 1 });
    expect(await read(h.as.SALES)).toEqual(expect.arrayContaining([{ emoji: "👍", count: 1, mine: false }, { emoji: "❤️", count: 1, mine: true }]));
    expect((await h.as.CEO.post(R, { emoji: "" })).status).toBe(422);
    expect((await h.as.CEO.post(R, { emoji: "x".repeat(20) })).status).toBe(422);
    expect((await h.as.CEO.post(`${P}/${"b".repeat(64)}/reactions`, { emoji: "👍" })).status).toBe(404);
  });

  it("reply points at its parent", async () => {
    const parent = (await json(await h.as.CEO.post(P, { text: "Ai trực kho chiều nay?" }))).body;
    const r = await json(await h.as.SUPPORT.post(P, { text: "Em ạ", reply_to: parent.id }));
    expect(r.status).toBe(201);
    expect(r.body.reply_to).toBe(parent.id);
    expect((await h.as.SUPPORT.post(P, { text: "x", reply_to: "nope" })).status).toBe(422);
  });

  it("delete: the author can, another person cannot (403), a manager can (moderation)", async () => {
    const mine = (await json(await h.as.MARKETING.post(P, { text: "gõ nhầm" }))).body;
    expect((await h.as.SALES.request("DELETE", `${P}/${mine.id}`)).status).toBe(403);
    expect((await h.as.MARKETING.request("DELETE", `${P}/${mine.id}`)).status).toBe(200);
    const other = (await json(await h.as.MARKETING.post(P, { text: "nội dung không phù hợp" }))).body;
    expect((await h.as.CEO.request("DELETE", `${P}/${other.id}`)).status).toBe(200);
    const ids = (await json(await h.as.CEO.get(P))).body.messages.map((x: any) => x.id);
    expect(ids).not.toContain(mine.id);
    expect(ids).not.toContain(other.id);
    expect((await h.as.CEO.request("DELETE", `${P}/${"c".repeat(64)}`)).status).toBe(404);
  });

  it("empty, whitespace, not-text and not-JSON: 422; a huge paste: 413; the largest allowed paste goes through", async () => {
    for (const b of [{ text: "" }, { text: "   \n\t " }, { text: 42 }, {}]) expect((await h.as.CEO.post(P, b)).status).toBe(422);
    expect((await h.as.CEO.request("POST", P, "{not json", { "content-type": "application/json" })).status).toBe(422);
    expect((await h.as.CEO.post(P, { text: "ữ".repeat(MAX_TEXT + 1) })).status).toBe(413);
    const big = "Bảng giá ".repeat(Math.floor(MAX_TEXT / 9)).trim();
    const ok = await json(await h.as.CEO.post(P, { text: big }));
    expect(ok.status).toBe(201);
    expect((await json(await h.as.CEO.get(P, { limit: 1 }))).body.messages[0].text).toBe(big);
    // the host's own 1 MB body limit still holds in front of the block
    expect((await h.as.CEO.post(P, { text: "x".repeat(1_100_000) })).status).toBe(413);
  });

  it("40 posts from 5 people at once: every one stored once, none lost", async () => {
    const roles = ["CEO", "SUPPORT", "SALES", "PRODUCT", "MARKETING"] as const;
    const tag = `dongthoi-${Date.now()}`;
    const rs = await Promise.all(Array.from({ length: 40 }, (_, i) => h.as[roles[i % 5]!].post(P, { text: `${tag} ${i}` })));
    expect(rs.map((r) => r.status)).toEqual(Array(40).fill(201));
    const got = (await json(await h.as.CEO.get(P, { limit: 200 }))).body.messages.filter((m: any) => m.text.startsWith(tag)).map((m: any) => m.text);
    expect(new Set(got).size).toBe(40);
  });

  it("empty room: an empty page, no cursor; a bad cursor is 422", async () => {
    const page = await json(await h.as.CEO.get("/api/b/chat/rooms/alerts/messages"));
    expect(page.body).toEqual({ messages: [], next: null });
    expect((await h.as.CEO.get("/api/b/chat/rooms/general/messages", { before: "abc" })).status).toBe(422);
  });

  it("unread: others' messages since I last read; my own never count", async () => {
    await h.as.SALES.post("/api/b/chat/rooms/approvals/read");
    const unread = async () => (await json(await h.as.SALES.get("/api/b/chat/rooms"))).body.rooms.find((r: any) => r.slug === "approvals").unread;
    expect(await unread()).toBe(0);
    await new Promise((r) => setTimeout(r, 1100));
    await h.as.CEO.post("/api/b/chat/rooms/approvals/messages", { text: "Đề xuất DX-12 chờ duyệt" });
    await h.as.SALES.post("/api/b/chat/rooms/approvals/messages", { text: "em xem" });
    expect(await unread()).toBe(1);
    await h.as.SALES.post("/api/b/chat/rooms/approvals/read");
    expect(await unread()).toBe(0);
  });

  it("ten posts in one burst read back in the order they were sent (a reply never above its parent)", async () => {
    const tag = `thutu-${Date.now()}`;
    for (let i = 0; i < 10; i++) expect((await h.as[i % 2 ? "SUPPORT" : "SALES"].post(P, { text: `${tag} ${i}` })).status).toBe(201);
    const got = (await json(await h.as.CEO.get(P, { limit: 200 }))).body.messages.filter((m: any) => m.text.startsWith(tag)).map((m: any) => Number(m.text.split(" ")[1]));
    expect(got).toEqual([9, 8, 7, 6, 5, 4, 3, 2, 1, 0]); // newest first
  });
});
