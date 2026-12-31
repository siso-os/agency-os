// Asking an agent from a chat room, on real Postgres (the host's reference test host): a message that @-mentions the bot
// becomes a Paperclip task for the asker's role's agent, made as the asker (private, stamped); the agent's answer goes
// back to the room; the asks ledger counts the run against the person who asked, and the usage route groups it by login.
// Paperclip is a stand-in; the chat block's message route is a stand-in that answers as the chat block does.
import { migrateBlock } from "@siso-blocks/host";
import { blockHost, freshDatabase, person, requireSession, type TestDb } from "@siso-blocks/host/testkit";
import { Hono } from "hono";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Paperclip, passwordFor } from "../src/api.ts";
import { promptFor } from "../src/bridge.ts";
import { ChatAsk, usageByLogin, type ChatPost } from "../src/chat-ask.ts";
import { ASK_ANSWER_MARKER, askText, markMetadata, readStamp } from "../src/person.ts";
import { SYNC_USERNAME, emailOf } from "../src/plan.ts";
import { ASK_CLAIM_PATH, createPaperclipBlock } from "../src/server.ts";
import { paperclipSettings, type PaperclipSettings } from "../src/settings.ts";
import { TaskAsk } from "../src/task-ask.ts";

const SECRET = "s".repeat(40);
const ENV = { PAPERCLIP_PUBLIC_URL: "https://pc.test", PAPERCLIP_SYNC_SECRET: SECRET, PAPERCLIP_URL: "http://paperclip.test:3100", PAPERCLIP_COMPANY_NAME: "Acme", PAPERCLIP_ROLE_AGENTS: "CEO,SALES,MARKETING" };
const settings = paperclipSettings({}, ENV) as PaperclipSettings;
/** A host with nothing to hide, said out loud (the guard is not optional: chat-ask-guard.test.ts holds the rest). */
const asIs = async (text: string) => ({ text, reveal: (said: string) => said });
const ACCOUNTS: Record<string, string> = { lan: "u-lan", minh: "u-minh", ceo: "u-ceo" };
const COST: Record<string, { inputTokens: number; cachedInputTokens: number; outputTokens: number; costCentsExact: string }> = {
  "agent-sales": { inputTokens: 1200, cachedInputTokens: 300, outputTokens: 80, costCentsExact: "3.25" },
  "agent-mkt": { inputTokens: 5000, cachedInputTokens: 0, outputTokens: 400, costCentsExact: "9.5" },
};

let seq = 0;
/**
 * Paperclip as a person's own session sees it: their company, its agents, the tasks they make, the agent's comment. As
 * 2026.1106.0 does, a private task with no project lands in its maker's own private project ("My private tasks", its
 * maker its one access member), whose owner alone may add members; assigning an agent wakes it, and its run starts only
 * when the agent may read the task's project (assertTaskWorkspaceSourceProjectAccess), else it never answers.
 * keepOut: the members route answers 201 and adds no one. onAssign: what the test looks at when the agent is woken.
 * end: as the bridge does, the agent's comment (`said`) comes first and the task reaches `status` only `afterMs` after it
 * (done; back to todo when the bridge lets a run that did not finish go; cancelled); in progress till then. Without it,
 * the task reads done. `reads` keeps each status read.
 */
type End = { status: string; afterMs: number; said?: string; adapterSummary?: boolean };
function paperclip(opts: { keepOut?: boolean; onAssign?: () => Promise<void>; noPrivate?: boolean; end?: End; paused?: boolean } = {}) {
  const made: Array<{ id: string; creator: string; body: any; projectId: string | null; assignee?: string; woke?: boolean }> = [];
  const projects = new Map<string, { owner: string; members: Set<string> }>();
  const events: string[] = [];
  const calls: string[] = [];
  const polls = new Map<string, number>();
  const endsAt = new Map<string, number>();
  const reads: string[] = [];
  const agents = [
    { id: "agent-sales", name: "SALES agent", status: opts.paused ? "paused" : "idle", metadata: markMetadata(SECRET, "agent-sales", { role: "SALES" }) },
    { id: "agent-mkt", name: "MARKETING agent", status: "idle", metadata: markMetadata(SECRET, "agent-mkt", { role: "MARKETING" }) },
    // Someone wrote "CEO" on an agent in Paperclip: its mark does not hold, so it is no role's.
    { id: "agent-x", name: "CEO agent", status: "idle", metadata: { sisoRole: "CEO", sisoMark: "forged" } },
  ];
  const reply = (status: number, data: unknown, headers: Record<string, string> = {}) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", ...headers } });
  const fetchImpl = async (url: string, init: RequestInit = {}) => {
    const u = new URL(url);
    const method = init.method ?? "GET";
    const body = init.body ? JSON.parse(String(init.body)) : null;
    calls.push(u.pathname);
    if (u.pathname === "/api/auth/sign-in/email") {
      const login = body.email.split("@")[0];
      return ACCOUNTS[login] && body.password === passwordFor(SECRET, login) ? reply(200, { user: { id: ACCOUNTS[login] } }, { "set-cookie": `pc=${ACCOUNTS[login]}; Path=/` }) : reply(401, {});
    }
    const who = /pc=([^;]+)/.exec(new Headers(init.headers).get("cookie") ?? "")?.[1];
    if (!who) return reply(401, {});
    if (u.pathname === "/api/companies") return reply(200, [{ id: "co-1", name: "Acme" }]);
    if (u.pathname === "/api/companies/co-1/agents") return reply(200, agents);
    // The company's people as any member sees them: the sync's own account among them.
    if (u.pathname === "/api/companies/co-1/user-directory") return reply(200, { users: [{ principalId: "u-sync", status: "active", user: { email: emailOf(SYNC_USERNAME, settings.emailDomain) } }, { principalId: "u-lan", status: "active", user: { email: "lan@example.invalid" } }] });
    if (u.pathname === "/api/companies/co-1/issues" && method === "POST" && opts.noPrivate && body.visibility === "private") return reply(422, { error: "Private tasks are off" });
    if (u.pathname === "/api/companies/co-1/issues" && method === "POST") {
      const projectId = body.visibility === "private" ? `proj-${who}` : null;
      if (projectId && !projects.has(projectId)) projects.set(projectId, { owner: who, members: new Set([`user:${who}`]) });
      made.push({ id: `iss-${++seq}`, creator: who, body, projectId, ...(body.assigneeAgentId ? { assignee: body.assigneeAgentId } : {}) });
      events.push(`make ${made.at(-1)!.id}${body.assigneeAgentId ? ` for ${body.assigneeAgentId}` : ""}`);
      return reply(201, { id: made.at(-1)!.id, identifier: `SIS-${made.length}`, ...body, projectId });
    }
    const members = /^\/api\/projects\/([^/]+)\/access-members$/.exec(u.pathname);
    if (members) {
      const p = projects.get(members[1]!);
      if (!p || !p.members.has(`user:${who}`)) return reply(404, { error: "Project not found" });
      if (method === "GET") return reply(200, [...p.members].map((m) => ({ subjectType: m.split(":")[0], subjectId: m.split(":")[1] })));
      if (p.owner !== who) return reply(403, { error: "Only the project privacy owner or an administrator can change project access" });
      if (!opts.keepOut) p.members.add(`${body.subjectType}:${body.subjectId}`);
      events.push(`let ${body.subjectId} into ${members[1]}`);
      return reply(201, body);
    }
    const issue = /^\/api\/issues\/(iss-\d+)(\/[a-z-]+)?$/.exec(u.pathname);
    const task = issue && made.find((m) => m.id === issue[1]);
    if (!task || task.creator !== who) return reply(404, {});
    if (method === "PATCH" && !issue![2] && body.assigneeAgentId) {
      if (opts.onAssign) await opts.onAssign();
      task.assignee = body.assigneeAgentId;
      // The run's setup reads the task's project as the agent: a private one it is no member of stops it there.
      task.woke = !task.projectId || projects.get(task.projectId)!.members.has(`agent:${task.assignee}`);
      events.push(`give ${task.id} to ${task.assignee}${task.woke ? "" : " (its run cannot read the project)"}`);
      return reply(200, { id: task.id, assigneeAgentId: task.assignee });
    }
    if (issue![2] === "/comments") {
      // The agent answers by the second look, after a word from the asker, when its run could start.
      polls.set(issue![1]!, (polls.get(issue![1]!) ?? 0) + 1);
      const said = [{ id: "c0", body: "thanks", authorUserId: who, createdAt: "2026-11-26T12:00:00Z" }];
      if (opts.end?.adapterSummary) said.push({
        id: "summary", body: "HTTP POST http://bridge.test/paperclip/bridge/run",
        authorAgentId: task.assignee, createdAt: "2026-11-26T12:00:01Z",
        metadata: { authorizationReason: "internal_agent_write" },
      } as never);
      if (polls.get(issue![1]!)! >= 2 && task.woke) {
        said.push({ id: "c1", body: opts.end?.said ?? `Answer for ${task.body.title.split(" · ")[0]}`, authorAgentId: task.assignee, createdAt: "2026-11-26T12:01:00Z" } as never);
        if (opts.end && !endsAt.has(task.id)) endsAt.set(task.id, Date.now() + opts.end.afterMs);
      }
      return reply(200, said);
    }
    if (issue![2] === "/cost-summary") return reply(200, { issueId: issue![1], ...COST[task.assignee!] });
    if (method === "PATCH" && body.status === "done") task.body.status = "done";
    const status = task.body.status === "done" || !opts.end ? "done" : Date.now() >= (endsAt.get(task.id) ?? Infinity) ? opts.end.status : "in_progress";
    reads.push(status);
    return reply(200, { id: issue![1], status });
  };
  return { made, projects, events, calls, reads, fetchImpl, pc: new Paperclip("http://paperclip.test:3100", "https://pc.test", fetchImpl) };
}

let db: TestDb;
beforeAll(async () => {
  db = await freshDatabase("paperclip_ask_test");
  await migrateBlock(db.pool, createPaperclipBlock({ env: ENV }));
});
afterAll(async () => db?.drop());

const user = (username: string, role: string) => ({ id: username, username, name: username, roles: [role] });

describe("asking an agent from a room", () => {
  it("a message that asks @agent is a task for the asker's role's agent, made as them, private and stamped; the answer comes back; the ledger counts it", async () => {
    // When the agent is woken, the ask's row must be there already for the bridge's claim.
    const rowsAtWake: number[] = [];
    const pcs = paperclip({ onAssign: async () => void rowsAtWake.push((await db.pool.query("SELECT 1 FROM paperclip.asks")).rowCount ?? 0) });
    const posts: Parameters<ChatPost>[0][] = [];
    const ask = new ChatAsk(pcs.pc, settings, { post: async (x) => void posts.push(x), guard: asIs, pool: db.pool, wait: async () => {}, pollMs: 1, log: () => {}, answersInRoom: (room) => room === "ban-hang" });
    const asked = await ask.ask(user("lan", "SALES"), { id: "msg-0001-lan", room: "ban-hang", text: "@agent hôm nay có đơn nào chưa giao?" });
    expect(asked).toMatchObject({ issueId: pcs.made[0]!.id, agentId: "agent-sales" });
    expect(await asked!.answered).toBe("answered");
    const { creator, body, assignee } = pcs.made[0]!;
    expect([creator, assignee, body.visibility, body.status, body.title]).toEqual(["u-lan", "agent-sales", "private", "todo", "hôm nay có đơn nào chưa giao? · #ban-hang msg-0001"]);
    // Made unassigned in lan's own private project; the agent and the sync's account (for whom the agent's key acts)
    // let in by lan, its owner; only then given the task.
    expect(pcs.events).toEqual([`make ${pcs.made[0]!.id}`, "let agent-sales into proj-u-lan", "let u-sync into proj-u-lan", `give ${pcs.made[0]!.id} to agent-sales`]);
    expect([...pcs.projects.get("proj-u-lan")!.members]).toEqual(["user:u-lan", "agent:agent-sales", "user:u-sync"]);
    expect(rowsAtWake).toEqual([1]);
    expect(body.description.startsWith("hôm nay có đơn nào chưa giao?\n\nAsked in #ban-hang by lan.")).toBe(true);
    // The stamp signs the task's exact words too: its title and its text without the stamp line.
    expect(readStamp(SECRET, body.description)).toEqual({ login: "lan", account: "u-lan", agentId: "agent-sales", room: "ban-hang", message: "msg-0001-lan", text: askText(body.title, body.description) });
    expect(posts.map((p) => [p.room, p.bot, p.notice ?? false, p.text])).toEqual([
      ["ban-hang", "agent", true, "@lan SALES agent is on it (SIS-1)."],
      ["ban-hang", "agent", false, "@lan Answer for hôm nay có đơn nào chưa giao?"],
    ]);
    const row = (await db.pool.query("SELECT login, agent, room, status, input_tokens::int, output_tokens::int, worth_cents::float8 FROM paperclip.asks")).rows;
    expect(row).toEqual([{ login: "lan", agent: "SALES agent", room: "ban-hang", status: "answered", input_tokens: 1200, output_tokens: 80, worth_cents: 3.25 }]);
  });

  it("an agent that is not let into the asker's private project is never given the task: the room hears why, and no ask is left to run", async () => {
    const pcs = paperclip({ keepOut: true });
    const posts: Parameters<ChatPost>[0][] = [];
    const ask = new ChatAsk(pcs.pc, settings, { post: async (x) => void posts.push(x), guard: asIs, pool: db.pool, wait: async () => {}, pollMs: 1, log: () => {} });
    expect(await ask.ask(user("lan", "SALES"), { id: "msg-0009-lan", room: "nhom-le", text: "@agent tồn kho mã A12?" })).toBeNull();
    expect([pcs.made[0]!.assignee, pcs.events.at(-1)]).toEqual([undefined, "let u-sync into proj-u-lan"]);
    expect(posts.at(-1)!.text).toMatch(/^@lan .*read the private project's members back: .*the agent agent-sales and the user u-sync not among them/);
    expect((await db.pool.query("SELECT 1 FROM paperclip.asks WHERE message_id = 'msg-0009-lan'")).rowCount).toBe(0);
  });

  it("a Paperclip that will not make the task private gets no task at all: no open one in its place", async () => {
    const pcs = paperclip({ noPrivate: true });
    const posts: Parameters<ChatPost>[0][] = [];
    const ask = new ChatAsk(pcs.pc, settings, { post: async (x) => void posts.push(x), guard: asIs, pool: db.pool, wait: async () => {}, pollMs: 1, log: () => {} });
    expect(await ask.ask(user("lan", "SALES"), { id: "msg-0010-lan", room: "nhom-le", text: "@agent công nợ?" })).toBeNull();
    expect([pcs.made, pcs.events]).toEqual([[], []]);
    expect(posts.at(-1)!.text).toMatch(/^@lan .*make the private task: Paperclip answered 422/);
  });

  it("an answer that others in the room may not see stays in the asker's private task; the room hears only where it is", async () => {
    const pcs = paperclip();
    const posts: Parameters<ChatPost>[0][] = [];
    const ask = new ChatAsk(pcs.pc, settings, { post: async (x) => void posts.push(x), guard: asIs, pool: null, wait: async () => {}, pollMs: 1, log: () => {}, answersInRoom: (_room, u) => !u.roles.includes("SALES") });
    expect(await (await ask.ask(user("lan", "SALES"), { id: "msg-0002-lan", room: "chung", text: "@agent công nợ của khách Bảo An?" }))!.answered).toBe("answered");
    expect(posts.at(-1)!.text).toBe("@lan answered. The answer may hold what only you may see, and others read this room, so it is in your private task SIS-1 in Paperclip.");
    expect(posts.some((p) => p.text.includes("Answer for"))).toBe(false);
    // Without the host's word on a room's readers, the same.
    const quiet = new ChatAsk(pcs.pc, settings, { post: async (x) => void posts.push(x), guard: asIs, pool: null, wait: async () => {}, pollMs: 1, log: () => {} });
    await (await quiet.ask(user("minh", "MARKETING"), { id: "msg-0003-minh", room: "nhom-marketing", text: "@agent ngân sách?" }))!.answered;
    expect(posts.at(-1)!.text).toMatch(/^@minh answered\. .*private task SIS-2/);
  });

  it("a question from someone the host gives no run token (the CEO) runs nothing: the bot says their agent works elsewhere", async () => {
    const pcs = paperclip();
    const posts: Parameters<ChatPost>[0][] = [];
    const ask = new ChatAsk(pcs.pc, settings, { post: async (x) => void posts.push(x), guard: asIs, pool: db.pool, log: () => {}, asksElsewhere: (u) => u.roles.includes("CEO") });
    expect(await ask.ask(user("ceo", "CEO"), { id: "m-ceo", room: "chung", text: "@agent lãi tháng này?" })).toBeNull();
    expect([pcs.calls, pcs.made, posts.map((p) => p.text)]).toEqual([[], [], ["@ceo your own agent works elsewhere, not through this room."]]);
  });

  it("a person the host has closed the agents to (opensTo false) hears the no-agent words: no Paperclip call, no task, no run", async () => {
    const pcs = paperclip();
    const posts: Parameters<ChatPost>[0][] = [];
    const asked: string[] = [];
    const ask = new ChatAsk(pcs.pc, settings, {
      post: async (x) => void posts.push(x), guard: asIs, pool: db.pool, wait: async () => {}, pollMs: 1, deadlineMs: 5, log: () => {},
      words: { noAgent: "chưa có trợ lý cho vai trò của bạn." }, asksElsewhere: (u) => u.roles.includes("CEO"),
      opensTo: async (u) => { asked.push(u.username); return u.roles.includes("SALES"); },
    });
    expect(await ask.ask(user("minh", "MARKETING"), { id: "m-closed", room: "chung", text: "@agent bài tuần này?" })).toBeNull();
    expect([pcs.calls, pcs.made, posts.map((p) => p.text)]).toEqual([[], [], ["@minh chưa có trợ lý cho vai trò của bạn."]]);
    // The CEO's question is the host's "elsewhere" first; an open role goes on to Paperclip as before (here a login with
    // no account there, so it stops at that step and leaves no ask in the shared ledger).
    expect(await ask.ask(user("ceo", "CEO"), { id: "m-ceo2", room: "chung", text: "@agent lãi?" })).toBeNull();
    expect(await ask.ask(user("ghost", "SALES"), { id: "m-open-ghost", room: "ban-hang", text: "@agent đơn hôm nay?" })).toBeNull();
    expect([pcs.made, asked, posts.at(-1)!.text]).toEqual([[], ["minh", "ghost"], "@ghost you have no Paperclip account yet: ask the CEO to run the people sync."]);
    expect(pcs.calls.length, "the open role reached Paperclip").toBeGreaterThan(0);
  });

  it("asks nothing without the mention; tells a person with no account, or no agent for their role, and makes no task", async () => {
    const pcs = paperclip();
    const posts: Parameters<ChatPost>[0][] = [];
    const ask = new ChatAsk(pcs.pc, settings, { post: async (x) => void posts.push(x), guard: asIs, pool: db.pool, wait: async () => {}, pollMs: 1, log: () => {}, words: { noAgent: "chưa có trợ lý cho vai trò của bạn." } });
    expect(await ask.ask(user("lan", "SALES"), { id: "m-a", room: "chung", text: "agent ơi, hay email agent@example.com" })).toBeNull();
    expect(await ask.ask(user("ghost", "SALES"), { id: "m-b", room: "chung", text: "@agent alo" })).toBeNull();
    expect(await ask.ask(user("ceo", "CEO"), { id: "m-c", room: "chung", text: "@agent lãi tháng này?" })).toBeNull();
    expect(await ask.ask(user("minh", "KE_TOAN"), { id: "m-d", room: "chung", text: "@agent sổ quỹ" })).toBeNull();
    expect(pcs.made).toEqual([]);
    expect(posts.map((p) => p.text)).toEqual([
      "@ghost you have no Paperclip account yet: ask the CEO to run the people sync.",
      "@ceo chưa có trợ lý cho vai trò của bạn.", "@minh chưa có trợ lý cho vai trò của bạn.",
    ]);
  });

  it("through the chat block's route: a person's posted message reaches the agent; a refused post asks nothing", async () => {
    const pcs = paperclip();
    const posts: Parameters<ChatPost>[0][] = [];
    const app = new Hono();
    app.use("/api/*", requireSession(db.pool) as never);
    const answersInRoom = (room: string, u: { roles: string[] }) => room === "nhom-marketing" && u.roles.includes("MARKETING");
    createPaperclipBlock({ env: ENV, fetch: pcs.fetchImpl, log: () => {}, chat: { post: async (x) => void posts.push(x), guard: asIs, pollMs: 5, answersInRoom } }).mount(app, blockHost(db.pool));
    // The chat block's message route, mounted after this block as a host mounts them: its answer is the posted message.
    app.post("/api/b/chat/rooms/:slug/messages", async (c) => {
      const { text } = await c.req.json();
      return text === "nope" ? c.json({ detail: "Không có phòng" }, 404) : c.json({ id: `msg-${Date.now()}`, room: c.req.param("slug"), text, author: { kind: "person" } }, 201);
    });
    const minh = await person(db.pool, "minh", "MARKETING");
    const send = (text: string) => app.request("http://os/api/b/chat/rooms/nhom-marketing/messages", { method: "POST", headers: { cookie: minh.cookie, "content-type": "application/json" }, body: JSON.stringify({ text }) });
    expect((await send("nope")).status).toBe(404);
    expect((await send("@agent ngân sách quảng cáo tuần này?")).status).toBe(201);
    for (let i = 0; i < 100 && posts.length < 2; i++) await new Promise((r) => setTimeout(r, 20));
    expect([pcs.made.map((m) => [m.creator, m.assignee]), posts.map((p) => p.text)]).toEqual([
      [["u-minh", "agent-mkt"]], ["@minh MARKETING agent is on it (SIS-1).", "@minh Answer for ngân sách quảng cáo tuần này?"],
    ]);
  });
});

describe("an ask with no room (a caller in the host's own processes: content's writer on the worker)", () => {
  const from = { room: "noi-dung", message: "LO-7/SP-1/1", title: "Mô tả SP-1 (web) · lô LO-7 lượt 1 · k1" };
  const tasksOf = (pcs: ReturnType<typeof paperclip>) => new TaskAsk(pcs.pc, settings, { pool: db.pool, wait: async () => {}, pollMs: 1, log: () => {} });
  const rowOf = async (issueId: string) => {
    const r = (await db.pool.query("SELECT room, message_id, status, worth_cents::float8 AS worth FROM paperclip.asks WHERE issue_id = $1", [issueId])).rows[0];
    await db.pool.query("DELETE FROM paperclip.asks WHERE issue_id = $1", [issueId]);
    return r;
  };

  it("is made as the person, stamped with the caller's room and message; the agent's comment comes back with the run's cost", async () => {
    const pcs = paperclip();
    const r = await tasksOf(pcs).ask(user("lan", "SALES"), from, "Viết bài mô tả cho SP-1.");
    const task = pcs.made[0]!;
    expect(r).toEqual({ status: "answered", said: "Answer for Mô tả SP-1 (web)", task: `SIS-${pcs.made.length}`, cost: { inputTokens: 1200, cachedInputTokens: 300, outputTokens: 80, worthCents: 3.25 } });
    expect([task.creator, task.assignee, task.body.visibility, task.body.title]).toEqual(["u-lan", "agent-sales", "private", from.title]);
    expect(readStamp(SECRET, task.body.description)).toEqual({ login: "lan", account: "u-lan", agentId: "agent-sales", room: "noi-dung", message: "LO-7/SP-1/1", text: askText(task.body.title, task.body.description) });
    expect(task.body.description.startsWith("Viết bài mô tả cho SP-1.\n\nAsked in #noi-dung by lan.")).toBe(true);
    expect(await rowOf(task.id)).toEqual({ room: "noi-dung", message_id: "LO-7/SP-1/1", status: "answered", worth: 3.25 });
  });

  it("makes nothing for a paused agent, a person with no Paperclip account, or one whose role has no agent", async () => {
    const paused = paperclip({ paused: true });
    expect(await tasksOf(paused).ask(user("lan", "SALES"), from, "?")).toEqual({ none: "paused", agentName: "SALES agent" });
    const pcs = paperclip();
    expect(await tasksOf(pcs).ask(user("ghost", "SALES"), from, "?")).toEqual({ none: "noAccount" });
    expect(await tasksOf(pcs).ask(user("lan", "KE_TOAN"), from, "?")).toEqual({ none: "noAgent" });
    expect([paused.made, pcs.made]).toEqual([[], []]);
  });

  it("a watch stopped by its caller ends broke, and the row stays as it was", async () => {
    const pcs = paperclip();
    const stop = new AbortController();
    stop.abort();
    const r = await tasksOf(pcs).ask(user("lan", "SALES"), from, "?", stop.signal);
    expect(r).toEqual({ status: "late", said: null, cost: null, broke: true, task: `SIS-${pcs.made.length}` });
    expect(await rowOf(pcs.made[0]!.id)).toMatchObject({ status: "asked" });
  });
});

describe("the ask's end, noted once the task has one", () => {
  // On the demo (26 Nov) a run's answer was written at 18:16:40.725 and its task closed done at 18:16:42.339; the watch
  // read the task between the two and noted a real answer as failed. Real timers here: the task ends after its comment.
  const NOTICE = "The bridge's T3 run did not finish: timed out after 240 s";
  const asking = async (end: End, deps: { settleMs?: number; deadlineMs?: number } = {}) => {
    const pcs = paperclip({ end });
    const posts: Parameters<ChatPost>[0][] = [];
    const ask = new ChatAsk(pcs.pc, settings, { post: async (x) => void posts.push(x), guard: asIs, pool: db.pool, pollMs: 1, settlePollMs: 5, log: () => {}, answersInRoom: () => true, ...deps });
    const asked = await ask.ask(user("lan", "SALES"), { id: `msg-end-${++seq}`, room: "ban-hang", text: "@agent số điện thoại của 3 khách gần nhất?" });
    const ended = await asked!.answered;
    const row = (await db.pool.query("SELECT status, answered_at IS NOT NULL AS noted FROM paperclip.asks WHERE issue_id = $1", [asked!.issueId])).rows[0];
    // Out of the ledger again: the costs below are counted per login across the table.
    await db.pool.query("DELETE FROM paperclip.asks WHERE issue_id = $1", [asked!.issueId]);
    return { ended, row, reads: pcs.reads, said: posts.map((p) => p.text).slice(1) };
  };

  it("the bridge comments first and closes the task 200 ms after: answered, not failed", async () => {
    const r = await asking({ status: "done", afterMs: 200 });
    expect([r.ended, r.row]).toEqual(["answered", { status: "answered", noted: true }]);
    // The watch did read the task while it was still in progress, and waited for its end.
    expect([r.reads[0], r.reads.at(-1)]).toEqual(["in_progress", "done"]);
    expect(r.said).toEqual(["@lan Answer for số điện thoại của 3 khách gần nhất?"]);
  });

  it("a run that did not finish (the bridge's notice, then the task let go back to todo) is still failed, after the wait", async () => {
    const r = await asking({ status: "todo", afterMs: 10, said: NOTICE }, { settleMs: 60 });
    expect([r.ended, r.row]).toEqual(["failed", { status: "failed", noted: true }]);
    expect(r.reads).toContain("todo");
    expect(r.said).toEqual([`@lan ${NOTICE}`]);
  });

  it.each(["todo", "in_progress"])("closes a %s task as its asker after an authenticated agent completes its answer", async (status) => {
    const r = await asking({ status, afterMs: 0, said: ASK_ANSWER_MARKER + "Completed answer" }, { settleMs: 20, deadlineMs: 50 });
    expect([r.ended, r.row, r.reads.at(-1)]).toEqual(["answered", { status: "answered", noted: true }, "done"]);
    expect(r.said).toEqual(["@lan Completed answer"]);
  });

  it("waits for the bridge answer when Paperclip publishes an HTTP adapter summary first", async () => {
    const r = await asking({ status: "in_progress", afterMs: 0, adapterSummary: true,
      said: ASK_ANSWER_MARKER + "Completed answer" }, { settleMs: 20, deadlineMs: 50 });
    expect(r.ended).toBe("answered");
    expect(r.said).toEqual(["@lan Completed answer"]);
  });

  it("a task cancelled after the comment is failed at once, with no wait for more", async () => {
    const r = await asking({ status: "cancelled", afterMs: 0 }, { settleMs: 60_000 });
    expect([r.ended, r.row, r.reads]).toEqual(["failed", { status: "failed", noted: true }, ["cancelled"]]);
  });

  it("a task still in progress after the wait and one more read is noted nothing yet: answered when it closes later, the room told once", async () => {
    const r = await asking({ status: "done", afterMs: 400 }, { settleMs: 40 });
    expect([r.ended, r.row]).toEqual(["answered", { status: "answered", noted: true }]);
    expect(r.reads.filter((s) => s === "in_progress").length).toBeGreaterThan(9);
    expect(r.said).toEqual(["@lan Answer for số điện thoại của 3 khách gần nhất?"]);
  });

  it("a task the run never lets go is late at the deadline, never failed: the room keeps its answer and hears no late words", async () => {
    // One round after the comment: read every 5 ms for 20 ms (5 reads), then once more; the waits use up the deadline.
    const r = await asking({ status: "done", afterMs: 1e9 }, { settleMs: 20, deadlineMs: 2 });
    expect([r.ended, r.row, r.reads]).toEqual(["late", { status: "late", noted: false }, Array(6).fill("in_progress")]);
    expect(r.said).toEqual(["@lan Answer for số điện thoại của 3 khách gần nhất?"]);
  });
});

describe("one run for one ask", () => {
  it("the bridge claims an ask once, by the sync secret: the asker's own unused ask, never again, never a made-up one", async () => {
    await db.pool.query("INSERT INTO paperclip.asks (issue_id, identifier, login, agent_id, agent, room, message_id) VALUES ('claim-1', 'SIS-9', 'lan', 'agent-sales', 'SALES agent', 'nhom-le', 'm-9')");
    const app = new Hono();
    createPaperclipBlock({ env: ENV, log: () => {} }).mount(app, blockHost(db.pool));
    const claim = async (body: object, secret: string | null = SECRET) =>
      (await app.request(`http://os${ASK_CLAIM_PATH}`, { method: "POST", headers: { "content-type": "application/json", ...(secret ? { "x-paperclip-sync-secret": secret } : {}) }, body: JSON.stringify(body) })).status;
    expect(await claim({ issue_id: "claim-1", ten_dang_nhap: "lan" }, null)).toBe(401);
    expect(await claim({ issue_id: "claim-1", ten_dang_nhap: "lan" }, "t".repeat(40))).toBe(401);
    expect(await claim({ issue_id: "claim-1", ten_dang_nhap: "minh" })).toBe(409);
    // No row (yet): 404, which the bridge asks again for a few seconds; a used one is 409 for good.
    expect(await claim({ issue_id: "claim-404", ten_dang_nhap: "lan" })).toBe(404);
    expect(await claim({ issue_id: "claim-1", ten_dang_nhap: "lan" })).toBe(200);
    expect(await claim({ issue_id: "claim-1", ten_dang_nhap: "lan" })).toBe(409);
    expect((await db.pool.query("SELECT claimed_at IS NOT NULL AS claimed FROM paperclip.asks WHERE issue_id = 'claim-1'")).rows).toEqual([{ claimed: true }]);
    await db.pool.query("DELETE FROM paperclip.asks WHERE issue_id = 'claim-1'");
  });
});

describe("costs group by login", () => {
  it("each person's questions add up under their login, whichever agent answered; the CEO reads it, staff may not", async () => {
    const rows = await usageByLogin(db.pool, 30);
    expect(rows.map((r) => [r.login, r.agents, r.asks, r.answered, r.inputTokens, r.outputTokens, r.costCents])).toEqual([
      ["minh", ["MARKETING agent"], 1, 1, 5000, 400, 9.5], ["lan", ["SALES agent"], 1, 1, 1200, 80, 3.25],
    ]);
    const app = new Hono();
    app.use("/api/*", requireSession(db.pool) as never);
    createPaperclipBlock({ env: ENV, log: () => {} }).mount(app, blockHost(db.pool));
    const [ceo, lan] = [await person(db.pool, "boss", "CEO"), await person(db.pool, "lan", "SALES")];
    const res = await app.request("http://os/api/b/paperclip/usage?days=7", { headers: { cookie: ceo.cookie } });
    expect([res.status, ((await res.json()) as { data: { people: Array<{ login: string }> } }).data.people.map((p) => p.login)]).toEqual([200, ["minh", "lan"]]);
    expect((await app.request("http://os/api/b/paperclip/usage", { headers: { cookie: lan.cookie } })).status).toBe(403);
  });
});

// What the agent is given of a room question is the guard's words alone. A toy guard here; a host tests its own.
// No ledger (pool: null).
describe("the guard: the agent is given the guard's words, the room gets the real ones back", () => {
  const NAME = "Khúc Tường Vi", PHONE = "2025550131", SAID = `@agent đơn của ${NAME} ${PHONE} giao chưa?`;
  const toy = async (text: string) => ({
    text: text.replace(NAME, "[ROOM_CUSTOMER_1]").replace(PHONE, "[ROOM_PHONE_1]"),
    reveal: (said: string) => said.replace("[ROOM_CUSTOMER_1]", NAME).replace("[ROOM_PHONE_1]", PHONE),
  });
  const run = async (deps: Partial<ConstructorParameters<typeof ChatAsk>[2]> = {}) => {
    const pcs = paperclip();
    const posts: Parameters<ChatPost>[0][] = [];
    const ask = new ChatAsk(pcs.pc, settings, { post: async (x) => void posts.push(x), guard: toy, pool: null, wait: async () => {}, pollMs: 1, log: () => {}, answersInRoom: () => true, ...deps });
    const asked = await ask.ask(user("lan", "SALES"), { id: `msg-guard-${++seq}`, room: "ban-hang", text: SAID });
    await asked?.answered;
    return { pcs, posts, asked };
  };
  const prompt = (made: { body: { title: string; description: string } }) => promptFor({ identifier: "SIS-1", title: made.body.title, description: made.body.description }, "run-1", "lan");

  it("the task's title and description, and the prompt made from them, carry no name and no phone", async () => {
    const { pcs } = await run();
    const made = pcs.made[0]!;
    for (const text of [made.body.title, made.body.description, prompt(made), JSON.stringify(made.body)]) {
      expect(text).not.toContain("Tường Vi");
      expect(text).not.toContain("5550131");
    }
    expect(made.body.title).toContain("[ROOM_CUSTOMER_1]");
    expect(made.body.description).toContain("[ROOM_PHONE_1]");
    // The stamp signs the guarded words: a task whose words change after is no one's ask.
    expect(readStamp(SECRET, made.body.description)).toMatchObject({ text: askText(made.body.title, made.body.description) });
  });

  it("the real name comes back only in the answer posted to the room", async () => {
    const { posts } = await run();
    expect(posts.map((p) => p.text).slice(0, 1).join("")).not.toContain("Tường Vi"); // "is on it": no words of the question
    expect(posts.at(-1)!.text).toBe(`@lan Answer for đơn của ${NAME} ${PHONE} giao chưa?`);
  });

  it("an answer kept in the private task is not unmasked: the room hears only where it is", async () => {
    const { posts } = await run({ answersInRoom: () => false });
    expect(posts.map((p) => p.text).join("\n")).not.toMatch(/Tường Vi|5550131/);
    expect(posts.at(-1)!.text).toMatch(/private task SIS-/);
  });

  it("a guard that fails makes no task: the room hears the question could not reach an agent, and the text is not in it", async () => {
    const { pcs, posts, asked } = await run({ guard: async () => { throw new Error("no customer book"); } });
    expect([asked, pcs.made, pcs.calls]).toEqual([null, [], []]);
    expect(posts.at(-1)!.text).toBe("@lan your question could not reach an agent (no customer book).");
  });

  it("the guard is asked only of a question that may run: a closed role's words never reach it", async () => {
    const seen: string[] = [];
    const { pcs, asked } = await run({ opensTo: () => false, guard: async (t) => { seen.push(t); return toy(t); } });
    expect([asked, seen, pcs.made]).toEqual([null, [], []]);
  });

  it("a block built without a guard is refused: leaving the hook out cannot send a question raw", () => {
    expect(() => new ChatAsk(paperclip().pc, settings, { post: async () => undefined, pool: null } as never)).toThrow(/needs a guard/);
  });
});
