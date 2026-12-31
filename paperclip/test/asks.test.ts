// The asks ledger one ask at a time (src/asks.ts), on real Postgres: the bot's reply to an ask keeps its message id on
// that ask (the chat block's post, wrapped), and the CEO lists the asks of named logins with how each ended and that
// reply's id, never a question's or an answer's words. Staff may not.
import { migrateBlock } from "@siso-blocks/host";
import { blockHost, freshDatabase, person, requireSession, type TestDb } from "@siso-blocks/host/testkit";
import { Hono } from "hono";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { asksOf, keepingAnswerIds } from "../src/asks.ts";
import type { ChatPost } from "../src/chat-ask.ts";
import { createPaperclipBlock } from "../src/server.ts";

const ENV = { PAPERCLIP_PUBLIC_URL: "https://pc.test", PAPERCLIP_SYNC_SECRET: "s".repeat(40), PAPERCLIP_URL: "http://paperclip.test:3100", PAPERCLIP_COMPANY_NAME: "Acme", PAPERCLIP_ROLE_AGENTS: "SALES" };
let db: TestDb;
beforeAll(async () => {
  db = await freshDatabase("paperclip_asks_test");
  await migrateBlock(db.pool, createPaperclipBlock({ env: ENV }));
  const row = "INSERT INTO paperclip.asks (issue_id, identifier, login, agent_id, agent, room, message_id, asked_at, status) VALUES ($1, $2, $3, 'ag-1', 'SALES agent', 'nhom-le', $4, $5, $6)";
  await db.pool.query(row, ["iss-1", "NGA-38", "lan", "msg-whoami", "2026-11-27T10:00:00Z", "asked"]);
  await db.pool.query(row, ["iss-2", "NGA-39", "lan", "msg-secrets", "2026-11-27T10:01:00Z", "asked"]);
  await db.pool.query(row, ["iss-0", "NGA-1", "lan", "msg-old", "2026-11-20T10:00:00Z", "answered"]);
  await db.pool.query(row, ["iss-9", "NGA-9", "minh", "msg-minh", "2026-11-27T10:02:00Z", "asked"]);
});
afterAll(async () => db?.drop());

describe("the asks ledger, one ask at a time", () => {
  it("keeps the message id of the bot's reply to an ask on that ask; any other post is left as it is", async () => {
    const posts: Parameters<ChatPost>[0][] = [];
    const post = keepingAnswerIds(async (x) => ({ id: `bot-${posts.push(x)}`, room: x.room, bot: x.bot, duplicate: false }), db.pool);
    await post({ room: "nhom-le", bot: "tro-ly", text: "@lan SALES agent is on it (NGA-38).", notice: true, idempotency_key: "paperclip-ask:iss-1" });
    expect(await post({ room: "nhom-le", bot: "tro-ly", text: "@lan whoami: no shell here.", idempotency_key: "paperclip-answer:iss-1" })).toMatchObject({ id: "bot-2" });
    await db.pool.query("UPDATE paperclip.asks SET status = 'answered' WHERE issue_id = 'iss-1'");
    const ids = (await db.pool.query("SELECT issue_id, answer_message_id FROM paperclip.asks ORDER BY issue_id")).rows;
    expect(ids).toEqual([{ issue_id: "iss-0", answer_message_id: null }, { issue_id: "iss-1", answer_message_id: "bot-2" }, { issue_id: "iss-2", answer_message_id: null }, { issue_id: "iss-9", answer_message_id: null }]);
    // A post the chat block answers with no message (or no pool) is kept as it was, and so is the ledger.
    await keepingAnswerIds(async () => undefined, db.pool)({ room: "nhom-le", bot: "tro-ly", text: "x", idempotency_key: "paperclip-answer:iss-2" });
    expect(await keepingAnswerIds(async () => ({ id: "bot-x" }), null)({ room: "nhom-le", bot: "tro-ly", text: "x", idempotency_key: "paperclip-answer:iss-2" })).toEqual({ id: "bot-x" });
    expect((await db.pool.query("SELECT answer_message_id FROM paperclip.asks WHERE issue_id = 'iss-2'")).rows).toEqual([{ answer_message_id: null }]);
  });

  it("lists each ask of named logins since a time, by its message: how it ended and the reply's id; an ask still running reads 'asked'", async () => {
    const asks = await asksOf(db.pool, ["lan"], "2026-11-27T00:00:00Z");
    expect(asks.map((a) => [a.message_id, a.identifier, a.status, a.answer_message_id])).toEqual([["msg-whoami", "NGA-38", "answered", "bot-2"], ["msg-secrets", "NGA-39", "asked", null]]);
  });

  it("GET /api/b/paperclip/asks: the CEO's, with no words; staff may not; logins and a time are needed", async () => {
    const app = new Hono();
    app.use("/api/*", requireSession(db.pool) as never);
    createPaperclipBlock({ env: ENV, log: () => {} }).mount(app, blockHost(db.pool));
    const [ceo, lan] = [await person(db.pool, "boss", "CEO"), await person(db.pool, "lan", "SALES")];
    const res = await app.request("http://os/api/b/paperclip/asks?logins=lan,minh&since=2026-11-27T00:00:00Z", { headers: { cookie: ceo.cookie } });
    const asks = ((await res.json()) as { data: { asks: Array<Record<string, unknown>> } }).data.asks;
    expect([res.status, asks.map((a) => a.message_id)]).toEqual([200, ["msg-whoami", "msg-secrets", "msg-minh"]]);
    expect(Object.keys(asks[0]!).sort()).toEqual(["answer_message_id", "answered_at", "asked_at", "identifier", "issue_id", "login", "message_id", "room", "status"]);
    expect((await app.request("http://os/api/b/paperclip/asks?logins=lan&since=2026-11-27", { headers: { cookie: lan.cookie } })).status).toBe(403);
    expect((await app.request("http://os/api/b/paperclip/asks?logins=&since=x", { headers: { cookie: ceo.cookie } })).status).toBe(422);
    // With nothing named: everyone's asks of the last day (none here: these were asked earlier).
    const all = await app.request("http://os/api/b/paperclip/asks", { headers: { cookie: ceo.cookie } });
    expect(all.status).toBe(200);
    expect((await asksOf(db.pool, null, "2026-11-27T00:00:00Z")).map((a) => a.message_id)).toEqual(["msg-whoami", "msg-secrets", "msg-minh"]);
  });
});
