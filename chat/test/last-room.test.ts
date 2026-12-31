// The room chat opens on, on the real relay: #general first, then the last room that person read; never another
// person's room or one they may not read.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { json, makeHost, relay, type Host } from "./helpers.ts";

describe.skipIf(!relay)("last room (on the relay)", () => {
  let h: Host;
  beforeAll(async () => { h = await makeHost(); });
  afterAll(async () => { await h?.close(); });

  it("opens #general first, then the last room read by that person; does not reuse another person's or a forbidden room", async () => {
    const identity = async (role: "CEO" | "MARKETING") => (await json(await h.as[role].get("/api/b/chat/bridge/identity"))).body.last_room;
    expect(await identity("CEO")).toBe("general");
    await h.as.CEO.post("/api/b/chat/rooms/stock/read");
    expect(await identity("CEO")).toBe("stock");
    expect(await identity("MARKETING")).toBe("general");
    await h.db.pool.query("INSERT INTO chat.reads(user_id,room_slug,read_until) VALUES($1,'stock',now())", [h.users.MARKETING.id]);
    expect(await identity("MARKETING")).toBe("general");
  });
});
