// What the people sync would change, from the host's people and what Paperclip holds now. Pure: people.ts does it.
// Every person the role map names becomes a member; the agents are one per person (the release) or, with
// PAPERCLIP_ROLE_AGENTS, one per role named there, asked by everyone with that role. An agent's mark (person.ts) says
// whose it is. The sync signs only agents it made, still on the bridge (the http adapter at PAPERCLIP_BRIDGE_URL), with
// no mark yet; one whose mark was changed or whose adapter moved off the bridge is paused, and a new one is made.
import type { BlockUser } from "@siso-blocks/host";
import { subjectOf } from "./person.ts";
import { budgetFor, paperclipRole, type PaperclipSettings } from "./settings.ts";

/** The account the sync acts as: Paperclip's instance admin, claimed on first use. */
export const SYNC_USERNAME = "paperclip-sync";

/**
 * Each member role's permissions at the pinned Paperclip 2026.1106.0 (server/src/services/company-member-roles.ts,
 * grantsForHumanRole). An operator holds agents:create and agents:configure: enough to mint any agent's key.
 */
export const PAPERCLIP_ROLE_GRANTS: Readonly<Record<string, readonly string[]>> = {
  owner: ["agents:create", "agents:configure", "skills:create", "environments:manage", "users:invite", "users:manage_permissions", "tasks:assign", "joins:approve", "tools:manage_connections", "tools:manage_runtime", "tools:use", "tools:admin", "commentary:view"],
  admin: ["agents:create", "agents:configure", "skills:create", "environments:manage", "users:invite", "tasks:assign", "joins:approve", "tools:manage_connections", "tools:manage_runtime", "tools:use", "tools:admin", "commentary:view"],
  operator: ["agents:create", "agents:configure", "skills:create", "environments:manage", "users:invite", "tasks:assign", "tools:manage_connections", "tools:manage_profiles", "tools:manage_runtime", "tools:use", "tools:admin", "tools:view_audit", "audit:view_agent_actions", "commentary:view"],
  viewer: ["commentary:view"],
};
/**
 * What an operator holds when agents are per role: assigning a task, so the host can make a question as them, and
 * nothing else. Paperclip refuses every write from a viewer ("Viewer access is read-only"), creating a task included, so
 * staff are operators; and a member's grant rows alone decide what they may do (authorization.ts decidePrincipalGrant),
 * so the sync REPLACES an operator's rows with exactly these (setMemberPermissions deletes all of them first).
 */
export const ASKER_GRANTS: readonly string[] = ["tasks:assign"];
/** Grants that let a member make an agent or change one (and so mint any agent's key): no asker may keep them. */
export const AGENT_GRANTS: readonly string[] = ["agents:create", "agents:configure"];
export const grantsFor = (role: string, s: Pick<PaperclipSettings, "roleAgents">): readonly string[] => (role === "operator" && s.roleAgents ? ASKER_GRANTS : []);
/** A member's permissions: the grants the sync puts in place of their role's, or their role's. */
export const permissionsOf = (role: string, s: Pick<PaperclipSettings, "roleAgents">) => {
  const replaced = grantsFor(role, s);
  return new Set(replaced.length ? replaced : (PAPERCLIP_ROLE_GRANTS[role] ?? []));
};
export function sameGrants(a: readonly string[], b: readonly string[]): boolean {
  const [x, y] = [new Set(a), new Set(b)];
  return x.size === y.size && [...x].every((k) => y.has(k));
}

export type HostPerson = BlockUser & { active: boolean };
/** userId: the member's Paperclip account (its user id), when Paperclip names it. grants: their grant rows' keys (undefined: not read). */
export type Member = { id: string; email: string; role: string | null; status: string; userId?: string | null; grants?: string[] };
/**
 * unpriced: the agent's budget policy for runs Paperclip cannot price ("block" is Paperclip's default; none = no budget).
 * bridgeUrl: an http agent's address (null for another adapter). A field left undefined was not read and is not checked.
 */
export type Agent = {
  id: string; name: string; status: string; sisoUserId: string | null; unpriced?: "block" | "allow" | null;
  sisoRole?: string | null; sisoUsername?: string | null; account?: string | null; mark?: string | null; budgetCents?: number | null; bridgeUrl?: string | null;
};
export type Fix = "mark" | "budget";

export type Step =
  | { kind: "invite"; person: HostPerson; role: string }
  | { kind: "set_role"; person: HostPerson; member: Member; role: string }
  | { kind: "set_grants"; person: HostPerson; member: Member; role: string }
  | { kind: "archive"; member: Member }
  | { kind: "make_agent"; person: HostPerson }
  | { kind: "make_role_agent"; role: string; name: string }
  | { kind: "fix_agent"; person: HostPerson; agent: Agent; fix: Fix[] }
  | { kind: "fix_agent"; role: string; agent: Agent; fix: Fix[] }
  | { kind: "allow_unpriced"; agent: Agent }
  | { kind: "pause_agent"; agent: Agent };

export type PlanSettings = Pick<PaperclipSettings, "roleMap" | "syncUsers" | "emailDomain" | "syncSecret" | "agentBudgets" | "agentBudgetCents" | "bridgeUrl" | "roleAgents">;

export const emailOf = (username: string, domain: string) => `${username.toLowerCase()}@${domain}`;

type Want = { role: string } | { login: string; userId: string | null };
/** An agent's mark: none yet, holding for what it should be, or broken (changed, or naming someone else). */
function markState(a: Agent, want: Want, s: PlanSettings): "none" | "holds" | "broken" {
  if (a.mark === undefined) return "holds";
  if (!a.mark) return "none";
  const has = subjectOf(s.syncSecret, { id: a.id, metadata: { sisoRole: a.sisoRole, sisoUsername: a.sisoUsername, sisoAccount: a.account, sisoMark: a.mark } });
  const holds = !!has && ("role" in want ? "role" in has && has.role === want.role : "login" in has && has.login === want.login && (!want.userId || want.userId === has.userId));
  return holds ? "holds" : "broken";
}
/** On the bridge: the http adapter at the bridge's address (an agent read without its adapter counts as on it). */
const onBridge = (a: Agent, s: PlanSettings) => a.bridgeUrl === undefined || a.bridgeUrl === s.bridgeUrl;
const live = (a: Agent) => a.status !== "terminated";

export function plan(people: HostPerson[], members: Member[], agents: Agent[], s: PlanSettings): Step[] {
  const steps: Step[] = [];
  const syncEmail = emailOf(SYNC_USERNAME, s.emailDomain);
  const byEmail = new Map(members.map((m) => [m.email.toLowerCase(), m]));
  const wanted = new Map<string, { person: HostPerson; role: string }>();
  for (const p of people) {
    if (!p.active || p.username.toLowerCase() === SYNC_USERNAME) continue;
    if (s.syncUsers && !s.syncUsers.includes(p.username)) continue;
    const role = paperclipRole(s.roleMap, p.roles);
    if (role) wanted.set(emailOf(p.username, s.emailDomain), { person: p, role });
  }
  const used = new Set<string>();
  // The agent the sync keeps for a person or a role: on the bridge, its mark holding or not yet written; one whose mark
  // holds before one with none, so an unmarked agent listed first is never signed in place of the signed one.
  const keep = (mine: Agent[], want: Want, budget: number, who: { person: HostPerson } | { role: string }) => {
    const fit = mine.filter((a) => live(a) && onBridge(a, s) && markState(a, want, s) !== "broken");
    const agent = fit.find((a) => markState(a, want, s) === "holds") ?? fit[0];
    if (!agent) return false;
    used.add(agent.id);
    const fix: Fix[] = [];
    if (markState(agent, want, s) === "none") fix.push("mark");
    if (agent.budgetCents !== undefined && !agent.budgetCents && budget > 0) fix.push("budget");
    if (fix.length) steps.push({ kind: "fix_agent", ...who, agent, fix } as Step);
    // A budget the fix gives already lets unpriced runs through.
    if (agent.unpriced === "block" && !fix.includes("budget")) steps.push({ kind: "allow_unpriced", agent });
    return true;
  };
  for (const [email, { person, role }] of wanted) {
    const m = byEmail.get(email);
    const grants = grantsFor(role, s);
    if (!m) steps.push({ kind: "invite", person, role });
    else if (m.role !== role) steps.push({ kind: "set_role", person, member: m, role });
    // A member already in the role whose rows are not exactly the asker's (an operator from before, say).
    else if (grants.length && m.grants !== undefined && !sameGrants(m.grants, grants)) steps.push({ kind: "set_grants", person, member: m, role });
    if (s.roleAgents) continue;
    if (!keep(agents.filter((a) => a.sisoUserId === person.id), { login: person.username, userId: m?.userId ?? null }, budgetFor(s, person.roles), { person }))
      steps.push({ kind: "make_agent", person });
  }
  for (const role of s.roleAgents ?? []) {
    if (keep(agents.filter((a) => a.sisoRole === role), { role }, budgetFor(s, [role]), { role })) continue;
    const names = new Set(agents.map((a) => a.name));
    let name = `${role} agent`;
    for (let n = 2; names.has(name); n++) name = `${role} agent ${n}`;
    steps.push({ kind: "make_role_agent", role, name });
  }
  // Only accounts the sync made (its own domain) are taken away; anyone added in Paperclip by hand is left alone.
  for (const m of members) {
    const email = m.email.toLowerCase();
    if (email === syncEmail || !email.endsWith(`@${s.emailDomain}`) || wanted.has(email)) continue;
    steps.push({ kind: "archive", member: m });
  }
  // Paused: the agent of someone gone (every person's agent once agents are per role), a role's no longer named, and
  // any agent that says whose it is but is not the one kept (its mark changed, or its adapter moved off the bridge).
  const wantedIds = new Set(s.roleAgents ? [] : [...wanted.values()].map((w) => w.person.id));
  for (const a of agents) {
    const claims = !!(a.sisoUserId || a.sisoRole);
    const unwanted = (a.sisoUserId && !wantedIds.has(a.sisoUserId)) || (a.sisoRole && !(s.roleAgents ?? []).includes(a.sisoRole));
    if ((unwanted || (claims && !used.has(a.id))) && a.status !== "paused" && live(a)) steps.push({ kind: "pause_agent", agent: a });
  }
  return steps;
}
