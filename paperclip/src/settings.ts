// The block's settings, from options then the environment. Paperclip itself is configured on its own container
// (compose.yaml); these are only what the host side needs to reach it, sync people into it and run the bridge.
// A bad value stops the host at mount with the setting's name, never at the first request.

export type BridgeSettings = {
  /** The T3 CLI as argv, e.g. ["/path/node", "/path/t3/dist/bin.mjs"]. Env PAPERCLIP_BRIDGE_T3 (space-separated). */
  t3: string[];
  /** T3's data folder (--base-dir), or "" for T3's own default. Env PAPERCLIP_BRIDGE_T3_BASE_DIR. */
  baseDir: string;
  /** The T3 project the bridge's threads run in, as an ABSOLUTE path (a relative one resolves on T3's server). Env PAPERCLIP_BRIDGE_PROJECT. */
  project: string;
  /** T3 provider instance and model for a run. Env PAPERCLIP_BRIDGE_PROVIDER, PAPERCLIP_BRIDGE_MODEL. */
  provider: string;
  model: string;
  /** How long one run may take before the bridge gives up on it. Env PAPERCLIP_BRIDGE_TIMEOUT_S (default 240). */
  timeoutS: number;
  /** The Claude seat's projects folder the run's transcript lands in, to price the run; "" = unpriced. Env PAPERCLIP_BRIDGE_TRANSCRIPTS. */
  transcripts: string;
  /** Runs as the agent's person (person.ts), or null: every run in `project`, with no host tools, as before. */
  person?: PersonBridge | null;
};

/** The four settings that make a run act as the person who asked, set together (and the end route, which follows). */
export type PersonBridge = {
  /** The host's route that issues a login's token for one run, asked with the sync secret. Env PAPERCLIP_BRIDGE_OS_TOKEN_URL. */
  osTokenUrl: string;
  /** The host's route that ends that token. Env PAPERCLIP_BRIDGE_OS_TOKEN_END_URL (default <token URL>/ket-thuc). */
  osTokenEndUrl: string;
  /** This block's own route in the host that claims an ask once (default <token URL's origin>/api/b/paperclip/asks/claim). Env PAPERCLIP_BRIDGE_OS_CLAIM_URL. */
  osClaimUrl: string;
  /** The host's MCP server, as the bridge reaches it; the relay sends each call there with the run's token. Env PAPERCLIP_BRIDGE_OS_MCP_URL. */
  osMcpUrl: string;
  /** Absolute; each person's T3 project is <dir>/<login>, outside the bridge's own project. Env PAPERCLIP_BRIDGE_PEOPLE_DIR. */
  peopleDir: string;
  /** The bridge's relay as the run's Claude reaches it (…/paperclip/bridge/mcp); a run's handle goes after it. Env PAPERCLIP_BRIDGE_RELAY_URL. */
  relayUrl: string;
};

export type PaperclipSettings = {
  /** Paperclip's server as this host reaches it (no trailing slash). Env PAPERCLIP_URL. */
  url: string;
  /** Paperclip's browser origin; sent as Origin, which its auth checks. Env PAPERCLIP_PUBLIC_URL. */
  publicUrl: string;
  /** Derives the password of every account the sync makes (never stored). 32+ characters. Env PAPERCLIP_SYNC_SECRET. */
  syncSecret: string;
  /** Accounts are <username>@<domain>. Env PAPERCLIP_EMAIL_DOMAIN (default example.invalid, as the Docs block). */
  emailDomain: string;
  /** The one company the sync keeps. Env PAPERCLIP_COMPANY_NAME (default the host's name). */
  companyName: string;
  /** Host role → Paperclip role (owner, admin, operator, viewer); null = not synced. Env PAPERCLIP_ROLE_MAP. */
  roleMap: Record<string, string | null>;
  /** Only these usernames are synced (a pilot); null = everyone the role map gives a role. Env PAPERCLIP_SYNC_USERS. */
  syncUsers: string[] | null;
  /** Monthly budget, in cents, given to each new agent (0 = none). Env PAPERCLIP_AGENT_BUDGET_CENTS. */
  agentBudgetCents: number;
  /** Host role → monthly budget in cents ("*" for the rest); empty = agentBudgetCents for everyone. Env PAPERCLIP_AGENT_BUDGETS. */
  agentBudgets: Record<string, number>;
  /** One agent per host role named here, asked by everyone with that role; null = one agent per person. Env PAPERCLIP_ROLE_AGENTS. */
  roleAgents: string[] | null;
  /** The chat bot people @-mention to ask their agent in a room (chat-ask.ts). Env PAPERCLIP_CHAT_BOT (default agent). */
  chatBot: string;
  /** Where Paperclip's http adapter calls the bridge, as Paperclip reaches this host. Env PAPERCLIP_BRIDGE_URL. */
  bridgeUrl: string;
  /** The bridge's T3 side, or null when PAPERCLIP_BRIDGE_T3 is unset (the bridge then answers 503). */
  bridge: BridgeSettings | null;
  /** The client named on cost rows sent to the spend block ("" = none). Env PAPERCLIP_SPEND_CLIENT. */
  spendClient: string;
  /** The zone that decides a cost's day. Env PAPERCLIP_TIME_ZONE, else SPEND_TIME_ZONE, else UTC. */
  timeZone: string;
  /** The header the sso block's gate names the person in: x-<SSO_ID_PREFIX>-user (default x-blocks-user). */
  gateUserHeader: string;
};

export type PaperclipSettingsInput = Partial<PaperclipSettings>;

/** This block's route in the host that claims an ask once (server.ts); a host lets it past its session guard. */
export const ASK_CLAIM_PATH = "/api/b/paperclip/asks/claim";

/** CEO owns the company; every other role operates it; a bot gets nothing. A host sets its own with PAPERCLIP_ROLE_MAP. */
export const DEFAULT_ROLE_MAP = "CEO:owner,BOT:,*:operator";
export const PAPERCLIP_ROLES = ["owner", "admin", "operator", "viewer"] as const;

type Env = Record<string, string | undefined>;

function unquote(value: string | undefined): string | undefined {
  const text = value?.trim();
  if (!text) return undefined;
  const m = /^(["'])(.*)\1$/s.exec(text);
  return (m ? m[2]!.trim() : text) || undefined;
}

/** "CEO:owner,BOT:,*:operator" → { CEO: "owner", BOT: null, "*": "operator" }. */
export function parseRoleMap(text: string): Record<string, string | null> {
  const map: Record<string, string | null> = {};
  for (const pair of text.split(",").map((p) => p.trim()).filter(Boolean)) {
    const i = pair.indexOf(":");
    if (i <= 0) throw new Error(`PAPERCLIP_SETTINGS: PAPERCLIP_ROLE_MAP entry "${pair}" is not role:paperclip-role`);
    const role = pair.slice(0, i).trim();
    const to = pair.slice(i + 1).trim().toLowerCase();
    if (to && !(PAPERCLIP_ROLES as readonly string[]).includes(to))
      throw new Error(`PAPERCLIP_SETTINGS: PAPERCLIP_ROLE_MAP gives ${role} "${to}"; use one of ${PAPERCLIP_ROLES.join(", ")} or nothing`);
    map[role] = to || null;
  }
  return map;
}

/** The Paperclip role a host person gets: their first role the map names, else the map's "*", else none. */
export function paperclipRole(map: Record<string, string | null>, roles: string[]): string | null {
  for (const r of roles) if (r in map) return map[r] ?? null;
  return map["*"] ?? null;
}

/** "CEO:5000,*:500" → { CEO: 5000, "*": 500 }: a monthly budget in cents per host role. */
export function parseBudgets(text: string): Record<string, number> {
  const map: Record<string, number> = {};
  for (const pair of text.split(",").map((p) => p.trim()).filter(Boolean)) {
    const i = pair.indexOf(":");
    if (i <= 0) throw new Error(`PAPERCLIP_SETTINGS: PAPERCLIP_AGENT_BUDGETS entry "${pair}" is not role:cents`);
    const cents = Number(pair.slice(i + 1).trim());
    if (!Number.isInteger(cents) || cents < 0) throw new Error(`PAPERCLIP_SETTINGS: PAPERCLIP_AGENT_BUDGETS gives ${pair.slice(0, i)} "${pair.slice(i + 1)}"; use a whole number of cents`);
    map[pair.slice(0, i).trim()] = cents;
  }
  return map;
}

/** "CEO, SALES" → ["CEO", "SALES"]; empty = null. */
function roleList(text: string | undefined): string[] | null {
  const roles = [...new Set((text ?? "").split(",").map((r) => r.trim()).filter(Boolean))];
  for (const r of roles) if (!/^[A-Za-z0-9_-]{1,40}$/.test(r)) throw new Error(`PAPERCLIP_SETTINGS: PAPERCLIP_ROLE_AGENTS names "${r}", not a role`);
  return roles.length ? roles : null;
}

/** A chat bot's name, as the chat block takes them: a-z, 0-9 and dashes, 2 to 32. */
function chatBot(name: string): string {
  if (!/^[a-z0-9][a-z0-9-]{1,31}$/.test(name)) throw new Error(`PAPERCLIP_SETTINGS: PAPERCLIP_CHAT_BOT "${name}" is not a chat bot name (a-z, 0-9, -, 2 to 32)`);
  return name;
}

/** A person's (or a role's) monthly budget: their first role the budgets name, else "*", else the one budget for everyone. */
export function budgetFor(s: Pick<PaperclipSettings, "agentBudgets" | "agentBudgetCents">, roles: string[]): number {
  for (const r of roles) if (r in s.agentBudgets) return s.agentBudgets[r]!;
  return s.agentBudgets["*"] ?? s.agentBudgetCents;
}

/** The person settings: all four or none; folders absolute, the people's outside the bridge's own T3 project. */
function personBridge(text: (name: string) => string | undefined, project: string): PersonBridge | null {
  const v = {
    osTokenUrl: text("PAPERCLIP_BRIDGE_OS_TOKEN_URL"), osMcpUrl: text("PAPERCLIP_BRIDGE_OS_MCP_URL"),
    peopleDir: text("PAPERCLIP_BRIDGE_PEOPLE_DIR")?.replace(/\/+$/, ""), relayUrl: text("PAPERCLIP_BRIDGE_RELAY_URL")?.replace(/\/+$/, ""),
  };
  const set = Object.values(v).filter(Boolean).length;
  if (!set) return null;
  if (set < 4) throw new Error("PAPERCLIP_SETTINGS: set PAPERCLIP_BRIDGE_OS_TOKEN_URL, _OS_MCP_URL, _PEOPLE_DIR and _RELAY_URL together");
  const osTokenEndUrl = text("PAPERCLIP_BRIDGE_OS_TOKEN_END_URL") ?? `${v.osTokenUrl!.replace(/\/+$/, "")}/ket-thuc`;
  const osClaimUrl = text("PAPERCLIP_BRIDGE_OS_CLAIM_URL") ?? `${/^https?:\/\/[^/\s]+/.exec(v.osTokenUrl!)?.[0] ?? ""}${ASK_CLAIM_PATH}`;
  for (const [name, url] of [["OS_TOKEN_URL", v.osTokenUrl], ["OS_TOKEN_END_URL", osTokenEndUrl], ["OS_CLAIM_URL", osClaimUrl], ["OS_MCP_URL", v.osMcpUrl], ["RELAY_URL", v.relayUrl]] as const)
    if (!/^https?:\/\/[^/\s]+(\/\S*)?$/.test(url!)) throw new Error(`PAPERCLIP_SETTINGS: PAPERCLIP_BRIDGE_${name} must be an http(s) URL`);
  if (!v.peopleDir!.startsWith("/")) throw new Error("PAPERCLIP_SETTINGS: PAPERCLIP_BRIDGE_PEOPLE_DIR must be an absolute path");
  // T3 reads a path inside a project as that project, so a person's folder there would run in the bridge's own.
  if (`${v.peopleDir}/`.startsWith(`${project.replace(/\/+$/, "")}/`))
    throw new Error("PAPERCLIP_SETTINGS: PAPERCLIP_BRIDGE_PEOPLE_DIR must be outside PAPERCLIP_BRIDGE_PROJECT (T3 reads a path inside a project as that project)");
  return { osTokenUrl: v.osTokenUrl!, osTokenEndUrl, osClaimUrl, osMcpUrl: v.osMcpUrl!, peopleDir: v.peopleDir!, relayUrl: v.relayUrl! };
}

const origin = (name: string, value: string): string => {
  const v = value.replace(/\/+$/, "");
  if (!/^https?:\/\/[^/\s]+$/.test(v)) throw new Error(`PAPERCLIP_SETTINGS: ${name} must be an origin (scheme://host[:port])`);
  return v;
};

/** The settings in force, or null when the block is off (PAPERCLIP_PUBLIC_URL or PAPERCLIP_SYNC_SECRET unset). */
export function paperclipSettings(input: PaperclipSettingsInput = {}, env: Env = process.env): PaperclipSettings | null {
  const text = (name: string) => unquote(env[name]);
  const publicUrl = input.publicUrl ?? text("PAPERCLIP_PUBLIC_URL");
  const syncSecret = input.syncSecret ?? text("PAPERCLIP_SYNC_SECRET");
  if (!publicUrl || !syncSecret) return null;
  if (syncSecret.length < 32) throw new Error("PAPERCLIP_SETTINGS: PAPERCLIP_SYNC_SECRET must be 32 or more characters");
  const url = (input.url ?? text("PAPERCLIP_URL") ?? "http://paperclip:3100").replace(/\/+$/, "");
  if (!/^https?:\/\/[^/\s]+(\/.*)?$/.test(url)) throw new Error("PAPERCLIP_SETTINGS: PAPERCLIP_URL must be an http(s) URL");
  const users = input.syncUsers !== undefined ? input.syncUsers : text("PAPERCLIP_SYNC_USERS")?.split(",").map((u) => u.trim()).filter(Boolean) ?? null;
  const budget = input.agentBudgetCents ?? Number(text("PAPERCLIP_AGENT_BUDGET_CENTS") ?? 0);
  if (!Number.isInteger(budget) || budget < 0) throw new Error("PAPERCLIP_SETTINGS: PAPERCLIP_AGENT_BUDGET_CENTS must be a whole number of cents");
  const t3 = text("PAPERCLIP_BRIDGE_T3")?.split(/\s+/).filter(Boolean) ?? [];
  let bridge: BridgeSettings | null = input.bridge !== undefined ? input.bridge : null;
  if (input.bridge === undefined && t3.length) {
    const project = text("PAPERCLIP_BRIDGE_PROJECT") ?? "";
    if (!project.startsWith("/")) throw new Error("PAPERCLIP_SETTINGS: PAPERCLIP_BRIDGE_PROJECT must be an absolute path (T3 resolves a relative one on its own server)");
    const timeoutS = Number(text("PAPERCLIP_BRIDGE_TIMEOUT_S") ?? 240);
    if (!Number.isInteger(timeoutS) || timeoutS < 10 || timeoutS > 280)
      throw new Error("PAPERCLIP_SETTINGS: PAPERCLIP_BRIDGE_TIMEOUT_S must be 10 to 280 seconds");
    bridge = {
      t3,
      baseDir: text("PAPERCLIP_BRIDGE_T3_BASE_DIR") ?? "",
      project,
      provider: text("PAPERCLIP_BRIDGE_PROVIDER") ?? "",
      model: text("PAPERCLIP_BRIDGE_MODEL") ?? "",
      timeoutS,
      transcripts: text("PAPERCLIP_BRIDGE_TRANSCRIPTS") ?? "",
      person: personBridge(text, project),
    };
    if (!!bridge.provider !== !!bridge.model) throw new Error("PAPERCLIP_SETTINGS: set PAPERCLIP_BRIDGE_PROVIDER and PAPERCLIP_BRIDGE_MODEL together");
  }
  return {
    url,
    publicUrl: origin("PAPERCLIP_PUBLIC_URL", publicUrl),
    syncSecret,
    emailDomain: input.emailDomain ?? text("PAPERCLIP_EMAIL_DOMAIN") ?? "example.invalid",
    companyName: input.companyName ?? text("PAPERCLIP_COMPANY_NAME") ?? text("SPEND_HOST_NAME") ?? text("DOCS_HOST_NAME") ?? "Agency OS",
    roleMap: input.roleMap ?? parseRoleMap(text("PAPERCLIP_ROLE_MAP") ?? DEFAULT_ROLE_MAP),
    syncUsers: users && users.length ? users : null,
    agentBudgetCents: budget,
    agentBudgets: input.agentBudgets ?? parseBudgets(text("PAPERCLIP_AGENT_BUDGETS") ?? ""),
    roleAgents: input.roleAgents !== undefined ? input.roleAgents : roleList(text("PAPERCLIP_ROLE_AGENTS")),
    chatBot: chatBot(input.chatBot ?? text("PAPERCLIP_CHAT_BOT") ?? "agent"),
    bridgeUrl: input.bridgeUrl ?? text("PAPERCLIP_BRIDGE_URL") ?? "http://api:3001/paperclip/bridge/run",
    bridge,
    spendClient: input.spendClient ?? text("PAPERCLIP_SPEND_CLIENT") ?? "",
    timeZone: input.timeZone ?? text("PAPERCLIP_TIME_ZONE") ?? text("SPEND_TIME_ZONE") ?? "UTC",
    // The sso block's own rule for its prefix, so the two always agree.
    gateUserHeader: input.gateUserHeader ?? `x-${(text("SSO_ID_PREFIX") ?? "blocks").toLowerCase().replace(/[^a-z0-9]/g, "") || "blocks"}-user`,
  };
}
