// A room for one person and one bot, ChatService.postToPerson, checked with
// the relay faked at its HTTP edge (every event the service would send is recorded; a query answers from those), so
// it runs on any machine with the test Postgres, relay or not. Only that person reads it: the bridge's check lets
// nobody else in (another seller, the CEO, the chat manager), the room list never shows it to anyone else, a roster
// edit never adds anyone else, and a stray roster row is taken out. It takes no other bot and no other room's post; the
// same key posts once; the table refuses a personal room that lets a role in. On the relay itself: person-rooms.test.ts.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { BlockUser } from "@siso-blocks/host";
import { ChatError, ChatService } from "../src/service.ts";
import { json, makeHost, USERNAMES, type Host, type Role } from "./helpers.ts";

type Ev = { id: string; pubkey: string; kind: number; tags: string[][]; content: string; created_at: number };
type Filter = { kinds?: number[]; ids?: string[]; since?: number; "#h"?: string[]; "#p"?: string[]; "#e"?: string[] };
const sent: Ev[] = [];
const tag = (e: Ev, k: string) => e.tags.find((t) => t[0] === k)?.[1];
const fits = (e: Ev, f: Filter) => (!f.kinds || f.kinds.includes(e.kind)) && (!f.ids || f.ids.includes(e.id)) && (!f.since || e.created_at >= f.since)
  && (["#h", "#p", "#e"] as const).every((k) => !f[k] || e.tags.some((t) => t[0] === k.slice(1) && f[k]!.includes(t[1]!)));
function fakeRelay(s: ChatService): ChatService {
  (s.relay as unknown as { post: (path: string, payload: unknown) => Promise<unknown> }).post = async (path, payload) => {
    if (path === "/events") { sent.push(payload as Ev); return { accepted: true }; }
    if (path === "/query") return sent.filter((e) => (payload as Filter[]).some((f) => fits(e, f)));
    throw new Error(`unexpected relay call ${path}`);
  };
  return s;
}

const BOT = "nhac-bao-cao";
let h: Host, svc: ChatService;
const who = (r: Role): BlockUser => ({ id: h.users[r].id, username: USERNAMES[r], name: `Test ${USERNAMES[r]}`, roles: [r] });
const line = (r: Role, key: string, text = "Your report for 2026-12-01 is not sent yet. Due 09:00. /reports/day?on=2026-12-01") =>
  svc.postToPerson({ person: h.users[r].id, bot: BOT, display_name: "Report reminders", room_name: "Report reminders", room_about: "Only you can read this room.", text, idempotency_key: key }, "outbox");
const roomOf = (r: Role) => svc.personalSlug(h.users[r].id, BOT);
const relayId = async (slug: string) => (await h.db.pool.query("SELECT relay_id::text AS id FROM chat.rooms WHERE slug=$1", [slug])).rows[0]!.id as string;
const roster = (rid: string, kind: 9000 | 9001) => sent.filter((e) => e.kind === kind && tag(e, "h") === rid).map((e) => tag(e, "p"));
const OTHERS = ["CEO", "SUPPORT", "PRODUCT", "MARKETING"] as const;

beforeAll(async () => {
  h = await makeHost();
  svc = fakeRelay(h.block.service()!);
});
afterAll(async () => { await h?.close(); });

describe("a personal room (postToPerson), relay faked at its edge", () => {
  it("is made on first use: no role let in, the person set, a private relay group; its name carries neither their id nor login", async () => {
    const out = await line("SALES", "crm:bao_cao:nhac:2026-12-01:sales");
    const slug = roomOf("SALES");
    expect(out).toMatchObject({ room: slug, bot: BOT, duplicate: false });
    expect(slug).toMatch(/^dm-[0-9a-f]{24}$/); // a hash: no login (not hex) and no id in clear
    expect(slug).not.toBe(roomOf("SUPPORT"));
    expect(svc.personalSlug(h.users.SALES.id, "other-bot")).not.toBe(slug);
    const row = (await h.db.pool.query("SELECT roles, person, category, relay_id::text AS relay_id FROM chat.rooms WHERE slug=$1", [slug])).rows[0];
    expect(row).toMatchObject({ roles: [], person: h.users.SALES.id, category: "automated" });
    const create = sent.find((e) => e.kind === 9007 && tag(e, "h") === row.relay_id)!;
    expect(create.tags).toEqual(expect.arrayContaining([["visibility", "private"], ["name", slug]]));
    // the seller has not opened chat yet: the roster is the bot alone, and the line is the bot's, in this room only
    expect(roster(row.relay_id, 9000)).toEqual([svc.botKeys(BOT).publicKey]);
    const msg = sent.filter((e) => e.kind === 9 && tag(e, "bot") === BOT);
    expect(msg.map((e) => tag(e, "h"))).toEqual([row.relay_id]);
    expect(msg[0]!.pubkey).toBe(svc.botKeys(BOT).publicKey);
  });

  it("the person opens chat: their roster gets the room; opening chat adds nobody else, the CEO and the chat manager included", async () => {
    const rid = await relayId(roomOf("SALES"));
    await svc.ensureMember(who("SALES"));
    for (const r of OTHERS) await svc.ensureMember(who(r));
    expect(roster(rid, 9000).sort()).toEqual([svc.botKeys(BOT).publicKey, svc.keysFor(who("SALES")).publicKey].sort());
    const members = (await h.db.pool.query("SELECT pubkey FROM chat.room_members WHERE room_slug=$1", [roomOf("SALES")])).rows.map((x) => x.pubkey);
    expect(members.sort()).toEqual(roster(rid, 9000).sort());
  });

  it("someone who has already opened chat is put on their new room's roster at once", async () => {
    await svc.ensureMember(who("SUPPORT")); // done above too: SUPPORT is a relay member with rooms
    await line("SUPPORT", "crm:bao_cao:nhac:2026-12-01:support");
    const rid = await relayId(roomOf("SUPPORT"));
    expect(roster(rid, 9000).sort()).toEqual([svc.botKeys(BOT).publicKey, svc.keysFor(who("SUPPORT")).publicKey].sort());
  });

  it("only that person reads it: their room list and its messages; everyone else gets no row and a 404", async () => {
    const slug = roomOf("SALES");
    const mine = await json(await h.as.SALES.get("/api/b/chat/rooms"));
    expect(mine.status).toBe(200);
    expect(mine.body.rooms.find((r: any) => r.slug === slug)).toMatchObject({ name: "Report reminders", open_to: ["Test sales"], category: "automated" });
    expect(mine.body.rooms.some((r: any) => r.slug === roomOf("SUPPORT"))).toBe(false);
    const msgs = await json(await h.as.SALES.get(`/api/b/chat/rooms/${slug}/messages`));
    expect(msgs.status).toBe(200);
    expect(msgs.body.messages.map((m: any) => m.text)).toEqual([expect.stringContaining("is not sent yet")]);
    for (const r of OTHERS) {
      const list = await json(await h.as[r].get("/api/b/chat/rooms"));
      expect(list.body.rooms.some((x: any) => x.slug === slug), r).toBe(false);
      expect((await h.as[r].get(`/api/b/chat/rooms/${slug}/messages`)).status, r).toBe(404);
      expect(svc.entitled(who(r), { roles: [], person: h.users.SALES.id }), r).toBe(false);
    }
    // a person holding every role is still not let in; the person is, whatever their roles
    expect(svc.entitled({ ...who("CEO"), roles: ["CEO", "SUPPORT", "SALES", "PRODUCT", "MARKETING"] }, { roles: [], person: h.users.SALES.id })).toBe(false);
    expect(svc.entitled({ ...who("SALES"), roles: [] }, { roles: [], person: h.users.SALES.id })).toBe(true);
  });

  it("a stray roster row for someone else is taken out the next time they open chat", async () => {
    const slug = roomOf("SALES"), rid = await relayId(slug);
    const ceo = svc.keysFor(who("CEO")).publicKey;
    await h.db.pool.query("INSERT INTO chat.room_members (room_slug, pubkey) VALUES ($1,$2)", [slug, ceo]);
    await fakeRelay(new ChatService(h.db.pool, svc.cfg)).ensureMember(who("CEO")); // a fresh process: no 30 s cache
    expect(roster(rid, 9001)).toEqual([ceo]);
    expect((await h.db.pool.query("SELECT 1 FROM chat.room_members WHERE room_slug=$1 AND pubkey=$2", [slug, ceo])).rowCount).toBe(0);
  });

  it("takes no other post: a bot post into it reads as a room that does not exist, in process and over HTTP", async () => {
    const slug = roomOf("SALES"), n = sent.filter((e) => e.kind === 9).length;
    await expect(svc.postAsBot({ room: slug, bot: "stock-bot", text: "x" }, null)).rejects.toMatchObject({ status: 404 });
    await expect(svc.postAsBot({ room: `#${slug}`, bot: BOT, text: "x" }, null)).rejects.toBeInstanceOf(ChatError);
    expect((await h.as.CEO.post("/api/b/chat/post", { room: slug, bot: BOT, text: "x" })).status).toBe(404);
    expect(sent.filter((e) => e.kind === 9).length).toBe(n);
  });

  it("the same key posts once: a retry is the same post, nothing new on the relay", async () => {
    const n = sent.filter((e) => e.kind === 9).length;
    const again = await line("SALES", "crm:bao_cao:nhac:2026-12-01:sales");
    expect(again).toMatchObject({ room: roomOf("SALES"), duplicate: true });
    expect(sent.filter((e) => e.kind === 9).length).toBe(n);
    expect((await h.db.pool.query("SELECT count(*)::int n FROM chat.bot_posts WHERE idempotency_key='crm:bao_cao:nhac:2026-12-01:sales'")).rows[0].n).toBe(1);
  });

  it("never writes into a room that is not this person's open room (409), and refuses a bad recipient (422)", async () => {
    const theirs = roomOf("PRODUCT");
    await h.db.pool.query("INSERT INTO chat.rooms (slug, name, about, roles, sort, category) VALUES ($1, $1, '', NULL, 500, 'general')", [theirs]);
    const n = sent.filter((e) => e.kind === 9).length;
    await expect(line("PRODUCT", "k-product")).rejects.toMatchObject({ status: 409 });
    await h.db.pool.query("UPDATE chat.rooms SET archived_at = now() WHERE slug=$1", [roomOf("SALES")]);
    await expect(line("SALES", "k-sales-archived")).rejects.toMatchObject({ status: 409 });
    await h.db.pool.query("UPDATE chat.rooms SET archived_at = NULL WHERE slug=$1", [roomOf("SALES")]);
    expect(sent.filter((e) => e.kind === 9).length).toBe(n);
    for (const person of ["", "   ", "x".repeat(129), 7, null]) {
      await expect(svc.postToPerson({ person, bot: BOT, text: "x" }, null), String(person)).rejects.toMatchObject({ status: 422 });
    }
    await expect(svc.postToPerson({ person: h.users.SALES.id, bot: "Có Dấu", text: "x" }, null)).rejects.toMatchObject({ status: 422 });
    await expect(svc.postToPerson({ person: h.users.SALES.id, bot: BOT, text: "" }, null)).rejects.toMatchObject({ status: 422 });
  });

  it("the table refuses a personal room that lets a role or everyone in", async () => {
    for (const roles of [["CEO"], null]) {
      await expect(h.db.pool.query("UPDATE chat.rooms SET roles=$2 WHERE slug=$1", [roomOf("SALES"), roles]), JSON.stringify(roles)).rejects.toMatchObject({ code: "23514" });
    }
    await expect(h.db.pool.query("INSERT INTO chat.rooms (slug, name, about, roles, sort, category, person) VALUES ('dm-open', 'x', '', NULL, 900, 'automated', '1')"))
      .rejects.toMatchObject({ code: "23514" });
  });
});
