// Live cases, on the real relay: the same person on two tabs, resume after a gap (Last-Event-ID), delete while open,
// a person never receives a room they are not in, and a relay restart keeps history and the stream comes back.
import { execFileSync } from "node:child_process";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { json, makeHost, readSse, relay, signIn, sleep, type Host } from "./helpers.ts";

process.env.CHAT_STREAM_SECONDS = "20";
const P = "/api/b/chat/rooms/general/messages";
const live = (evs: any[]) => evs.some((e) => e.event === "live");

describe.skipIf(!relay)("live stream (on the relay)", () => {
  let h: Host;
  beforeAll(async () => { h = await makeHost(); });
  afterAll(async () => { await h?.close(); });

  it("the same person on two tabs: both get the message, once each", async () => {
    const tab2 = await signIn(h.db.pool, h.users.SUPPORT, h.app);
    const [a, b] = await Promise.all([h.as.SUPPORT.get("/api/b/chat/stream"), tab2.get("/api/b/chat/stream")]);
    const text = `two tabs ${Date.now()}`;
    const got = (r: Response) => readSse(r, (evs) => evs.filter((e) => e.event === "message" && e.data.text === text).length > 0, 15_000);
    const pa = got(a), pb = got(b);
    await sleep(1500);
    expect((await h.as.CEO.post(P, { text })).status).toBe(201);
    const [ra, rb] = await Promise.all([pa, pb]);
    for (const r of [ra, rb]) {
      const msgs = r.evs.filter((e) => e.event === "message" && e.data.text === text);
      expect(msgs.length).toBe(1);
      expect(msgs[0]!.data.author.name).toBe("Test ceo");
      expect(msgs[0]!.id).toMatch(/^\d+$/);
    }
  });

  it("a stream never carries a room the person is not in", async () => {
    const s = await h.as.MARKETING.get("/api/b/chat/stream");
    const p = readSse(s, () => false, 5000);
    await sleep(1500);
    await h.as.CEO.post("/api/b/chat/rooms/stock/messages", { text: "stock secret" });
    await h.as.CEO.post(P, { text: "for everyone" });
    const { evs } = await p;
    const hello = evs.find((e) => e.event === "hello")!;
    expect(hello.data.rooms).not.toContain("stock");
    const texts = evs.filter((e) => e.event === "message").map((e) => e.data.text);
    expect(texts).toContain("for everyone");
    expect(texts).not.toContain("stock secret");
  });

  it("resume: messages posted while disconnected arrive on reconnect with Last-Event-ID", async () => {
    const first = await h.as.SALES.get("/api/b/chat/stream");
    const r1 = await readSse(first, live, 10_000);
    const since = String(Math.floor(Date.now() / 1000) - 1);
    expect(live(r1.evs)).toBe(true);
    const missed = `while offline ${Date.now()}`;
    await h.as.CEO.post(P, { text: missed });
    const again = await h.as.SALES.request("GET", "/api/b/chat/stream", undefined, { "last-event-id": since });
    const r2 = await readSse(again, (evs) => evs.some((e) => e.event === "message" && e.data.text === missed), 10_000);
    expect(r2.evs.some((e) => e.event === "message" && e.data.text === missed)).toBe(true);
  });

  it("delete while open: the other tab is told and the message is gone from history", async () => {
    const m = (await json(await h.as.PRODUCT.post(P, { text: "to be deleted" }))).body;
    const s = await h.as.CEO.get("/api/b/chat/stream");
    const p = readSse(s, (evs) => evs.some((e) => e.event === "deleted" && e.data.ids.includes(m.id)), 12_000);
    await sleep(1500);
    expect((await h.as.PRODUCT.request("DELETE", `${P}/${m.id}`)).status).toBe(200);
    const { evs } = await p;
    expect(evs.some((e) => e.event === "deleted" && e.data.ids.includes(m.id))).toBe(true);
    expect((await json(await h.as.CEO.get(P))).body.messages.map((x: any) => x.id)).not.toContain(m.id);
  });

  it.skipIf(!process.env.CHAT_TEST_RELAY_CONTAINER)("relay restart: open streams are told 'down' and end; history is kept; new streams and posts work again", async () => {
    // Only when global-setup started the relay: a relay named by CHAT_TEST_RELAY_URL is not ours to restart.
    const container = process.env.CHAT_TEST_RELAY_CONTAINER!;
    const before = `before restart ${Date.now()}`;
    await h.as.CEO.post(P, { text: before });
    const s = await h.as.SUPPORT.get("/api/b/chat/stream");
    const p = readSse(s, () => false, 60_000);
    await sleep(1000);
    execFileSync("docker", ["restart", "-t", "2", container]);
    const { evs, ended } = await p;
    expect(ended).toBe(true);
    expect(evs.some((e) => e.event === "relay" && e.data.state === "down")).toBe(true);
    for (let i = 0; i < 120 && (await h.as.CEO.get(P)).status !== 200; i++) await sleep(500);
    const hist = await json(await h.as.CEO.get(P, { limit: 200 }));
    expect(hist.status).toBe(200);
    expect(hist.body.messages.map((m: any) => m.text)).toContain(before);
    const after = `after restart ${Date.now()}`;
    const s2 = await h.as.SUPPORT.get("/api/b/chat/stream");
    const p2 = readSse(s2, (e) => e.some((x) => x.event === "message" && x.data.text === after), 15_000);
    await sleep(1500);
    expect((await h.as.CEO.post(P, { text: after })).status).toBe(201);
    expect((await p2).evs.some((x) => x.event === "message" && x.data.text === after)).toBe(true);
  });
});
