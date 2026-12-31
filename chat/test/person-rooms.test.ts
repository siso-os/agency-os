// On the real relay: a room for one person and one bot (postToPerson). The
// person reads the bot's line; nobody else does, through the bridge (404, no row in the room list) or straight on the
// relay with their own key (the relay's roster is the person and the bot: it gives them nothing and refuses their post);
// the same key posts once. Without a relay this file skips; person-rooms-check.test.ts proves the bridge's side then.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Relay } from "../src/relay.ts";
import { json, makeHost, relay, type Host } from "./helpers.ts";

describe.skipIf(!relay)("a personal room (on the relay)", () => {
  let h: Host;
  beforeAll(async () => { h = await makeHost(); });
  afterAll(async () => { await h?.close(); });
  const svc = () => h.block.service()!;
  const relayClient = () => new Relay(process.env.CHAT_RELAY_URL!);
  const BOT = "nhac-bao-cao", KEY = `crm:bao_cao:nhac:2026-12-01:sales:${Date.now()}`;
  const TEXT = "Your report for 2026-12-01 is not sent yet. Due 09:00. /reports/day?on=2026-12-01";
  const send = () => svc().postToPerson({ person: h.users.SALES.id, bot: BOT, display_name: "Report reminders", room_name: "Report reminders", text: TEXT, idempotency_key: KEY }, "outbox");
  const rid = async (slug: string) => (await h.db.pool.query("SELECT relay_id::text AS id FROM chat.rooms WHERE slug=$1", [slug])).rows[0].id as string;

  it("the person reads the bot's line in their own room", async () => {
    await h.as.SALES.get("/api/b/chat/rooms"); // the seller has opened chat (admitted to the relay)
    const out = await send();
    expect(out.duplicate).toBe(false);
    const page = await json(await h.as.SALES.get(`/api/b/chat/rooms/${out.room}/messages`));
    expect(page.status).toBe(200);
    expect(page.body.messages.map((m: any) => [m.text, m.author.kind])).toEqual([[TEXT, "bot"]]);
    const k = svc().keysFor({ id: h.users.SALES.id });
    expect((await relayClient().query(k, [{ kinds: [9], "#h": [await rid(out.room)], limit: 5 }])).map((e) => e.content)).toEqual([TEXT]);
  });

  it("nobody else reads it, through the bridge or on the relay with their own key, the CEO included; nor can they post there", async () => {
    const slug = svc().personalSlug(h.users.SALES.id, BOT), id = await rid(slug);
    for (const r of ["CEO", "SUPPORT", "PRODUCT", "MARKETING"] as const) {
      const list = await json(await h.as[r].get("/api/b/chat/rooms")); // admitted to the relay, rosters synced
      expect(list.body.rooms.map((x: any) => x.slug), r).not.toContain(slug);
      expect((await h.as[r].get(`/api/b/chat/rooms/${slug}/messages`)).status, r).toBe(404);
      const k = svc().keysFor({ id: h.users[r].id });
      expect(await relayClient().query(k, [{ kinds: [9], "#h": [id], limit: 5 }]), r).toEqual([]);
      await expect(relayClient().publish(k, { kind: 9, tags: [["h", id]], content: "x" }), r).rejects.toMatchObject({ reason: expect.stringMatching(/not a channel member/) });
    }
    // a team room the seller and others share never carries it
    const sales = await json(await h.as.SUPPORT.get("/api/b/chat/rooms/sales/messages"));
    expect(sales.body.messages.some((m: any) => m.text === TEXT)).toBe(false);
  });

  it("the same key posts once (an outbox retry)", async () => {
    expect((await send()).duplicate).toBe(true);
    const page = await json(await h.as.SALES.get(`/api/b/chat/rooms/${svc().personalSlug(h.users.SALES.id, BOT)}/messages`));
    expect(page.body.messages.filter((m: any) => m.text === TEXT)).toHaveLength(1);
  });
});
