// A run as the person who asked. Two signatures, both made with the sync secret, which only the host holds:
// - the agent's mark (metadata.sisoMark): whose agent it is, a role's ("role:SALES") or a person's; Paperclip lets
//   admins edit an agent's metadata, so the host believes only a mark it can check;
// - the ask stamp, the last line of a task the host made from a chat message ("ask:<payload>.<signature>"): who asked
//   (login and Paperclip account), which agent, from which room and message. The person cannot forge it, and the
//   bridge also checks that this person's account made the task, so a stamp copied onto another task is no one's.
// For one run the bridge asks the host for the asker's token (a sync-secret route), keeps it in memory only under a
// random handle, and writes the asker's T3 project an MCP entry naming the bridge's relay with that handle, never the
// token. The relay adds the token to each call on its way to the host's MCP server; when the run ends, however it
// ends, the host ends the token, the handle is dropped and the entry says "closed". So the token is on no disk, in no
// argv, prompt, log or Paperclip record, and the run's model never sees it.
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { chmodSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Fetch } from "./api.ts";
import type { PersonBridge } from "./settings.ts";

/** The MCP server's name in an asker's project: its tools are mcp__os__*. */
export const MCP_NAME = "os";

const sign = (secret: string, text: string) => createHmac("sha256", secret).update(text).digest("base64url");
/** Two strings compared in constant time (a secret against the one given). */
export const same = (a: string, b: string) => {
  const [x, y] = [Buffer.from(a), Buffer.from(b)];
  return x.length === y.length && timingSafeEqual(x, y);
};

/** An agent's subject: a role's agent, or one person's (their login and Paperclip account). */
export type Subject = { role: string } | { login: string; userId: string };
const subjectText = (s: Subject) => ("role" in s ? `role:${s.role}` : `person:${s.login}:${s.userId}`);

export function markOf(secret: string, agentId: string, subject: Subject): string {
  return sign(secret, `paperclip-agent:${agentId}:${subjectText(subject)}`);
}

/** The metadata keys an agent's subject and mark are kept under. */
export function markMetadata(secret: string, agentId: string, subject: Subject): Record<string, string> {
  const who: Record<string, string> = "role" in subject ? { sisoRole: subject.role } : { sisoUsername: subject.login, sisoAccount: subject.userId };
  return { ...who, sisoMark: markOf(secret, agentId, subject) };
}

/** Whose an agent (as Paperclip returns it) is, or null when its mark is missing or does not hold. */
export function subjectOf(secret: string, agent: { id: string; metadata?: unknown }): Subject | null {
  const m = (agent.metadata ?? {}) as Record<string, unknown>;
  const text = (v: unknown) => (typeof v === "string" && v ? v : null);
  const [role, login, userId, mark] = [text(m.sisoRole), text(m.sisoUsername), text(m.sisoAccount), text(m.sisoMark)];
  const subject: Subject | null = role ? { role } : login && userId ? { login, userId } : null;
  return subject && mark && same(mark, markOf(secret, agent.id, subject)) ? subject : null;
}

/**
 * Who asked, through which agent, from where, and what exactly (`text`: askText of the task's title and words): what
 * the host signs into a task it makes from a chat message. A task whose words change after is no one's ask.
 */
export type Ask = { login: string; account: string; agentId: string; room: string; message: string; text: string };

/** The hash of a task's exact words: its title and its text without the stamp line. */
export function askText(title: string | null | undefined, description: string | null | undefined): string {
  return createHash("sha256").update(`${String(title ?? "").trim()}\n${withoutStamp(description)}`).digest("base64url");
}

export function stampOf(secret: string, ask: Ask): string {
  const payload = Buffer.from(JSON.stringify([ask.login, ask.account, ask.agentId, ask.room, ask.message, ask.text])).toString("base64url");
  return `ask:${payload}.${sign(secret, `paperclip-ask:${payload}`)}`;
}

/** The ask a task's text carries on its last stamp line, or null when there is none or it does not hold. */
export function readStamp(secret: string, text: string | null | undefined): Ask | null {
  const line = (text ?? "").split("\n").map((l) => l.trim()).reverse().find((l) => l.startsWith("ask:"));
  const m = line ? /^ask:([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/.exec(line) : null;
  if (!m || !same(m[2]!, sign(secret, `paperclip-ask:${m[1]}`))) return null;
  try {
    const [login, account, agentId, room, message, text] = JSON.parse(Buffer.from(m[1]!, "base64url").toString("utf8"));
    return [login, account, agentId, room, message, text].every((v) => typeof v === "string" && v) ? { login, account, agentId, room, message, text } : null;
  } catch {
    return null;
  }
}

/** A task's text without its stamp line: what the run's model reads. */
export const withoutStamp = (text: string | null | undefined) => (text ?? "").split("\n").filter((l) => !l.trim().startsWith("ask:")).join("\n").trim();

/** An asker's T3 project folder: <peopleDir>/<login>, or a slug plus a hash when the login is not folder-safe. */
export function personProject(peopleDir: string, login: string): string {
  const slug = login.toLowerCase().replace(/[^a-z0-9._-]/g, "-").replace(/^\.+/, "-");
  return join(peopleDir, slug === login ? login : `${slug}-${createHash("sha256").update(login).digest("hex").slice(0, 8)}`);
}

/** The bridge adds this only to an authenticated agent comment carrying a completed OS ask. */
export const ASK_ANSWER_MARKER = "<!-- paperclip:answer -->\n";

type Live = { login: string; token: string | null; until: number };

/** The runs going on now, by handle. Held in memory only: a restart drops every handle, and with it every live run's tools. */
export class LiveRuns {
  private readonly runs = new Map<string, Live>();
  /** Asker folders already added as T3 projects by this process. */
  readonly projects = new Set<string>();
  /** Tasks being handled, including after Paperclip acknowledges the HTTP run. */
  readonly issues = new Set<string>();

  /** A handle for an asker's new run, or null while that person has one going (one task at a time each). */
  open(login: string, ttlMs: number, now = Date.now()): string | null {
    for (const [handle, r] of this.runs) {
      if (r.until <= now) this.runs.delete(handle);
      else if (r.login === login) return null;
    }
    const handle = randomBytes(32).toString("base64url");
    this.runs.set(handle, { login, token: null, until: now + ttlMs });
    return handle;
  }

  arm(handle: string, token: string): void {
    const r = this.runs.get(handle);
    if (r) r.token = token;
  }

  /** The live run a handle names, once it has its token; null for anything else. */
  take(handle: string, now = Date.now()): { login: string; token: string } | null {
    const r = this.runs.get(handle);
    if (!r || !r.token) return null;
    if (r.until <= now) {
      this.runs.delete(handle);
      return null;
    }
    return { login: r.login, token: r.token };
  }

  close(handle: string): void {
    this.runs.delete(handle);
  }
}

export class PersonTokenError extends Error {
  readonly status: number | null;
  constructor(status: number | null) {
    super(status ? `the host answered ${status}` : "the host did not answer");
    this.status = status;
  }
}

/** The host's two token routes, asked with the sync secret in X-Paperclip-Sync-Secret. */
const hostCall = (fetchImpl: Fetch, url: string, secret: string, body: unknown) =>
  fetchImpl(url, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json", "x-paperclip-sync-secret": secret },
    body: JSON.stringify(body),
    redirect: "manual",
    signal: AbortSignal.timeout(15_000),
  });

/** A run's token: the token itself, and the id the host ends it by. */
export type RunToken = { token: string; id: unknown };

/**
 * The asker's token for one run (the host's ask_v1 kind: their own rights at its MCP door), for `minutes` (1 to 30):
 * POST {ten_dang_nhap, phut} → {token, token_id, het_han}. A locked person, a login with no staff role, or the CEO (who
 * may hold no token) gets 403; an unknown login 404.
 */
export async function personToken(fetchImpl: Fetch, p: PersonBridge, secret: string, login: string, minutes: number): Promise<RunToken> {
  let res: Response;
  try {
    res = await hostCall(fetchImpl, p.osTokenUrl, secret, { ten_dang_nhap: login, phut: Math.min(30, Math.max(1, Math.ceil(minutes))) });
  } catch {
    throw new PersonTokenError(null);
  }
  const data: any = await res.json().catch(() => null);
  if ((res.status !== 200 && res.status !== 201) || typeof data?.token !== "string" || !data.token) throw new PersonTokenError(res.status);
  return { token: data.token, id: data.token_id ?? null };
}

/** Ends a run's token at the host (POST {token_id}); a failure is only logged: the token dies at its het_han anyway. */
export async function endToken(fetchImpl: Fetch, p: PersonBridge, secret: string, id: unknown, log: (e: Record<string, unknown>) => void): Promise<void> {
  const res = await hostCall(fetchImpl, p.osTokenEndUrl, secret, { token_id: id }).catch(() => null);
  if (!res || res.status >= 300) log({ event: "paperclip.bridge.token_not_ended", status: res?.status ?? null });
}

/**
 * Every tool a run could reach that is not the host's: T3's own MCP server (each T3 thread gets `t3-code`, pre-approved
 * by T3: it makes projects and starts threads anywhere on the Mac), and Claude Code's built-in tools. The built-ins are
 * Claude Code 2.1.329's list (the one T3 runs on the Mini), with the older names it still maps (Task, KillShell, ...) and
 * those of earlier versions. A name Claude Code does not have is inert in a deny list.
 */
export const NOT_THE_HOSTS_TOOLS = [
  "mcp__t3-code",
  "Agent", "Artifact", "ArtifactCheck", "ArtifactComments", "ArtifactData", "AskUserQuestion", "Bash", "BashOutput", "Brief",
  "ClaudeDesign", "CronCreate", "CronDelete", "CronList", "DesignSync", "Edit", "EndConversation", "EnterPlanMode",
  "EnterWorktree", "ExitPlanMode", "ExitWorktree", "Glob", "Grep", "KillBash", "KillShell", "LS", "ListAgents",
  "ListMcpResources", "ListMcpResourcesTool", "ListPeers", "LSP", "Monitor", "MultiEdit", "NotebookEdit", "NotebookRead",
  "OfferChromeSetup", "PowerShell", "Projects", "ProposeGoal", "propose_skills", "PushNotification", "Read",
  "ReadMcpResource", "ReadMcpResourceDir", "ReadMcpResourceDirTool", "ReadMcpResourceTool", "ReadNotifications",
  "RemoteTrigger", "REPL", "ReportFindings", "ScheduleWakeup", "SendFeedback", "SendMessage", "SendToProject",
  "SendToProjectContext", "SendUserFile", "SendUserMessage", "SetGoal", "ShareOnboardingGuide", "ShowOnboardingRolePicker",
  "Skill", "SlashCommand", "SubagentHandback", "Task", "TaskCreate", "TaskGet", "TaskList", "TaskOutput", "TaskStop",
  "TaskUpdate", "TodoRead", "TodoWrite", "ToolSearch", "WaitForMcpServers", "WebFetch", "WebSearch", "Workflow", "Write",
] as const;

/**
 * What a run in an asker's project may use: the host's tools (mcp__os__*) and nothing else. Every T3 thread runs as the
 * Mac user who owns the house's secrets, so no shell, no file, no web and no T3 for these runs, whatever their words ask.
 * T3 starts a thread in bypassPermissions (its full-access mode) unless the folder's Claude settings disable bypass;
 * with auto mode disabled too, T3 runs it in Claude's default mode (T3 0.1.11, resolveBypassAvailability). A deny rule
 * beats T3's own allowedTools. denyInsteadOfPrompting is set for a Claude Code that reads it here; 2.1.329 reads it from
 * user, --settings and managed settings only, so a tool neither allowed nor denied would wait for a click, and the run
 * time out: it fails, it does not leak.
 */
export const ASKER_SETTINGS = {
  enableAllProjectMcpServers: true,
  enabledMcpjsonServers: [MCP_NAME],
  disableAutoMode: "disable",
  permissions: {
    allow: [`mcp__${MCP_NAME}__*`],
    deny: NOT_THE_HOSTS_TOOLS,
    disableBypassPermissionsMode: "disable",
    disableAutoMode: "disable",
    denyInsteadOfPrompting: true,
  },
} as const;

/** The asker's project's MCP entry (the relay with the run's handle, or "closed") and the settings above. */
export function writeEntry(dir: string, relayUrl: string, handle: string | null): void {
  mkdirSync(join(dir, ".claude"), { recursive: true, mode: 0o700 });
  const write = (path: string, data: unknown) => {
    writeFileSync(path, JSON.stringify(data, null, 2) + "\n", { mode: 0o600 });
    chmodSync(path, 0o600);
  };
  write(join(dir, ".mcp.json"), { mcpServers: { [MCP_NAME]: { type: "http", url: `${relayUrl}/${handle ?? "closed"}` } } });
  write(join(dir, ".claude", "settings.json"), ASKER_SETTINGS);
}

/**
 * Claims the ask behind a task at the host, once: POST {issue_id, ten_dang_nhap} with the sync secret. True when this
 * run is the first for that task's ask (its asks row was still unused), false when it is not: 409 (used, answered,
 * another login's), or 404 still after waitMs (the host writes the row once Paperclip has made the task, and Paperclip
 * can wake the agent first, so a 404 is asked again every stepMs until then).
 */
export async function claimAsk(fetchImpl: Fetch, p: PersonBridge, secret: string, issueId: string, login: string, waitMs = 5000, stepMs = 500): Promise<boolean> {
  for (let waited = 0; ; waited += stepMs) {
    let res: Response;
    try {
      res = await hostCall(fetchImpl, p.osClaimUrl, secret, { issue_id: issueId, ten_dang_nhap: login });
    } catch {
      throw new PersonTokenError(null);
    }
    if (res.status === 200) return true;
    if (res.status === 409) return false;
    if (res.status !== 404) throw new PersonTokenError(res.status);
    if (waited >= waitMs) return false;
    await new Promise((done) => setTimeout(done, stepMs));
  }
}

const PASS_IN = ["content-type", "accept", "mcp-session-id", "mcp-protocol-version", "last-event-id"];
const PASS_OUT = ["content-type", "mcp-session-id", "cache-control"];

/** One MCP call from a run's Claude to the host's MCP server, with the run's token. A dead or made-up handle: 404. */
export async function relayMcp(live: LiveRuns, osMcpUrl: string, handle: string, req: Request, fetchImpl: Fetch): Promise<Response> {
  const run = live.take(handle);
  if (!run) return Response.json({ error: "no run holds this handle" }, { status: 404 });
  const headers: Record<string, string> = { authorization: `Bearer ${run.token}` };
  for (const name of PASS_IN) {
    const v = req.headers.get(name);
    if (v) headers[name] = v;
  }
  let res: Response;
  try {
    res = await fetchImpl(osMcpUrl, { method: req.method, headers, body: ["GET", "HEAD"].includes(req.method) ? undefined : await req.arrayBuffer(), redirect: "manual" });
  } catch {
    return Response.json({ error: "the host's MCP server did not answer" }, { status: 502 });
  }
  const out = new Headers();
  for (const name of PASS_OUT) {
    const v = res.headers.get(name);
    if (v) out.set(name, v);
  }
  return new Response(res.body, { status: res.status, headers: out });
}
