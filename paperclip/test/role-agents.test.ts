// One agent per role: with PAPERCLIP_ROLE_AGENTS the people sync keeps one agent for each role named (named for it, the
// http adapter to the bridge, the role's monthly budget) with a mark the host trusts: the agent's id and its role,
// signed with the sync secret. It signs only agents it made, still on the bridge, with no mark yet; one whose mark was
// changed or whose adapter moved off the bridge is paused and made again. People stay members, staff as operators whose
// grants are replaced by the one that lets the host ask as them (never agents:create), read back; their own agents (the
// release's one per person) are paused. A stand-in Paperclip that seeds a role's grants as Paperclip 2026.1106.0 does;
// no network, no database.
import { describe, expect, it } from "vitest";
import { Paperclip } from "../src/api.ts";
import { PeopleSync, plan, type Agent, type HostPerson } from "../src/people.ts";
import { markMetadata, markOf, subjectOf } from "../src/person.ts";
import { PAPERCLIP_ROLE_GRANTS, permissionsOf } from "../src/plan.ts";
import { budgetFor, paperclipSettings, parseBudgets, type PaperclipSettings } from "../src/settings.ts";

const SECRET = "s".repeat(40);
const ROLES = "CEO,SALES,PRODUCT";
const ENV = {
  PAPERCLIP_PUBLIC_URL: "https://pc.test", PAPERCLIP_SYNC_SECRET: SECRET, PAPERCLIP_URL: "http://paperclip.test:3100",
  PAPERCLIP_COMPANY_NAME: "Acme", PAPERCLIP_ROLE_MAP: "CEO:owner,SALES:operator,PRODUCT:operator,*:", PAPERCLIP_AGENT_BUDGETS: "CEO:5000,*:2000",
  PAPERCLIP_ROLE_AGENTS: ROLES, PAPERCLIP_BRIDGE_URL: "http://bridge.test:8863/paperclip/bridge/run",
};
const settings = (extra: Record<string, string> = {}) => paperclipSettings({}, { ...ENV, ...extra }) as PaperclipSettings;
const person = (id: string, username: string, role: string, active = true): HostPerson => ({ id, username, name: `${username} name`, roles: [role], active });

/**
 * Paperclip's API as the sync uses it, with state: accounts, members (a role's grant rows seeded when they join, as
 * grantsForHumanRole does; the permissions route replaces them, or with keepGrants does nothing), agents (their key
 * header hidden on read), budgets.
 */
function stand(seed: { agents?: any[]; members?: any[]; keepGrants?: boolean } = {}) {
  const calls: Array<{ method: string; path: string; body: any }> = [];
  const accounts = new Map<string, string>();
  const members: any[] = [...(seed.members ?? [])];
  const agents: any[] = [...(seed.agents ?? [])];
  const rows = (role: string) => (PAPERCLIP_ROLE_GRANTS[role] ?? []).map((permissionKey) => ({ permissionKey, scope: null }));
  const policies: any[] = [];
  let keys = 0;
  const reply = (status: number, data: unknown, headers: Record<string, string> = {}) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", ...headers } });
  const fetchImpl = async (url: string, init: RequestInit = {}) => {
    const u = new URL(url);
    const method = init.method ?? "GET";
    const body = init.body ? JSON.parse(String(init.body)) : null;
    calls.push({ method, path: u.pathname, body });
    const p = `${method} ${u.pathname}`;
    if (p === "POST /api/auth/sign-in/email" || p === "POST /api/auth/sign-up/email") {
      if (!accounts.has(body.email)) {
        if (p.endsWith("sign-in/email")) return reply(401, { message: "Invalid email or password" });
        accounts.set(body.email, `u-${body.email.split("@")[0]}`);
      }
      return reply(200, { user: { id: accounts.get(body.email) } }, { "set-cookie": `s=${accounts.get(body.email)}; Path=/` });
    }
    if (p === "POST /api/bootstrap/claim") return reply(409, {});
    if (p === "POST /api/board-api-keys") return reply(201, { token: "pcp_board_x" });
    if (p === "GET /api/companies") return reply(200, [{ id: "co-1", name: "Acme" }]);
    if (p === "GET /api/companies/co-1/members") return reply(200, members);
    if (p === "POST /api/companies/co-1/invites") return reply(201, { token: `inv-${body.humanRole}` });
    const accept = /^POST \/api\/invites\/inv-([a-z]+)\/accept$/.exec(p);
    if (accept) {
      const userId = /s=([^;]+)/.exec(new Headers(init.headers).get("cookie") ?? "")?.[1];
      members.push({ id: `m-${members.length + 1}`, principalType: "user", principalId: userId, user: { email: [...accounts].find(([, id]) => id === userId)?.[0] }, membershipRole: accept[1], status: "active", grants: rows(accept[1]!) });
      return reply(200, {});
    }
    const archive = /^POST \/api\/companies\/co-1\/members\/([^/]+)\/archive$/.exec(p);
    if (archive) return reply(200, Object.assign(members.find((m) => m.id === archive[1]), { status: "archived" }));
    const grants = /^PATCH \/api\/companies\/co-1\/members\/([^/]+)\/permissions$/.exec(p);
    if (grants) return reply(200, Object.assign(members.find((m) => m.id === grants[1]), seed.keepGrants ? {} : { grants: body.grants }));
    if (p === "GET /api/companies/co-1/agents") return reply(200, agents.map((a) => ({ ...a, adapterConfig: { url: a.adapterConfig?.url } })));
    if (p === "GET /api/companies/co-1/budgets/overview") return reply(200, { policies });
    if (p === "POST /api/companies/co-1/budgets/policies") return reply(200, policies.push(body));
    if (p === "POST /api/companies/co-1/agents") {
      agents.push({ id: `ag-${agents.length + 1}`, status: "idle", ...body });
      return reply(201, agents.at(-1));
    }
    const one = /^(PATCH|POST) \/api\/agents\/([^/]+)(\/[a-z]+)?$/.exec(p);
    const agent = one && agents.find((a) => a.id === one[2]);
    if (agent && one![3] === "/keys") return reply(201, { token: `pcp_agent_${++keys}` });
    if (agent && one![3] === "/pause") return reply(200, Object.assign(agent, { status: "paused" }));
    if (agent && one![3] === "/budgets") return reply(200, Object.assign(agent, { budgetMonthlyCents: body.budgetMonthlyCents }));
    if (agent && p.startsWith("PATCH") && !one![3]) return reply(200, Object.assign(agent, body));
    return reply(404, { error: "Not found" });
  };
  return { calls, agents, members, policies, pc: new Paperclip("http://paperclip.test:3100", "https://pc.test", fetchImpl) };
}

describe("the settings", () => {
  it("budgets by role: the CEO's $50, every other role's $20; the roles that get an agent; the bot people ask", () => {
    const s = settings();
    expect([s.agentBudgets, s.roleAgents, s.chatBot]).toEqual([{ CEO: 5000, "*": 2000 }, ["CEO", "SALES", "PRODUCT"], "agent"]);
    expect([budgetFor(s, ["CEO"]), budgetFor(s, ["SALES"])]).toEqual([5000, 2000]);
    expect(settings({ PAPERCLIP_ROLE_AGENTS: "" }).roleAgents).toBeNull();
    expect(() => parseBudgets("CEO:fifty")).toThrow(/whole number of cents/);
    expect(() => settings({ PAPERCLIP_CHAT_BOT: "Trợ lý" })).toThrow(/chat bot name/);
  });
});

describe("the mark", () => {
  it("names a role's agent or a person's, bound to the agent: a changed role, a copied mark or another secret is no one's", () => {
    const role = markMetadata(SECRET, "ag-1", { role: "SALES" });
    expect(subjectOf(SECRET, { id: "ag-1", metadata: role })).toEqual({ role: "SALES" });
    expect(subjectOf(SECRET, { id: "ag-1", metadata: { ...role, sisoRole: "CEO" } })).toBeNull();
    expect(subjectOf(SECRET, { id: "ag-2", metadata: role })).toBeNull();
    expect(subjectOf("t".repeat(40), { id: "ag-1", metadata: role })).toBeNull();
    // A role's mark does not make a person's agent, nor the other way round.
    expect(subjectOf(SECRET, { id: "ag-1", metadata: { sisoUsername: "SALES", sisoAccount: "x", sisoMark: role.sisoMark } })).toBeNull();
    expect(subjectOf(SECRET, { id: "ag-1", metadata: markMetadata(SECRET, "ag-1", { login: "lan", userId: "u-lan" }) })).toEqual({ login: "lan", userId: "u-lan" });
    expect(subjectOf(SECRET, { id: "ag-1" })).toBeNull();
  });
});

describe("the sync: one agent per role", () => {
  it("people become members; each role named gets one agent with its budget and a mark that holds; a second run does nothing", async () => {
    const { pc, agents, policies, calls, members } = stand();
    const s = settings();
    const people = [person("1", "ceo", "CEO"), person("2", "lan", "SALES"), person("3", "minh", "SALES"), person("4", "robot", "BOT")];
    const report = await new PeopleSync(pc, s).run(people);
    expect(report.steps.map((x) => [x.kind, x.who, x.ok, x.detail])).toEqual([
      ["invite", "ceo", true, "owner, account made"],
      ["invite", "lan", true, "operator, account made, granted tasks:assign alone (read back)"], ["invite", "minh", true, "operator, account made, granted tasks:assign alone (read back)"],
      ["make_role_agent", "CEO agent", true, "ag-1"], ["make_role_agent", "SALES agent", true, "ag-2"], ["make_role_agent", "PRODUCT agent", true, "ag-3"],
    ]);
    // Staff are operators (a viewer cannot write a task) whose grant rows are only the one that lets the host make and
    // assign their questions: an operator's own agents:create and agents:configure are gone.
    expect(members.map((m) => [m.user.email, m.membershipRole, m.grants.map((g: any) => g.permissionKey)])).toEqual([
      ["ceo@example.invalid", "owner", PAPERCLIP_ROLE_GRANTS.owner], ["lan@example.invalid", "operator", ["tasks:assign"]], ["minh@example.invalid", "operator", ["tasks:assign"]],
    ]);
    expect(agents.map((a) => [a.name, a.adapterType, a.adapterConfig.url, a.budgetMonthlyCents, subjectOf(SECRET, a)])).toEqual([
      ["CEO agent", "http", ENV.PAPERCLIP_BRIDGE_URL, 5000, { role: "CEO" }],
      ["SALES agent", "http", ENV.PAPERCLIP_BRIDGE_URL, 2000, { role: "SALES" }],
      ["PRODUCT agent", "http", ENV.PAPERCLIP_BRIDGE_URL, 2000, { role: "PRODUCT" }],
    ]);
    expect(policies.map((x) => [x.scopeId, x.unpricedUsagePolicy])).toEqual([["ag-1", "allow"], ["ag-2", "allow"], ["ag-3", "allow"]]);
    expect(agents.every((a) => !JSON.stringify(a.metadata).includes("pcp_agent_"))).toBe(true);
    calls.length = 0;
    expect((await new PeopleSync(pc, s).run(people)).steps).toEqual([]);
    expect(calls.filter((c) => c.method !== "GET" && !c.path.startsWith("/api/auth") && !c.path.startsWith("/api/bo"))).toEqual([]);
  });

  it("a person's own agent from before is paused, and so is a role's no longer named; a locked person leaves the company", async () => {
    const mine = { id: "ag-old", name: "lan agent", status: "idle", metadata: { sisoUserId: "2", sisoUsername: "lan" } };
    const { pc, agents } = stand({ agents: [mine] });
    await new PeopleSync(pc, settings()).run([person("1", "ceo", "CEO"), person("2", "lan", "SALES")]);
    expect(agents.map((a) => [a.name, a.status])).toEqual([["lan agent", "paused"], ["CEO agent", "idle"], ["SALES agent", "idle"], ["PRODUCT agent", "idle"]]);
    const report = await new PeopleSync(pc, settings({ PAPERCLIP_ROLE_AGENTS: "CEO,SALES" })).run([person("1", "ceo", "CEO"), person("2", "lan", "SALES", false)]);
    expect(report.steps.map((x) => [x.kind, x.who, x.ok])).toEqual([["archive", "lan@example.invalid", true], ["pause_agent", "PRODUCT agent", true]]);
  });

  it("an agent on the bridge with no mark yet is signed and given a budget when it has none (one set in Paperclip is kept); one off the bridge is paused and made again", async () => {
    const old = (id: string, role: string, budget: number, url: string) => ({ id, name: `${role} agent`, status: "idle", adapterType: "http", adapterConfig: { url }, budgetMonthlyCents: budget, metadata: { sisoRole: role } });
    const { pc, agents } = stand({ agents: [old("ag-9", "CEO", 0, "http://elsewhere.test/run"), old("ag-8", "SALES", 1234, ENV.PAPERCLIP_BRIDGE_URL)] });
    const report = await new PeopleSync(pc, settings({ PAPERCLIP_ROLE_AGENTS: "CEO,SALES" })).run([]);
    expect(report.steps.map((x) => [x.kind, x.who, x.ok])).toEqual([["make_role_agent", "CEO agent 2", true], ["fix_agent", "SALES agent", true], ["pause_agent", "CEO agent", true]]);
    expect(agents.map((a) => [a.id, a.status, a.adapterConfig.url, a.budgetMonthlyCents, subjectOf(SECRET, a)])).toEqual([
      ["ag-9", "paused", "http://elsewhere.test/run", 0, null], ["ag-8", "idle", ENV.PAPERCLIP_BRIDGE_URL, 1234, { role: "SALES" }],
      ["ag-3", "idle", ENV.PAPERCLIP_BRIDGE_URL, 5000, { role: "CEO" }],
    ]);
  });

  it("plans nothing for a role's agent whose mark and budget are right; one whose mark was changed, or that moved off the bridge, is paused, never signed again", () => {
    const s = settings({ PAPERCLIP_ROLE_AGENTS: "SALES" });
    const agent: Agent = { id: "ag-2", name: "SALES agent", status: "idle", sisoUserId: null, sisoRole: "SALES", mark: markOf(SECRET, "ag-2", { role: "SALES" }), budgetCents: 2000, bridgeUrl: ENV.PAPERCLIP_BRIDGE_URL };
    expect(plan([], [], [agent], s)).toEqual([]);
    const steps = (a: Agent) => plan([], [], [a], s).map((x) => [x.kind, "name" in x ? x.name : "agent" in x ? x.agent.id : null]);
    expect(steps({ ...agent, mark: markOf(SECRET, "ag-2", { role: "CEO" }) })).toEqual([["make_role_agent", "SALES agent 2"], ["pause_agent", "ag-2"]]);
    expect(steps({ ...agent, bridgeUrl: null })).toEqual([["make_role_agent", "SALES agent 2"], ["pause_agent", "ag-2"]]);
    expect(steps({ ...agent, bridgeUrl: "http://elsewhere.test/run" })).toEqual([["make_role_agent", "SALES agent 2"], ["pause_agent", "ag-2"]]);
  });

  it("a staff role is never given agents:create or agents:configure: an operator with tasks:assign alone", () => {
    const s = settings();
    expect([...permissionsOf("operator", s)]).toEqual(["tasks:assign"]);
    expect([...permissionsOf("viewer", s)]).toEqual(["commentary:view"]);
    // Without agents per role nobody asks as staff, and an operator keeps the role's own grants (the release).
    expect(permissionsOf("operator", settings({ PAPERCLIP_ROLE_AGENTS: "" })).has("agents:create")).toBe(true);
    for (const role of ["owner", "admin", "operator"]) expect(PAPERCLIP_ROLE_GRANTS[role], role).toEqual(expect.arrayContaining(["agents:create", "agents:configure"]));
  });

  it("an operator from before, holding the role's own grants, has them replaced by tasks:assign alone; once right, nothing", async () => {
    const before = { id: "m-1", principalType: "user", principalId: "u-lan", user: { email: "lan@example.invalid" }, membershipRole: "operator", status: "active", grants: PAPERCLIP_ROLE_GRANTS.operator!.map((permissionKey) => ({ permissionKey, scope: null })) };
    const { pc, members } = stand({ members: [before] });
    const s = settings({ PAPERCLIP_ROLE_AGENTS: "SALES" });
    const report = await new PeopleSync(pc, s).run([person("2", "lan", "SALES")]);
    expect(report.steps.filter((x) => x.kind === "set_grants").map((x) => [x.who, x.ok, x.detail])).toEqual([["lan", true, `operator, held ${PAPERCLIP_ROLE_GRANTS.operator!.join(", ")}, granted tasks:assign alone (read back)`]]);
    expect(members[0].grants).toEqual([{ permissionKey: "tasks:assign", scope: null }]);
    expect((await new PeopleSync(pc, s).run([person("2", "lan", "SALES")])).steps.filter((x) => x.kind === "set_grants")).toEqual([]);
  });

  it("the step fails when the grants read back are not exactly tasks:assign: agents:create and agents:configure named", async () => {
    const { pc, members } = stand({ keepGrants: true });
    const report = await new PeopleSync(pc, settings({ PAPERCLIP_ROLE_AGENTS: "SALES" })).run([person("2", "lan", "SALES")]);
    const invite = report.steps.find((x) => x.kind === "invite")!;
    expect([invite.ok, invite.detail]).toEqual([false, undefined]);
    expect(invite.error).toMatch(/^read the grants back: .*lan@example\.invalid still holds agents:create, agents:configure, not exactly tasks:assign/);
    expect(members[0].grants.map((g: any) => g.permissionKey)).toEqual(PAPERCLIP_ROLE_GRANTS.operator);
  });

  it("keeps the agent whose mark holds over one with no mark, whichever is listed first: the unmarked one is paused, not signed", () => {
    const s = settings({ PAPERCLIP_ROLE_AGENTS: "SALES" });
    const unmarked: Agent = { id: "ag-1", name: "SALES agent", status: "idle", sisoUserId: null, sisoRole: "SALES", mark: null, budgetCents: 2000, bridgeUrl: ENV.PAPERCLIP_BRIDGE_URL };
    const signed: Agent = { ...unmarked, id: "ag-2", name: "SALES agent 2", mark: markOf(SECRET, "ag-2", { role: "SALES" }) };
    for (const agents of [[unmarked, signed], [signed, unmarked]]) expect(plan([], [], agents, s).map((x) => [x.kind, "agent" in x ? x.agent.id : null])).toEqual([["pause_agent", "ag-1"]]);
    expect(plan([], [], [unmarked], s).map((x) => [x.kind, "agent" in x ? x.agent.id : null])).toEqual([["fix_agent", "ag-1"]]);
  });

  it("without PAPERCLIP_ROLE_AGENTS, one agent per person as released, its mark naming the person and their account", async () => {
    const { pc, agents } = stand();
    const report = await new PeopleSync(pc, settings({ PAPERCLIP_ROLE_AGENTS: "" })).run([person("1", "ceo", "CEO"), person("2", "lan", "SALES")]);
    expect(report.steps.map((x) => [x.kind, x.who])).toEqual([["invite", "ceo"], ["make_agent", "ceo"], ["invite", "lan"], ["make_agent", "lan"]]);
    expect(agents.map((a) => [a.name, a.budgetMonthlyCents, subjectOf(SECRET, a)])).toEqual([["ceo agent", 5000, { login: "ceo", userId: "u-ceo" }], ["lan agent", 2000, { login: "lan", userId: "u-lan" }]]);
  });
});
