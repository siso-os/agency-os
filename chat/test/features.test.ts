// Chat features, on the real relay: @mentions (p tags, only people who may read the room, the mentions list and the
// per-room mention count), threads (reply_count on the page, GET .../thread), search (diacritics folded, only rooms
// you are in), bot notices (quiet, never unread, people cannot sign one) and GET /bots.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { foldText } from "../src/service.ts";
import { json, makeHost, relay, sleep, type Host } from "./helpers.ts";

it("search folding: diacritics, đ and case", () => {
  expect(foldText("Đường Lê Lợi, HÀ NỘI")).toBe("duong le loi, ha noi");
});

describe.skipIf(!relay)("mentions, threads, search, notices, bots (on the relay)", () => {
  let h: Host;
  beforeAll(async () => {
    h = await makeHost();
    // Everyone opens chat once, so their usernames resolve as mentions.
    for (const c of Object.values(h.as)) await c.get("/api/b/chat/rooms");
  });
  afterAll(async () => { await h?.close(); });
  const svc = () => h.block.service()!;
  const pubkey = (r: keyof Host["users"]) => svc().keysFor({ id: h.users[r].id }).publicKey;

  it("@username tags the person (p tag) when they may read the room; never someone the room is closed to", async () => {
    // #stock: PRODUCT is in, MARKETING is not.
    const m = await json(await h.as.CEO.post("/api/b/chat/rooms/stock/messages", { text: "@product kiểm lại SKU A123, cc @mkt @nobody" }));
    expect(m.status).toBe(201);
    expect(m.body.mentions).toEqual([pubkey("PRODUCT")]);
    const page = await json(await h.as.PRODUCT.get("/api/b/chat/rooms/stock/messages"));
    expect(page.body.messages.find((x: any) => x.id === m.body.id).mentions).toEqual([pubkey("PRODUCT")]);
    // an e-mail address is not a mention
    expect((await json(await h.as.CEO.post("/api/b/chat/rooms/stock/messages", { text: "gửi về stock@example.test" }))).body.mentions).toEqual([]);
  });

  it("GET /mentions lists messages naming me across my rooms; the room list counts unread mentions", async () => {
    await h.as.PRODUCT.post("/api/b/chat/rooms/team-product/read");
    await sleep(1100); // read marks are whole seconds
    await h.as.CEO.post("/api/b/chat/rooms/team-product/messages", { text: "@product nhà cung cấp mới gửi báo giá" });
    await h.as.CEO.post("/api/b/chat/rooms/team-product/messages", { text: "tin không nhắc ai" });
    const list = await json(await h.as.PRODUCT.get("/api/b/chat/mentions"));
    expect(list.status).toBe(200);
    const texts = list.body.messages.map((x: any) => x.text);
    expect(texts).toEqual(expect.arrayContaining(["@product nhà cung cấp mới gửi báo giá", "@product kiểm lại SKU A123, cc @mkt @nobody"]));
    expect(texts).not.toContain("tin không nhắc ai");
    expect(list.body.messages[0].room).toBe("team-product"); // newest first
    const room = (await json(await h.as.PRODUCT.get("/api/b/chat/rooms"))).body.rooms.find((r: any) => r.slug === "team-product");
    expect(room).toMatchObject({ unread: 2, mentions: 1 });
    // MARKETING was named in #stock but is not in it: nothing.
    expect((await json(await h.as.MARKETING.get("/api/b/chat/mentions"))).body.messages).toEqual([]);
  });

  it("threads: the page counts replies; GET thread gives the root and its replies oldest first; outsiders 404", async () => {
    const P = "/api/b/chat/rooms/sales/messages";
    const root = (await json(await h.as.SALES.post(P, { text: "Khách hỏi giao Đà Nẵng mấy ngày?" }))).body;
    const r1 = (await json(await h.as.SUPPORT.post(P, { text: "3-4 ngày", reply_to: root.id }))).body;
    const r2 = (await json(await h.as.CEO.post(P, { text: "Đơn trên 5 triệu thì miễn phí", reply_to: root.id }))).body;
    const page = await json(await h.as.SALES.get(P));
    expect(page.body.messages.find((x: any) => x.id === root.id).reply_count).toBe(2);
    const t = await json(await h.as.MARKETING.get(`${P}/${root.id}/thread`));
    expect(t.status).toBe(200);
    expect(t.body.root).toMatchObject({ id: root.id, reply_count: 2 });
    expect(t.body.replies.map((x: any) => x.id)).toEqual([r1.id, r2.id]);
    expect((await h.as.PRODUCT.get(`${P}/${root.id}/thread`)).status).toBe(404); // PRODUCT has no #sales
    expect((await h.as.SALES.get(`${P}/${"0".repeat(64)}/thread`)).status).toBe(404);
  });

  it("search folds diacritics and case, needs every word, and only reads rooms I am in", async () => {
    await h.as.CEO.post("/api/b/chat/rooms/team-trade/messages", { text: "Đại lý Hải Phòng chốt ĐƠN HÀNG 120 bộ" });
    await h.as.CEO.post("/api/b/chat/rooms/general/messages", { text: "Họp đơn hàng tuần sau" });
    const s = await json(await h.as.SUPPORT.get(`/api/b/chat/search?q=${encodeURIComponent("don hang hai phong")}`));
    expect(s.status).toBe(200);
    expect(s.body.messages.map((x: any) => [x.room, x.text])).toEqual([["team-trade", "Đại lý Hải Phòng chốt ĐƠN HÀNG 120 bộ"]]);
    expect(s.body.window).toBe(1000);
    const both = await json(await h.as.CEO.get(`/api/b/chat/search?q=${encodeURIComponent("đơn hàng")}`));
    expect(both.body.messages.map((x: any) => x.room)).toEqual(expect.arrayContaining(["team-trade", "general"]));
    // SALES is not in #team-trade
    expect((await json(await h.as.SALES.get(`/api/b/chat/search?q=${encodeURIComponent("hai phong")}`))).body.messages).toEqual([]);
    // one room only
    expect((await json(await h.as.CEO.get(`/api/b/chat/search?q=${encodeURIComponent("đơn hàng")}&room=general`))).body.messages.map((x: any) => x.room)).toEqual(["general"]);
    expect((await h.as.CEO.get("/api/b/chat/search?q=a")).status).toBe(422);
  });

  it("a bot notice is one quiet line: flagged, never unread; a person cannot sign one; notice must be boolean", async () => {
    const room = "store-market-a";
    await h.as.SALES.post(`/api/b/chat/rooms/${room}/read`);
    await sleep(1100);
    const n = await svc().postAsBot({ room, bot: "orders-bot", text: "Đơn mới   SP-1001\n 2 sản phẩm", notice: true, idempotency_key: `notice:${Date.now()}` }, "test");
    await svc().postAsBot({ room, bot: "orders-bot", text: "Khách khiếu nại đơn SP-0999" }, "test");
    const page = await json(await h.as.SALES.get(`/api/b/chat/rooms/${room}/messages`));
    const notice = page.body.messages.find((x: any) => x.id === n.id);
    expect(notice).toMatchObject({ notice: true, text: "Đơn mới SP-1001 2 sản phẩm", author: { name: "Orders bot", kind: "bot" } });
    expect(page.body.messages.find((x: any) => x.text === "Khách khiếu nại đơn SP-0999").notice).toBe(false);
    const row = (await json(await h.as.SALES.get("/api/b/chat/rooms"))).body.rooms.find((r: any) => r.slug === room);
    expect(row.unread).toBe(1); // the complaint, not the notice
    const relayId = (await h.db.pool.query("SELECT relay_id::text AS id FROM chat.rooms WHERE slug=$1", [room])).rows[0].id;
    expect((await h.as.SALES.post("/api/b/chat/bridge/sign", { kind: 9, tags: [["h", relayId], ["notice", "1"]], content: "fake bot" })).status).toBe(403);
    expect((await h.as.CEO.post("/api/b/chat/post", { room, bot: "orders-bot", text: "x", notice: "yes" })).status).toBe(422);
  });

  it("GET /bots: the pack's bots with the rooms (of mine) each posts into", async () => {
    const ceo = (await json(await h.as.CEO.get("/api/b/chat/bots"))).body.bots;
    expect(ceo.map((b: any) => b.name)).toEqual(["orders-bot", "stock-bot", "approvals-bot", "job-runner"]);
    expect(ceo.find((b: any) => b.name === "orders-bot")).toMatchObject({ display_name: "Orders bot", active: true });
    expect(ceo.find((b: any) => b.name === "orders-bot").rooms).toContain("store-market-b");
    const product = (await json(await h.as.PRODUCT.get("/api/b/chat/bots"))).body.bots;
    expect(product.find((b: any) => b.name === "orders-bot").rooms).toEqual([]); // PRODUCT sees no store room
    expect(product.find((b: any) => b.name === "stock-bot").rooms).toEqual(["stock", "alerts", "team-product"]);
  });
});
