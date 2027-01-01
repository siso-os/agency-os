// The Paperclip block without Paperclip: a fake of Paperclip's HTTP API (the routes the block calls, as the pinned
// image answers them) and a fake T3 CLI. No Postgres, no network, no Docker. The live proof on the base's box is
// paperclip/proof/ (the six steps, each with its request and what came back).
import type { BlockHost, BlockUser } from "@siso-blocks/host";
import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { Paperclip, cookieHeader, passwordFor, tokenOf } from "../src/api.ts";
import { BRIDGE_BILLER, formatCents4, parseT3, priceTranscript, priceTranscriptScaled, runBridge, t3Argv, transcriptDir, type T3Runner } from "../src/bridge.ts";
import { dayRange, lastDays, minorOf, usageDays, type AgentModelRow } from "../src/costs.ts";
import { plan, emailOf, bridgeAdapterConfig, PeopleSync, SYNC_USERNAME, type HostPerson, type Member, type Agent } from "../src/people.ts";
import { createPaperclipBlock, BRIDGE_PATH, ENTER_PATH } from "../src/server.ts";
import { paperclipSettings, parseRoleMap, paperclipRole, type BridgeSettings, type PaperclipSettings } from "../src/settings.ts";

const SECRET = "s".repeat(40);
// A host that names itself: these tests were written for one whose accounts say team.example.com and whose gate says x-demo-user
// (SSO_ID_PREFIX=demo). The neutral defaults, with neither set, are asserted in "reads the defaults a host gets".
const ENV = { PAPERCLIP_PUBLIC_URL: "https://pc.test", PAPERCLIP_SYNC_SECRET: SECRET, PAPERCLIP_URL: "http://paperclip.test:3100", PAPERCLIP_EMAIL_DOMAIN: "team.example.com", SSO_ID_PREFIX: "demo" };
const settings = (extra: Record<string, string> = {}) => paperclipSettings({}, { ...ENV, ...extra }) as PaperclipSettings;

const BRIDGE: BridgeSettings = { t3: ["/bin/node", "/t3/bin.mjs"], baseDir: "/t3/state", project: "/box/bridge", provider: "claudeAgent", model: "claude-haiku-5-5", timeoutS: 60, transcripts: "" };

describe("settings", () => {
  it("is off until Paperclip's public URL and the sync secret are set, and refuses a short secret", () => {
    expect(paperclipSettings({}, {})).toBeNull();
    expect(paperclipSettings({}, { PAPERCLIP_PUBLIC_URL: "https://pc.test" })).toBeNull();
    expect(() => paperclipSettings({}, { ...ENV, PAPERCLIP_SYNC_SECRET: "short" })).toThrow(/32 or more/);
    expect(() => paperclipSettings({}, { ...ENV, PAPERCLIP_PUBLIC_URL: "https://pc.test/app" })).toThrow(/must be an origin/);
  });

  it("reads the defaults a host gets: the role map, the company name, the gate's header", () => {
    const s = settings({ SPEND_HOST_NAME: "Acme" });
    expect(s.roleMap).toEqual({ CEO: "owner", BOT: null, "*": "operator" });
    expect(s.companyName).toBe("Acme");
    expect(s.gateUserHeader).toBe("x-demo-user"); // ENV names the host's prefix
    // with nothing named: no host's words at all
    const bare = paperclipSettings({}, { PAPERCLIP_PUBLIC_URL: "https://pc.test", PAPERCLIP_SYNC_SECRET: SECRET }) as PaperclipSettings;
    expect(bare.gateUserHeader).toBe("x-blocks-user");
    expect(bare.emailDomain).toBe("example.invalid");
    expect(bare.companyName).toBe("Agency OS");
    expect(settings({ SSO_ID_PREFIX: "Acme-1" }).gateUserHeader).toBe("x-acme1-user");
    expect(s.bridge).toBeNull();
  });

  it("checks the bridge's T3 side at mount: an absolute project, a time limit Paperclip waits for, provider with model", () => {
    const on = { PAPERCLIP_BRIDGE_T3: "/bin/node /t3/bin.mjs", PAPERCLIP_BRIDGE_PROJECT: "/box/bridge" };
    expect(settings(on).bridge).toMatchObject({ t3: ["/bin/node", "/t3/bin.mjs"], project: "/box/bridge", timeoutS: 240 });
    expect(() => settings({ ...on, PAPERCLIP_BRIDGE_PROJECT: "." })).toThrow(/absolute path/);
    expect(() => settings({ ...on, PAPERCLIP_BRIDGE_TIMEOUT_S: "300" })).toThrow(/10 to 280/);
    expect(() => settings({ ...on, PAPERCLIP_BRIDGE_PROVIDER: "claudeAgent" })).toThrow(/together/);
  });

  it("maps host roles to Paperclip's four, and refuses one it does not have", () => {
    const map = parseRoleMap("CEO:owner,SUPPORT:operator,BOT:,*:viewer");
    expect(paperclipRole(map, ["CEO"])).toBe("owner");
    expect(paperclipRole(map, ["SUPPORT"])).toBe("operator");
    expect(paperclipRole(map, ["BOT"])).toBeNull();
    expect(paperclipRole(map, ["SALES"])).toBe("viewer");
    expect(() => parseRoleMap("CEO:god")).toThrow(/owner, admin, operator, viewer/);
  });
});

describe("the people sync's plan", () => {
  const s = settings();
  const p = (id: string, username: string, role: string, active = true): HostPerson => ({ id, username, name: username, roles: [role], active });
  const m = (id: string, username: string, role: string | null): Member => ({ id, email: emailOf(username, "team.example.com"), role, status: "active" });
  const a = (id: string, sisoUserId: string | null, status = "idle"): Agent => ({ id, name: `${id} agent`, status, sisoUserId });

  it("invites the host's people with their mapped role and gives each one agent; a bot and the sync's own account get nothing", () => {
    const steps = plan([p("1", "nilo", "CEO"), p("2", "staff", "SUPPORT"), p("3", "robot", "BOT"), p("4", SYNC_USERNAME, "CEO")], [], [], s);
    expect(steps.map((x) => [x.kind, "person" in x ? x.person.username : "", "role" in x ? x.role : ""])).toEqual([
      ["invite", "nilo", "owner"], ["make_agent", "nilo", ""], ["invite", "staff", "operator"], ["make_agent", "staff", ""],
    ]);
  });

  it("changes a role that drifted, keeps what is right, and runs nothing a second time", () => {
    const people = [p("1", "nilo", "CEO"), p("2", "staff", "SUPPORT")];
    expect(plan(people, [m("m1", "nilo", "owner"), m("m2", "staff", "owner")], [a("g1", "1"), a("g2", "2")], s).map((x) => x.kind)).toEqual(["set_role"]);
    expect(plan(people, [m("m1", "nilo", "owner"), m("m2", "staff", "operator")], [a("g1", "1"), a("g2", "2")], s)).toEqual([]);
  });

  it("someone gone from the host is archived and their agent paused; a hand-made member on another domain is left alone", () => {
    const steps = plan(
      [p("1", "nilo", "CEO"), p("2", "staff", "SUPPORT", false)],
      [m("m1", "nilo", "owner"), m("m2", "staff", "operator"), { id: "m3", email: "friend@example.com", role: "viewer", status: "active" }, m("m0", SYNC_USERNAME, "owner")],
      [a("g1", "1"), a("g2", "2"), a("g9", null)],
      s,
    );
    expect(steps.map((x) => [x.kind, "member" in x ? x.member.id : "agent" in x ? x.agent.id : ""])).toEqual([["archive", "m2"], ["pause_agent", "g2"]]);
  });

  it("an existing agent whose budget stops it on unpriced runs is set to allow them; one already allowed is left alone", () => {
    const people = [p("1", "nilo", "CEO"), p("2", "staff", "SUPPORT")];
    const members = [m("m1", "nilo", "owner"), m("m2", "staff", "operator")];
    const steps = plan(people, members, [{ ...a("g1", "1"), unpriced: "block" }, { ...a("g2", "2"), unpriced: "allow" }], s);
    expect(steps.map((x) => [x.kind, "agent" in x ? x.agent.id : ""])).toEqual([["allow_unpriced", "g1"]]);
    expect(plan(people, members, [{ ...a("g1", "1"), unpriced: null }, a("g2", "2")], s)).toEqual([]);
  });

  // The box, 15 Nov: every bridge run leaves Paperclip's own "unpriced" ledger row (the http adapter returns no usage), so
  // under Paperclip's default budget policy each person's agent hard-stopped after its first run.
  it("a sync run: a new agent gets the bridge, its key and a budget that allows unpriced runs; an old one is fixed", async () => {
    const calls: Array<{ method: string; path: string; body: any }> = [];
    const reply = (status: number, data: unknown) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", "set-cookie": "s=1; Path=/" } });
    const fetchImpl = async (url: string, init: RequestInit) => {
      const path = new URL(url).pathname;
      const method = init.method ?? "GET";
      const body = init.body ? JSON.parse(String(init.body)) : null;
      calls.push({ method, path, body });
      if (path === "/api/auth/sign-in/email") return reply(200, { user: { id: `u-${body.email}` } });
      if (path === "/api/bootstrap/claim") return reply(409, {});
      if (path === "/api/board-api-keys") return reply(201, { token: "pcp_board_x" });
      if (path === "/api/companies" && method === "GET") return reply(200, [{ id: "co-1", name: "Demo" }]);
      if (path === "/api/companies/co-1/members") return reply(200, [{ id: "m1", user: { email: "nilo@team.example.com" }, membershipRole: "owner", status: "active" }, { id: "m2", user: { email: "staff@team.example.com" }, membershipRole: "operator", status: "active" }]);
      if (path === "/api/companies/co-1/agents" && method === "GET") return reply(200, [{ id: "g2", name: "staff agent", status: "paused", metadata: { sisoUserId: "2" } }]);
      if (path === "/api/companies/co-1/budgets/overview") return reply(200, { policies: [{ scopeType: "agent", scopeId: "g2", unpricedUsagePolicy: "block" }] });
      if (path === "/api/companies/co-1/agents" && method === "POST") return reply(201, { id: "g1" });
      if (path === "/api/agents/g1/keys") return reply(201, { token: "pcp_agent_g1" });
      if (/^\/api\/agents\/g[12](\/budgets)?$/.test(path) && method === "PATCH") return reply(200, { id: path.split("/")[3] });
      if (path === "/api/companies/co-1/budgets/policies") return reply(200, {});
      return reply(404, { error: "Not found" });
    };
    const sync = new PeopleSync(new Paperclip("http://paperclip.test:3100", "https://pc.test", fetchImpl), settings({ PAPERCLIP_AGENT_BUDGET_CENTS: "100", PAPERCLIP_COMPANY_NAME: "Demo" }));
    const report = await sync.run([p("1", "nilo", "CEO"), p("2", "staff", "SUPPORT")]);
    // staff's agent, made before the sync signed its agents and with no budget, gets its mark and the budget (which allows unpriced runs).
    expect(report.steps.map((x) => [x.kind, x.who, x.ok, x.detail])).toEqual([["make_agent", "nilo", true, "g1"], ["fix_agent", "staff", true, "mark, budget"]]);
    const policies = calls.filter((c) => c.path === "/api/companies/co-1/budgets/policies").map((c) => c.body);
    expect(policies).toEqual([{ scopeType: "agent", scopeId: "g1", unpricedUsagePolicy: "allow" }, { scopeType: "agent", scopeId: "g2", unpricedUsagePolicy: "allow" }]);
    const made = calls.find((c) => c.method === "POST" && c.path === "/api/companies/co-1/agents")!.body;
    expect(made).toMatchObject({ adapterType: "http", budgetMonthlyCents: 100, runtimeConfig: { heartbeat: { enabled: false } } });
  });

  it("a dry run changes nothing, even when the company does not exist yet: it says the company would be made", async () => {
    const calls: Array<{ method: string; path: string }> = [];
    const reply = (status: number, data: unknown) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", "set-cookie": "s=1; Path=/" } });
    const fetchImpl = async (url: string, init: RequestInit) => {
      const path = new URL(url).pathname;
      const method = init.method ?? "GET";
      calls.push({ method, path });
      if (path === "/api/auth/sign-in/email") return reply(200, { user: { id: "u-sync" } });
      if (path === "/api/bootstrap/claim") return reply(409, {});
      if (path === "/api/board-api-keys") return reply(201, { token: "pcp_board_x" });
      if (path === "/api/companies" && method === "GET") return reply(200, []); // the sync account belongs to no company
      if (path === "/api/companies" && method === "POST") return reply(201, { id: "co-new" });
      return reply(404, { error: "Not found" });
    };
    const sync = new PeopleSync(new Paperclip("http://paperclip.test:3100", "https://pc.test", fetchImpl), settings({ PAPERCLIP_COMPANY_NAME: "Harbour Co" }));
    const report = await sync.run([p("1", "nilo", "CEO"), p("2", "staff", "SUPPORT")], { dry: true });
    expect(calls.filter((c) => c.path.startsWith("/api/companies") && c.method !== "GET")).toEqual([]);
    expect(report.company).toEqual({ id: null, name: "Harbour Co", made: false, wouldMake: true });
    expect(report.steps.map((x) => [x.kind, x.who])).toEqual([["invite", "nilo"], ["make_agent", "nilo"], ["invite", "staff"], ["make_agent", "staff"]]);
    expect([report.members, report.agents]).toEqual([[], []]);
  });

  it("a pilot syncs only the named people", () => {
    const steps = plan([p("1", "nilo", "CEO"), p("2", "staff", "SUPPORT"), p("5", "other", "SALES")], [], [], { ...s, syncUsers: ["nilo", "staff"] });
    expect(steps.filter((x) => x.kind === "invite").map((x) => ("person" in x ? x.person.username : ""))).toEqual(["nilo", "staff"]);
  });

  it("an agent's adapter calls the bridge with its own key and gives up after the bridge does", () => {
    expect(bridgeAdapterConfig({ bridgeUrl: "http://host:8861/paperclip/bridge/run", bridge: BRIDGE }, "pcp_agent_x")).toEqual({
      url: "http://host:8861/paperclip/bridge/run", method: "POST", timeoutMs: 75_000,
      payloadTemplate: { via: "paperclip-bridge" }, headers: { authorization: "Bearer pcp_agent_x" },
    });
  });
});

describe("the cost feed", () => {
  const row = (over: Partial<AgentModelRow>): AgentModelRow => ({
    agentId: "a1", agentName: "staff agent", provider: "anthropic", biller: "anthropic", billingType: "metered_api", model: "claude-haiku-5-5",
    eventCount: 2, costCents: 12, costCentsExact: "12.5", inputTokens: 100, cachedInputTokens: 50, outputTokens: 20, ...over,
  });

  it("one usage day per agent and model, billed only for metered money, credits and overage", () => {
    const { rows, skipped } = usageDays("2026-11-15", [row({}), row({ billingType: "subscription_included", model: "claude-opus-5-5", costCentsExact: "0.4" })], "Demo");
    expect(skipped).toEqual([]);
    expect(rows.map((r) => [r.source, r.source_id, r.key, r.value_minor, r.billed, r.requests, r.client])).toEqual([
      ["paperclip", "2026-11-15|a1|anthropic|anthropic|metered_api|claude-haiku-5-5", "paperclip:staff agent", "13", "true", "2", "Demo"],
      ["paperclip", "2026-11-15|a1|anthropic|anthropic|subscription_included|claude-opus-5-5", "paperclip:staff agent", "0", "false", "2", "Demo"],
    ]);
  });

  it("never counts twice: the bridge's runs (token-ledger has them) and a proof's synthetic costs stay out", () => {
    const { rows, skipped } = usageDays("2026-11-15", [row({ biller: BRIDGE_BILLER }), row({ provider: "blocks-proof" }), row({ eventCount: 0 }), row({ provider: "siso-proof" })], "");
    expect(rows).toEqual([]);
    expect(skipped.map((x) => x.why)).toEqual([expect.stringMatching(/token-ledger/), "a proof's synthetic cost", "no events", "a proof's synthetic cost"]);
  });

  it("rounds Paperclip's exact cents half up", () => {
    expect([minorOf(row({ costCentsExact: "0.49" })), minorOf(row({ costCentsExact: "0.5" })), minorOf(row({ costCentsExact: undefined, costCents: 7 }))]).toEqual(["0", "1", "7"]);
  });

  it("a day is the zone's day, across the clocks changing", () => {
    expect(dayRange("2026-07-01", "Europe/London")).toEqual({ from: "2026-06-30T23:00:00.000Z", to: "2026-07-01T22:59:59.999Z" });
    expect(dayRange("2026-10-25", "Europe/London")).toEqual({ from: "2026-10-24T23:00:00.000Z", to: "2026-10-25T23:59:59.999Z" });
    expect(lastDays(3, "UTC", new Date("2026-11-15T10:00:00Z"))).toEqual(["2026-11-13", "2026-11-14", "2026-11-15"]);
  });
});

describe("pricing a run from its transcript", () => {
  const line = (id: string, usage: Record<string, unknown>, model = "claude-haiku-5-5") => JSON.stringify({ type: "assistant", requestId: `r-${id}`, message: { id, model, usage } });

  it("counts each message once at the list price, telling 5-minute from 1-hour cache writes", () => {
    const u = { input_tokens: 1_000_000, output_tokens: 1_000_000, cache_read_input_tokens: 1_000_000, cache_creation_input_tokens: 2_000_000, cache_creation: { ephemeral_1h_input_tokens: 1_000_000 } };
    const cost = priceTranscript([line("m1", u), line("m1", u), "not json", JSON.stringify({ type: "user" })]);
    // haiku-5: 0.1 input + 0.125 (5 min) + 0.2 (1 h) + 0.01 read + 0.5 output = $0.935
    expect(cost).toEqual({ model: "claude-haiku-5-5", input: 1_000_000, cacheRead: 1_000_000, cacheWrite: 2_000_000, output: 1_000_000, cents: 93.5, priced: true });
  });

  it("an unknown model is unpriced, never guessed", () => {
    expect(priceTranscript([line("m1", { input_tokens: 10 }, "mystery-1")])).toMatchObject({ cents: 0, priced: false });
  });

  it("finds the transcript folder Claude names after the project's path", () => {
    expect(transcriptDir("/seat/projects", "/srv/x/My_Workspace/_data/box/bridge")).toBe("/seat/projects/-srv-x-My-Workspace--data-box-bridge");
  });

  it("formats exact scaled integer micro-cents to 4 decimal places without float toFixed drift", () => {
    const halfUp = priceTranscriptScaled([line("m1", { input_tokens: 5 }, "claude-haiku-5-5")]);
    expect(halfUp.centsScaled).toBe(1n);
    expect(formatCents4(halfUp.centsScaled)).toBe("0.0001");
    expect(halfUp.cost.cents).toBe(0.0001);

    const exact = priceTranscriptScaled([line("m2", { input_tokens: 1_000_000, output_tokens: 1_000_000, cache_read_input_tokens: 1_000_000, cache_creation_input_tokens: 2_000_000, cache_creation: { ephemeral_1h_input_tokens: 1_000_000 } }, "claude-haiku-5-5")]);
    expect(exact.centsScaled).toBe(935_000n);
    expect(formatCents4(exact.centsScaled)).toBe("93.5000");

    // 1005 * $0.0001/token edge: 3 input + 1 output on haiku-5 = 300 + 500 = 800 milli -> 1 scaled unit
    const combo = priceTranscriptScaled([line("m3", { input_tokens: 3, output_tokens: 1 }, "claude-haiku-5-5")]);
    expect(formatCents4(combo.centsScaled)).toBe("0.0001");
    expect(formatCents4(0n)).toBe("0.0000");
    expect(formatCents4(123456n)).toBe("12.3456");

    // Unpriced model stays exactly zero
    const unknown = priceTranscriptScaled([line("m4", { input_tokens: 10 }, "mystery-1")]);
    expect(unknown.centsScaled).toBe(0n);
    expect(formatCents4(unknown.centsScaled)).toBe("0.0000");
  });
});

// ------------------------------------------------------------------ a fake Paperclip
type Call = { method: string; path: string; headers: Record<string, string>; body: any };

function fakePaperclip(opts: { issueStatus?: string } = {}) {
  const calls: Call[] = [];
  const agents: Record<string, { id: string; companyId: string }> = { "pcp_agent_good": { id: "agent-1", companyId: "co-1" } };
  const issue = { id: "iss-1", identifier: "SIS-1", title: "Say hello", description: "One line, please.", status: opts.issueStatus ?? "todo" };
  const reply = (status: number, data: unknown, headers: Record<string, string> = {}) => new Response(data === null ? null : JSON.stringify(data), { status, headers: { "content-type": "application/json", ...headers } });
  const fetchImpl = async (url: string, init: RequestInit) => {
    const u = new URL(url);
    const headers = Object.fromEntries(Object.entries((init.headers ?? {}) as Record<string, string>).map(([k, v]) => [k.toLowerCase(), v]));
    const body = init.body ? JSON.parse(String(init.body)) : null;
    const method = init.method ?? "GET";
    calls.push({ method, path: u.pathname, headers, body });
    const bearer = headers.authorization?.replace(/^Bearer /, "");
    if (method === "GET" && u.pathname === "/api/agents/me") return bearer && agents[bearer] ? reply(200, agents[bearer]) : reply(401, { error: "Unauthorized" });
    if (u.pathname === "/api/auth/sign-in/email") {
      if (body.email === "staff@team.example.com" && body.password === passwordFor(SECRET, "staff"))
        return new Response(JSON.stringify({ user: { id: "u-staff" } }), { status: 200, headers: { "set-cookie": "__Secure-paperclip-default.session_token=abc; Path=/; HttpOnly; Secure; SameSite=Lax" } });
      return reply(401, { message: "Invalid email or password" });
    }
    if (!bearer || !agents[bearer]) return reply(401, { error: "Unauthorized" });
    if (method === "GET" && u.pathname === "/api/issues/iss-1") return reply(200, issue);
    if (method === "POST" && u.pathname === "/api/issues/iss-1/checkout") return reply(200, { ...issue, status: "in_progress" });
    if (method === "POST" && u.pathname === "/api/issues/iss-1/comments") return reply(201, { id: "c-1" });
    if (method === "PATCH" && u.pathname === "/api/issues/iss-1") return reply(200, { ...issue, status: body.status });
    if (method === "POST" && u.pathname === "/api/issues/iss-1/release") return reply(200, issue);
    if (method === "POST" && u.pathname === "/api/companies/co-1/cost-events") return reply(201, { id: "ce-1" });
    return reply(404, { error: "Not found" });
  };
  return { calls, fetchImpl, pc: new Paperclip("http://paperclip.test:3100", "https://pc.test", fetchImpl) };
}

const t3Answer = (out: Partial<{ code: number; stdout: string; timedOut: boolean }>) => {
  const runs: Array<{ argv: string[]; input: string }> = [];
  const t3: T3Runner = async (argv, input) => {
    runs.push({ argv, input });
    return { code: out.code ?? 0, stdout: out.stdout ?? "", stderr: "", timedOut: out.timedOut ?? false };
  };
  return { runs, t3 };
};
const DONE = JSON.stringify({ threadId: "th-1", runId: "r", status: "completed", reply: "Hello from T3.", error: null });

/** Paperclip's http adapter's call: the run, and the task as Paperclip read it from its own database (paperclipWake). */
const invoke = (status = "todo", runId = "run-1") => ({
  agentId: "agent-1", runId,
  context: { issueId: "iss-1", wakeReason: "issue_assigned", paperclipWake: { issue: { id: "iss-1", identifier: "SIS-1", title: "Say hello", description: "One line, please.", descriptionTruncated: false, status } } },
});

describe("the bridge", () => {
  const payload = invoke();

  it("refuses a call without the run's own agent key", async () => {
    const { pc } = fakePaperclip();
    const { runs, t3 } = t3Answer({ stdout: DONE });
    expect((await runBridge(pc, BRIDGE, undefined, payload, { t3, log: () => {} })).status).toBe(401);
    expect((await runBridge(pc, BRIDGE, "Bearer nope", payload, { t3, log: () => {} })).status).toBe(401);
    expect((await runBridge(pc, BRIDGE, "Bearer pcp_agent_good", { ...payload, agentId: "agent-2" }, { t3, log: () => {} })).status).toBe(403);
    expect(runs).toEqual([]);
  });

  it("nothing runs without a task", async () => {
    const { pc, calls } = fakePaperclip();
    const { runs, t3 } = t3Answer({ stdout: DONE });
    const out = await runBridge(pc, BRIDGE, "Bearer pcp_agent_good", { agentId: "agent-1", runId: "run-0", context: { wakeReason: "heartbeat" } }, { t3, log: () => {} });
    expect(out).toEqual({ status: 200, body: { skipped: "no task: nothing runs without one" } });
    expect(runs).toEqual([]);
    expect(calls.map((c) => c.path)).toEqual(["/api/agents/me"]);
  });

  it("a task: checked out, one T3 thread, the reply posted, the task closed, every call under the run's id", async () => {
    const { pc, calls } = fakePaperclip();
    const { runs, t3 } = t3Answer({ stdout: `starting\n${DONE}\n` });
    const out = await runBridge(pc, BRIDGE, "Bearer pcp_agent_good", payload, { t3, log: () => {} });
    expect(out).toEqual({ status: 200, body: { ok: true, issueId: "iss-1", threadId: "th-1", costCents: null } });
    expect(runs).toHaveLength(1);
    expect(runs[0]!.argv).toEqual(["/bin/node", "/t3/bin.mjs", "thread", "start", "--base-dir", "/t3/state", "--wait", "--json", "--provider", "claudeAgent", "--model", "claude-haiku-5-5", "--title", "Paperclip SIS-1 Say hello", "/box/bridge", "-"]);
    expect(runs[0]!.input).toContain("One line, please.");
    expect(runs[0]!.input).toContain("(Paperclip run run-1)");
    const writes = calls.filter((c) => c.method !== "GET");
    expect(writes.map((c) => `${c.method} ${c.path}`)).toEqual(["POST /api/issues/iss-1/checkout", "POST /api/issues/iss-1/comments", "PATCH /api/issues/iss-1"]);
    expect(writes.every((c) => c.headers["x-paperclip-run-id"] === "run-1" && c.headers.origin === "https://pc.test")).toBe(true);
    expect(writes[1]!.body).toEqual({ body: "Hello from T3." });
    expect(writes[2]!.body).toEqual({ status: "done" });
  });

  it("a run that does not finish says why on the task, gives the task back and answers 502", async () => {
    const { pc, calls } = fakePaperclip();
    const { t3 } = t3Answer({ code: null as never, stdout: "", timedOut: true });
    const out = await runBridge(pc, BRIDGE, "Bearer pcp_agent_good", payload, { t3, log: () => {} });
    expect(out.status).toBe(502);
    const writes = calls.filter((c) => c.method !== "GET").map((c) => `${c.method} ${c.path}`);
    expect(writes).toEqual(["POST /api/issues/iss-1/checkout", "POST /api/issues/iss-1/comments", "POST /api/issues/iss-1/release"]);
    expect(calls.find((c) => c.path.endsWith("/comments"))!.body.body).toMatch(/timed out after 60 s/);
  });

  it("a closed task is left alone", async () => {
    const { pc } = fakePaperclip({ issueStatus: "done" });
    const { runs, t3 } = t3Answer({ stdout: DONE });
    expect(await runBridge(pc, BRIDGE, "Bearer pcp_agent_good", invoke("done"), { t3, log: () => {} })).toEqual({ status: 200, body: { skipped: "the task is done" } });
    expect(runs).toEqual([]);
  });

  it("reads T3's JSON answer from the last line that is one", () => {
    expect(parseT3(`noise\n${DONE}`)).toEqual({ threadId: "th-1", status: "completed", reply: "Hello from T3.", error: null });
    expect(parseT3("nothing")).toBeNull();
    expect(t3Argv({ ...BRIDGE, baseDir: "", provider: "", model: "" }, "x".repeat(100)).slice(2)).toEqual(["thread", "start", "--wait", "--json", "--title", "x".repeat(80), "/box/bridge", "-"]);
  });
});

describe("the small helpers", () => {
  it("passwords are derived, never stored, and differ per person", () => {
    expect(passwordFor(SECRET, "staff")).toBe(passwordFor(SECRET, "staff"));
    expect(passwordFor(SECRET, "staff")).not.toBe(passwordFor(SECRET, "nilo"));
    expect(passwordFor(SECRET, "staff")).toMatch(/^pc-[A-Za-z0-9_-]{40}$/);
  });
  it("cookies and keys in Paperclip's shapes", () => {
    expect(cookieHeader(["a=1; Path=/; HttpOnly", "b=; Max-Age=0", "c=3"])).toBe("a=1; c=3");
    expect(tokenOf({ token: "pcp_board_x" })).toBe("pcp_board_x");
    expect(tokenOf({ key: { plaintext: "pcp_agent_y" } })).toBe("pcp_agent_y");
    expect(() => tokenOf({})).toThrow(/holds no key/);
  });
  // The box, 15 Nov: the sync signed in, the cost import signed in seconds later and got Better Auth's 429, read it as
  // "no such account", tried to sign up and answered 502.
  it("a rate-limited sign-in waits as Paperclip says and tries again; it never signs up for a 429", async () => {
    const paths: string[] = [];
    const waits: number[] = [];
    let limited = 2;
    const fetchImpl = async (url: string) => {
      const path = new URL(url).pathname;
      paths.push(path);
      if (path === "/api/auth/sign-in/email" && limited-- > 0) return new Response(null, { status: 429, headers: { "x-retry-after": "4" } });
      if (path === "/api/auth/sign-in/email")
        return new Response(JSON.stringify({ user: { id: "u-sync" } }), { status: 200, headers: { "set-cookie": "s=1; Path=/" } });
      return new Response(null, { status: 500 });
    };
    const pc = new Paperclip("http://paperclip.test:3100", "https://pc.test", fetchImpl, async (ms) => void waits.push(ms));
    expect(await pc.session("paperclip-sync@team.example.com", "pw", "People sync")).toEqual({ cookie: "s=1", userId: "u-sync", made: false });
    expect(waits).toEqual([4000, 4000]);
    expect(paths).toEqual(Array(3).fill("/api/auth/sign-in/email"));

    limited = 9;
    paths.length = 0;
    await expect(pc.session("paperclip-sync@team.example.com", "pw", "People sync")).rejects.toThrow(/answered 429/);
    expect(paths).toEqual(Array(3).fill("/api/auth/sign-in/email"));

    // The one-click enter signs in the same way: a person who opens Paperclip right after a sync is not told "no account".
    limited = 1;
    waits.length = 0;
    expect((await pc.signIn("staff@team.example.com", "pw")).status).toBe(200);
    expect(waits).toEqual([4000]);
  });
});

// ------------------------------------------------------------------ the block on a host
describe("the block on a host", () => {
  const CEO: BlockUser = { id: "1", username: "nilo", name: "Nilo", roles: ["CEO"] };
  const STAFF: BlockUser = { id: "2", username: "staff", name: "Staff", roles: ["SUPPORT"] };

  function bench(gate: "pass" | "signin" | "refuse", who = "staff", env: Record<string, string> = ENV) {
    const fake = fakePaperclip();
    const app = new Hono();
    const tokens = new Map([["ceo", CEO], ["staff", STAFF]]);
    app.use("/api/*", async (c, next) => {
      const user = tokens.get(c.req.header("authorization")?.replace(/^Bearer /, "") ?? "");
      if (!user) return c.json({ detail: "Not signed in" }, 401);
      c.set("user" as never, user as never);
      await next();
    });
    // The sso block's gate as forward_auth sees it.
    const gateCalls: Array<Record<string, string>> = [];
    app.get("/sso/paperclip/gate", (c) => {
      gateCalls.push({ cookie: c.req.header("cookie") ?? "", uri: c.req.header("x-forwarded-uri") ?? "" });
      if (gate === "pass") return c.body(null, 200, { "x-demo-user": encodeURIComponent(who) });
      if (gate === "signin") return c.redirect("https://host.test/b/sso/vao?app=paperclip&next=%2Fpaperclip%2Fenter", 302);
      return c.body(null, 403);
    });
    const can = (u: BlockUser, cap: string) => u.roles.includes("CEO") || cap.endsWith(".read");
    const host: BlockHost = { pool: null as never, user: (c) => (c as { get(k: string): BlockUser | undefined }).get("user") ?? null, can };
    const block = createPaperclipBlock({ env, fetch: fake.fetchImpl, t3: t3Answer({ stdout: DONE }).t3, log: () => {} });
    block.mount(app, host);
    return { app, block, fake, gateCalls };
  }

  it("names itself and keeps one table, the asks ledger, in its own migrations", () => {
    const { block } = bench("pass");
    expect([block.id, block.migrationsDir]).toEqual(["paperclip", expect.stringMatching(/\/paperclip\/(src\/\.\.\/)?migrations$/)]);
  });

  it("one click in: the gate names the person, their Paperclip session comes back on Paperclip's origin", async () => {
    const { app, gateCalls } = bench("pass");
    const res = await app.request(`http://pc.test${ENTER_PATH}`, { headers: { cookie: "demo_sso_paperclip=t1" } });
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/");
    expect(res.headers.getSetCookie()).toEqual(["__Secure-paperclip-default.session_token=abc; Path=/; HttpOnly; Secure; SameSite=Lax"]);
    expect(gateCalls).toEqual([{ cookie: "demo_sso_paperclip=t1", uri: ENTER_PATH }]);
  });

  it("not signed in to the host: the gate's own sign-in step, and no Paperclip session", async () => {
    const { app, fake } = bench("signin");
    const res = await app.request(`http://pc.test${ENTER_PATH}`);
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toMatch(/^https:\/\/host\.test\/b\/sso\/vao\?app=paperclip/);
    expect(res.headers.getSetCookie()).toEqual([]);
    expect(fake.calls).toEqual([]);
  });

  it("refused by the gate, or no account made yet: 403 and no session", async () => {
    const refused = bench("refuse");
    expect((await refused.app.request(`http://pc.test${ENTER_PATH}`)).status).toBe(403);
    expect(refused.fake.calls).toEqual([]);
    const noAccount = bench("pass", "newcomer");
    const res = await noAccount.app.request(`http://pc.test${ENTER_PATH}`);
    expect(res.status).toBe(403);
    expect(res.headers.getSetCookie()).toEqual([]);
  });

  it("the people sync and the cost import are the CEO's; status is anyone's who reads", async () => {
    const { app } = bench("pass");
    const post = (path: string, who: string) => app.request(`http://box${path}`, { method: "POST", headers: { authorization: `Bearer ${who}`, "content-type": "application/json" }, body: "{}" });
    expect((await post("/api/b/paperclip/sync", "staff")).status).toBe(403);
    expect((await post("/api/b/paperclip/costs/import", "staff")).status).toBe(403);
    expect((await app.request("http://box/api/b/paperclip/status")).status).toBe(401);
    const status = await app.request("http://box/api/b/paperclip/status", { headers: { authorization: "Bearer staff" } });
    expect(status.status).toBe(200);
    expect(((await status.json()) as { data: unknown }).data).toMatchObject({ enabled: true, publicUrl: "https://pc.test", reachable: false, bridge: false });
  });

  it("off without its settings: status reports enabled: false (200), other routes say 404", async () => {
    const { app } = bench("pass", "staff", {} as Record<string, string>);
    const status = await app.request("http://box/api/b/paperclip/status", { headers: { authorization: "Bearer ceo" } });
    expect(status.status).toBe(200);
    expect(await status.json()).toEqual({ data: { enabled: false } });
    expect((await app.request("http://box/api/b/paperclip/sync", { method: "POST", headers: { authorization: "Bearer ceo" }, body: "{}" })).status).toBe(404);
    expect((await app.request(`http://box${BRIDGE_PATH}`, { method: "POST", body: "{}" })).status).toBe(404);
    expect((await app.request(`http://pc.test${ENTER_PATH}`)).status).toBe(404);
  });

  it("the bridge route takes Paperclip's call with the agent key and answers when the task is closed", async () => {
    const { app, fake } = bench("pass", "staff", { ...ENV, PAPERCLIP_BRIDGE_T3: "/bin/node /t3/bin.mjs", PAPERCLIP_BRIDGE_PROJECT: "/box/bridge" });
    const res = await app.request(`http://box${BRIDGE_PATH}`, {
      method: "POST",
      headers: { authorization: "Bearer pcp_agent_good", "content-type": "application/json" },
      body: JSON.stringify(invoke("todo", "run-9")),
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, issueId: "iss-1", code: 200 });
    expect(fake.calls.some((c) => c.method === "PATCH" && c.body?.status === "done")).toBe(true);
  });

  it("the bridge answers Paperclip's HEAD check with a 405, which lets a paused agent through verification; it runs nothing", async () => {
    const { app, fake } = bench("pass", "staff", { ...ENV, PAPERCLIP_BRIDGE_T3: "/bin/node /t3/bin.mjs", PAPERCLIP_BRIDGE_PROJECT: "/box/bridge" });
    const before = fake.calls.length;
    for (const method of ["HEAD", "GET"]) {
      const res = await app.request(`http://box${BRIDGE_PATH}`, { method });
      expect(res.status).toBe(405);
      expect(res.headers.get("allow")).toBe("POST");
    }
    expect(fake.calls.length).toBe(before);
  });
});
