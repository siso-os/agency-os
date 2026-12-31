// The people sync: the host's people become Paperclip members of one company, each with the role the host's role maps
// to, and the agents they ask: one each (the release), or one per role with PAPERCLIP_ROLE_AGENTS (the http adapter, to
// the bridge; heartbeat off, so it wakes only on a task; the role's monthly budget). It runs when asked
// (POST /api/b/paperclip/sync), never on a timer. Sign-in to Paperclip stays the gate's job first: someone the host
// removes is refused at the gate at their next request; the sync then archives their membership and pauses their own
// agent. plan.ts decides; PeopleSync does it through Paperclip's own API.
import { Paperclip, PaperclipError, listOf, passwordFor, tokenOf, type As } from "./api.ts";
import { markMetadata } from "./person.ts";
import { AGENT_GRANTS, SYNC_USERNAME, emailOf, grantsFor, plan, sameGrants, type Agent, type HostPerson, type Member, type Step } from "./plan.ts";
import { budgetFor, type PaperclipSettings } from "./settings.ts";

export { SYNC_USERNAME, emailOf, plan, type Agent, type Fix, type HostPerson, type Member, type Step } from "./plan.ts";

/**
 * Why an agent allows unpriced runs: Paperclip's http adapter returns no usage (server/src/adapters/http/
 * execute.ts), so Paperclip's own ledger row for every bridge run is "unpriced" (heartbeat/run-state.ts
 * resolveLedgerCostStatus), and under its default policy ("block") an agent hard-stops after its first run. The bridge
 * reports each run's cost itself, so the budget still counts what is spent and still pauses the agent at 100%.
 */
const ALLOW_UNPRICED = { unpricedUsagePolicy: "allow" } as const;
const MADE_BY = "paperclip-block";

export type SyncReport = {
  /** id is null only in a dry run on a Paperclip that does not have the company yet (wouldMake). */
  company: { id: string | null; name: string; made: boolean; wouldMake?: true };
  claimed: "now" | "before";
  steps: Array<{ kind: Step["kind"]; who: string; detail?: string; ok: boolean; error?: string }>;
  members: Member[];
  agents: Agent[];
};

const text = (v: unknown): string | null => (typeof v === "string" && v ? v : null);
const asMember = (m: any): Member => ({
  id: String(m.id),
  email: String(m.user?.email ?? m.email ?? ""),
  role: (m.membershipRole ?? m.role ?? null) as string | null,
  status: String(m.status ?? "active"),
  userId: text(m.principalId) ?? text(m.userId) ?? text(m.user?.id),
  ...(Array.isArray(m.grants) ? { grants: m.grants.map((g: any) => String(g?.permissionKey ?? "")) } : {}),
});
export const asAgent = (a: any): Agent => ({
  id: String(a.id),
  name: String(a.name ?? ""),
  status: String(a.status ?? ""),
  sisoUserId: text(a.metadata?.sisoUserId),
  sisoRole: text(a.metadata?.sisoRole),
  sisoUsername: text(a.metadata?.sisoUsername),
  account: text(a.metadata?.sisoAccount),
  mark: text(a.metadata?.sisoMark),
  budgetCents: a.budgetMonthlyCents == null || !Number.isFinite(Number(a.budgetMonthlyCents)) ? null : Number(a.budgetMonthlyCents),
  // Only an http agent has an address; one switched to another adapter in Paperclip is off the bridge (null).
  bridgeUrl: a.adapterType === undefined ? undefined : a.adapterType === "http" ? text(a.adapterConfig?.url) : null,
});

/** The http adapter's config for an agent: the bridge, with the agent's own key (Paperclip redacts it on read). */
export function bridgeAdapterConfig(s: Pick<PaperclipSettings, "bridgeUrl" | "bridge">, key: string | null) {
  return {
    url: s.bridgeUrl,
    method: "POST",
    // Leave room for bridge work and cleanup if the HTTP client waits for the full answer.
    timeoutMs: ((s.bridge?.timeoutS ?? 240) + 15) * 1000,
    payloadTemplate: { via: "paperclip-bridge" },
    ...(key ? { headers: { authorization: `Bearer ${key}` } } : {}),
  };
}

export class PeopleSync {
  private readonly pc: Paperclip;
  private readonly s: PaperclipSettings;
  /** Synced email → Paperclip account (user id), from the members list and this run's invites. */
  private readonly accounts = new Map<string, string>();
  constructor(pc: Paperclip, s: PaperclipSettings) {
    this.pc = pc;
    this.s = s;
  }

  private session(username: string, name: string) {
    return this.pc.session(emailOf(username, this.s.emailDomain), passwordFor(this.s.syncSecret, username), name);
  }

  /** An agent's metadata: whose it is, and the mark the host checks (bound to this agent and its role or person). */
  private async metadataFor(who: { person: HostPerson } | { role: string }, agentId: string) {
    if ("role" in who) return { ...markMetadata(this.s.syncSecret, agentId, { role: who.role }), madeBy: MADE_BY };
    const p = who.person;
    const email = emailOf(p.username, this.s.emailDomain);
    const account = this.accounts.get(email) ?? (await this.session(p.username, p.name || p.username)).userId;
    this.accounts.set(email, account);
    return { sisoUserId: p.id, ...markMetadata(this.s.syncSecret, agentId, { login: p.username, userId: account }), madeBy: MADE_BY };
  }

  /** The sync's own account (made and claimed as instance admin on first use) and a 15-minute board key for this run. */
  async admin(): Promise<{ board: As; claimed: "now" | "before" }> {
    const me = await this.session(SYNC_USERNAME, "People sync");
    const claim = await this.pc.call("POST", "/api/bootstrap/claim", { as: { cookie: me.cookie } });
    if (![200, 201, 409].includes(claim.status)) throw new PaperclipError(claim.status, "claim the instance", claim.data);
    const expiresAt = new Date(Date.now() + 15 * 60_000).toISOString();
    const key = await this.pc.must("make a board key", "POST", "/api/board-api-keys", { as: { cookie: me.cookie }, body: { name: "people sync", expiresAt } });
    return { board: { bearer: tokenOf(key) }, claimed: claim.status === 409 ? "before" : "now" };
  }

  /** The company the sync works in, made on first use. dry: never made; a missing one comes back with id null. */
  async company(board: As, opts: { dry?: boolean } = {}): Promise<SyncReport["company"]> {
    const list = listOf(await this.pc.must("list companies", "GET", "/api/companies", { as: board }), "companies");
    const found = list.find((c) => c?.name === this.s.companyName);
    if (found) return { id: String(found.id), name: found.name, made: false };
    if (opts.dry) return { id: null, name: this.s.companyName, made: false, wouldMake: true };
    const made = await this.pc.must("make the company", "POST", "/api/companies", { as: board, body: { name: this.s.companyName } });
    return { id: String(made.id ?? made.company?.id), name: this.s.companyName, made: true };
  }

  async members(board: As, companyId: string): Promise<Member[]> {
    const data = await this.pc.must("list members", "GET", `/api/companies/${companyId}/members`, { as: board });
    return listOf(data, "members").filter((m) => (m.principalType ?? "user") === "user").map(asMember).filter((m) => m.status !== "archived");
  }

  /** The company's agents, each with its budget's unpriced-run policy (Paperclip's budget overview). */
  async agents(board: As, companyId: string): Promise<Agent[]> {
    const agents = listOf(await this.pc.must("list agents", "GET", `/api/companies/${companyId}/agents`, { as: board }), "agents").map(asAgent);
    const overview = await this.pc.call("GET", `/api/companies/${companyId}/budgets/overview`, { as: board });
    const policies = new Map<string, "block" | "allow">();
    for (const p of overview.status === 200 && Array.isArray(overview.data?.policies) ? overview.data.policies : [])
      if (p?.scopeType === "agent" && (p.unpricedUsagePolicy === "block" || p.unpricedUsagePolicy === "allow")) policies.set(String(p.scopeId), p.unpricedUsagePolicy);
    return agents.map((a) => ({ ...a, unpriced: policies.get(a.id) ?? null }));
  }

  /** Runs the plan. A failed step is reported and the rest still run. dry: plan only. */
  async run(people: HostPerson[], opts: { dry?: boolean } = {}): Promise<SyncReport> {
    const { board, claimed } = await this.admin();
    const company = await this.company(board, opts);
    const companyId = company.id;
    // A dry run on a Paperclip without the company plans against an empty one: everyone would be invited.
    const members = companyId ? await this.members(board, companyId) : [];
    for (const m of members) if (m.userId) this.accounts.set(m.email.toLowerCase(), m.userId);
    const steps = plan(people, members, companyId ? await this.agents(board, companyId) : [], this.s);
    const report: SyncReport = { company, claimed, steps: [], members: [], agents: [] };
    for (const step of steps) {
      const who = "person" in step ? step.person.username : "member" in step ? step.member.email : "agent" in step ? step.agent.name : step.name;
      if (opts.dry || !companyId) {
        report.steps.push({ kind: step.kind, who, ok: true, detail: "role" in step ? step.role : undefined });
        continue;
      }
      try {
        report.steps.push({ kind: step.kind, who, ok: true, detail: await this.apply(board, companyId, step) });
      } catch (e) {
        report.steps.push({ kind: step.kind, who, ok: false, error: String((e as Error)?.message ?? e).slice(0, 300) });
      }
    }
    if (companyId) {
      report.members = await this.members(board, companyId);
      report.agents = await this.agents(board, companyId);
    }
    return report;
  }

  private allowUnpriced(board: As, companyId: string, agentId: string) {
    return this.pc.must("allow unpriced runs", "POST", `/api/companies/${companyId}/budgets/policies`, {
      as: board,
      body: { scopeType: "agent", scopeId: agentId, ...ALLOW_UNPRICED },
    });
  }

  /**
   * A member's grants in place of their role's (grantsFor: an operator asking role agents holds tasks:assign alone),
   * through Paperclip's member permissions route, which replaces every row. Then read back: the step fails when the
   * member holds anything else, agents:create and agents:configure above all.
   */
  private async grant(board: As, companyId: string, email: string, role: string): Promise<string> {
    const grants = grantsFor(role, this.s);
    if (!grants.length) return "";
    const find = async () => (await this.members(board, companyId)).find((m) => m.email.toLowerCase() === email);
    const member = await find();
    if (!member) throw new PaperclipError(404, "grant the member", `no member ${email}`);
    await this.pc.must("grant the member", "PATCH", `/api/companies/${companyId}/members/${member.id}/permissions`, {
      as: board,
      body: { grants: grants.map((permissionKey) => ({ permissionKey, scope: null })) },
    });
    const held = (await find())?.grants;
    if (!held || !sameGrants(held, grants)) {
      const agentGrants = (held ?? []).filter((k) => AGENT_GRANTS.includes(k));
      const what = !held ? "Paperclip did not say" : agentGrants.length ? `still holds ${agentGrants.join(", ")}` : `holds ${held.join(", ") || "nothing"}`;
      // Paperclip answered (200), with the wrong rows.
      throw new PaperclipError(200, "read the grants back", `${email} ${what}, not exactly ${grants.join(", ")}`);
    }
    return `, granted ${grants.join(", ")} alone (read back)`;
  }

  /** One agent for a person or a role: the bridge, heartbeat off, its budget; then its key and mark (both need its id). */
  private async makeAgent(board: As, companyId: string, who: { person: HostPerson } | { role: string; name: string }): Promise<string> {
    const role = "role" in who ? who.role : null;
    const budget = budgetFor(this.s, role ? [role] : (who as { person: HostPerson }).person.roles);
    const p = "person" in who ? who.person : null;
    const agent = await this.pc.must("make the agent", "POST", `/api/companies/${companyId}/agents`, {
      as: board,
      body: {
        name: p ? `${p.username} agent` : (who as { name: string }).name,
        role: "general",
        title: p ? `${p.name || p.username}'s agent` : `The ${role} role's agent`,
        adapterType: "http",
        adapterConfig: bridgeAdapterConfig(this.s, null),
        runtimeConfig: { heartbeat: { enabled: false, intervalSec: 0 } },
        budgetMonthlyCents: budget,
        metadata: p ? { sisoUserId: p.id, sisoUsername: p.username, madeBy: MADE_BY } : { sisoRole: role, madeBy: MADE_BY },
      },
    });
    const id = String(agent.id ?? agent.agent?.id);
    const key = await this.pc.must("make the agent's key", "POST", `/api/agents/${id}/keys`, { as: board, body: { name: "bridge" } });
    await this.pc.must("give the agent its key and mark", "PATCH", `/api/agents/${id}`, {
      as: board,
      body: { adapterConfig: bridgeAdapterConfig(this.s, tokenOf(key)), metadata: await this.metadataFor(who, id) },
    });
    if (budget > 0) await this.allowUnpriced(board, companyId, id);
    return id;
  }

  private async apply(board: As, companyId: string, step: Step): Promise<string | undefined> {
    const pc = this.pc;
    switch (step.kind) {
      case "invite": {
        const person = await this.session(step.person.username, step.person.name || step.person.username);
        const invite = await pc.must("invite", "POST", `/api/companies/${companyId}/invites`, { as: board, body: { allowedJoinTypes: "human", humanRole: step.role } });
        await pc.must("accept the invite", "POST", `/api/invites/${encodeURIComponent(tokenOf(invite))}/accept`, {
          as: { cookie: person.cookie },
          body: { requestType: "human" },
          ok: [200, 201, 202],
        });
        const email = emailOf(step.person.username, this.s.emailDomain);
        this.accounts.set(email, person.userId);
        return `${step.role}${person.made ? ", account made" : ""}${await this.grant(board, companyId, email, step.role)}`;
      }
      case "set_role":
        await pc.must("set the role", "PATCH", `/api/companies/${companyId}/members/${step.member.id}`, { as: board, body: { membershipRole: step.role } });
        return `${step.member.role ?? "none"} → ${step.role}${await this.grant(board, companyId, step.member.email.toLowerCase(), step.role)}`;
      case "set_grants":
        return `${step.role}, held ${step.member.grants?.join(", ") || "nothing"}${await this.grant(board, companyId, step.member.email.toLowerCase(), step.role)}`;
      case "archive":
        await pc.must("archive the member", "POST", `/api/companies/${companyId}/members/${step.member.id}/archive`, { as: board, body: { reassignment: null } });
        return undefined;
      case "make_agent":
        return this.makeAgent(board, companyId, { person: step.person });
      case "make_role_agent":
        return this.makeAgent(board, companyId, { role: step.role, name: step.name });
      case "fix_agent": {
        const { agent: a, fix } = step;
        const who: { person: HostPerson } | { role: string } = "person" in step ? { person: step.person } : { role: step.role };
        const patch: Record<string, unknown> = {};
        // Only an agent on the bridge with no mark yet is signed (plan.ts); a changed one is paused, never re-signed.
        if (fix.includes("mark")) patch.metadata = await this.metadataFor(who, a.id);
        if (Object.keys(patch).length) await pc.must("put the agent right", "PATCH", `/api/agents/${a.id}`, { as: board, body: patch });
        if (fix.includes("budget")) {
          const budget = budgetFor(this.s, "role" in who ? [who.role] : who.person.roles);
          await pc.must("give the agent its budget", "PATCH", `/api/agents/${a.id}/budgets`, { as: board, body: { budgetMonthlyCents: budget } });
          await this.allowUnpriced(board, companyId, a.id);
        }
        return fix.join(", ");
      }
      case "allow_unpriced":
        await this.allowUnpriced(board, companyId, step.agent.id);
        return "runs Paperclip cannot price no longer stop the agent";
      case "pause_agent":
        await pc.must("pause the agent", "POST", `/api/agents/${step.agent.id}/pause`, { as: board, body: {} });
        return undefined;
    }
  }
}
