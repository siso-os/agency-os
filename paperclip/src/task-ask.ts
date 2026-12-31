// The ask itself, without a room. A Paperclip task for the agent a person asks (their role's with PAPERCLIP_ROLE_AGENTS,
// else their own), made AS that person (their Paperclip account: the task is theirs, private) and signed with an ask
// stamp (person.ts), so the bridge claims it and runs it with their token; noted on the asks ledger (schema paperclip)
// before the agent is given it; then watched for the agent's comment and the task's end, and the run's tokens and worth
// noted on the row, counted against the person who asked. The rooms use it (chat-ask.ts); so does a caller with no room
// in the host's own processes that holds the block's settings (a writer on a worker, say), naming its own
// `room` and `message` for the stamp and the row.
import type { BlockUser } from "@siso-blocks/host";
import { Paperclip, PaperclipError, cookieHeader, listOf, passwordFor, type As } from "./api.ts";
import { SYNC_USERNAME, emailOf } from "./plan.ts";
import { ASK_ANSWER_MARKER, askText, stampOf, subjectOf } from "./person.ts";
import type { PaperclipSettings } from "./settings.ts";

export { Paperclip } from "./api.ts";
export { paperclipSettings } from "./settings.ts";

export type Pool = { query(sql: string, params?: unknown[]): Promise<{ rows: any[] }> };
/** Where an ask comes from: the stamp signs both, the row keeps both. `title`: the task's title instead of the question's
 *  first line, room and message (Paperclip hands back an open task with the same title, so it must be unique). */
export type AskFrom = { room: string; message: string; title?: string };
export type Started = { issueId: string; task: string; agentId: string; agentName: string; paused: boolean; as: As };
export type NotStarted = { none: "noAccount" | "noAgent" | "paused"; agentName?: string };
export type Cost = { inputTokens: number; cachedInputTokens: number; outputTokens: number; worthCents: number };
/** How a watched ask ended; `said` is the agent's comment (null: none came); `broke`: the watch itself failed. */
export type Ended = { status: "answered" | "failed" | "late"; said: string | null; cost: Cost | null; broke?: boolean };
export type TaskAskDeps = {
  pool: Pool | null; log?: (e: Record<string, unknown>) => void; wait?: (ms: number) => Promise<void>; pollMs?: number; deadlineMs?: number;
  /** Once the agent's comment shows, how long the watch reads the task for its end (done or cancelled), and how often:
   *  the bridge comments first and closes the task after (default 10 s, every 1 s). */
  settleMs?: number; settlePollMs?: number;
};

export class TaskAsk {
  private readonly pc: Paperclip;
  private readonly s: PaperclipSettings;
  private readonly pool: Pool | null;
  private readonly log: (e: Record<string, unknown>) => void;
  private readonly wait: (ms: number) => Promise<void>;
  private readonly pollMs: number;
  readonly deadlineMs: number;
  private readonly settleMs: number;
  private readonly settlePollMs: number;
  constructor(pc: Paperclip, s: PaperclipSettings, deps: TaskAskDeps) {
    this.pc = pc;
    this.s = s;
    this.pool = deps.pool;
    this.log = deps.log ?? ((e) => console.log(JSON.stringify(e)));
    this.wait = deps.wait ?? ((ms) => new Promise((done) => setTimeout(done, ms)));
    this.pollMs = deps.pollMs ?? 4000;
    // The bridge's longest run, Paperclip's wait for it, and a margin.
    this.deadlineMs = deps.deadlineMs ?? ((s.bridge?.timeoutS ?? 240) + 90) * 1000;
    this.settleMs = deps.settleMs ?? 10_000;
    this.settlePollMs = deps.settlePollMs ?? 1000;
  }

  /** The agent this person asks: their role's (the first of their roles with one), else their own. */
  private agentFor(user: BlockUser, account: string, agents: any[]): any | null {
    const role = this.s.roleAgents ? user.roles.find((r) => this.s.roleAgents!.includes(r)) : null;
    if (this.s.roleAgents && !role) return null;
    const mine = agents.filter((a) => {
      const subject = subjectOf(this.s.syncSecret, a);
      return subject && (role ? "role" in subject && subject.role === role : "login" in subject && subject.login === user.username && subject.userId === account);
    });
    // One the sync paused (moved off the bridge, made again) stays marked: the working one goes first.
    return mine.find((a) => !["paused", "terminated"].includes(String(a.status))) ?? mine[0] ?? null;
  }

  /**
   * Makes the task and gives it to the agent: signs in as the person, finds their agent, makes a private stamped task
   * (unassigned), lets the agent and the sync's account into the asker's private project, notes the ask, then assigns
   * it, which wakes the agent. Nothing is made for a person with no Paperclip account or no agent, nor, with
   * `refusePaused`, for a paused agent. Throws PaperclipError when Paperclip refuses a step.
   */
  async start(user: BlockUser, from: AskFrom, question: string, opts: { refusePaused?: boolean } = {}): Promise<Started | NotStarted> {
    // The person's own session: the task is theirs (createdByUserId) and private, so only they and the agent read it.
    const signed = await this.pc.signIn(emailOf(user.username, this.s.emailDomain), passwordFor(this.s.syncSecret, user.username));
    const account = String(signed.data?.user?.id ?? "");
    if (signed.status !== 200 || !signed.cookies.length || !account) return { none: "noAccount" };
    const as: As = { cookie: cookieHeader(signed.cookies) };
    const company = listOf(await this.pc.must("list companies", "GET", "/api/companies", { as }), "companies").find((c) => c?.name === this.s.companyName);
    const agent = company ? this.agentFor(user, account, listOf(await this.pc.must("list agents", "GET", `/api/companies/${company.id}/agents`, { as }), "agents")) : null;
    if (!company || !agent) return { none: "noAgent" };
    const paused = ["paused", "terminated"].includes(String(agent.status));
    if (paused && opts.refusePaused) return { none: "paused", agentName: String(agent.name) };
    const title = from.title ?? `${(question.split("\n")[0] || "?").slice(0, 60)} · #${from.room} ${from.message.slice(0, 8)}`;
    const words = [question, "", `Asked in #${from.room} by ${user.username}.`].join("\n");
    // The stamp signs these exact words too (askText): a task whose words change after is no one's ask.
    const stamp = stampOf(this.s.syncSecret, { login: user.username, account, agentId: String(agent.id), room: from.room, message: from.message, text: askText(title, words) });
    // Made unassigned: assigning wakes the agent, which may happen only once it can work there (below).
    const body = { title, description: `${words}\n${stamp}`, status: "todo", visibility: "private" };
    // Private, or no task at all: the bridge takes an ask as the host's word that the task is private (asker.ts).
    const made = await this.pc.call("POST", `/api/companies/${company.id}/issues`, { as, body });
    if (made.status !== 200 && made.status !== 201) throw new PaperclipError(made.status, "make the private task", made.data);
    const issue = made.data?.issue ?? made.data;
    const issueId = String(issue.id);
    const task = String(issue.identifier ?? issueId);
    // Paperclip files a private task in the asker's own private project ("My private tasks"), which only its access
    // members may read (2026.1106.0). Let in, by the asker (the project's owner): the agent, whose run reads the
    // project as itself and as the asker (assertTaskWorkspaceSourceProjectAccess); and the sync's account, for
    // whom the agent's key acts (its maker), so the bridge may check the task out, comment and close it.
    if (!issue.projectId) throw new PaperclipError(made.status, "make the private task", "Paperclip filed it in no project");
    await this.admit(as, String(issue.projectId), [{ subjectType: "agent", subjectId: String(agent.id) }, { subjectType: "user", subjectId: await this.syncAccount(as, String(company.id)) }]);
    await this.pool?.query(
      "INSERT INTO paperclip.asks (issue_id, identifier, login, agent_id, agent, room, message_id) VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (issue_id) DO NOTHING",
      [issueId, task, user.username, String(agent.id), String(agent.name ?? agent.id), from.room, from.message],
    );
    // Now given to the agent, which wakes it; the ask's row is already there for the bridge's claim.
    await this.pc.must("give the task to the agent", "PATCH", `/api/issues/${issueId}`, { as, body: { assigneeAgentId: agent.id } });
    this.log({ event: "paperclip.ask", login: user.username, agentId: agent.id, issueId, room: from.room });
    return { issueId, task, agentId: String(agent.id), agentName: String(agent.name), paused, as };
  }

  /** The sync's own account (its user id), from the company's people as the asker sees them. */
  private async syncAccount(as: As, companyId: string): Promise<string> {
    const email = emailOf(SYNC_USERNAME, this.s.emailDomain);
    const people = listOf(await this.pc.must("read the company's people", "GET", `/api/companies/${companyId}/user-directory`, { as }), "users");
    const sync = people.find((p) => String(p?.user?.email ?? "").toLowerCase() === email);
    if (!sync?.principalId) throw new PaperclipError(200, "find the sync's account", `${email} is not one of the company's people`);
    return String(sync.principalId);
  }

  /** Makes each one an access member of the asker's private project (idempotent at Paperclip), then reads them back. */
  private async admit(as: As, projectId: string, who: Array<{ subjectType: "agent" | "user"; subjectId: string }>): Promise<void> {
    const members = `/api/projects/${projectId}/access-members`;
    for (const one of who) await this.pc.must("let them into the asker's private project", "POST", members, { as, body: one, ok: [200, 201] });
    const read = listOf(await this.pc.must("read the private project's members", "GET", members, { as }), "members");
    const missing = who.filter((one) => !read.some((m) => m?.subjectType === one.subjectType && m?.subjectId === one.subjectId));
    if (missing.length)
      throw new PaperclipError(200, "read the private project's members back", `${missing.map((m) => `the ${m.subjectType} ${m.subjectId}`).join(" and ")} not among them`);
  }

  /**
   * Waits for the agent's comment on the task (the answer, or why the run did not finish) and hands it to `tell` once;
   * then notes on the ask's row how the task ended, once it has an end (endOf), with the task's cost summary. Every wait
   * counts toward the deadline. A `signal` that aborts ends the watch as broke, the row as it was.
   */
  async watch(started: Started, tell: (said: string) => Promise<void>, signal?: AbortSignal): Promise<Ended> {
    const { issueId, as, agentId } = started;
    let waited = 0;
    const pause = async (ms: number) => {
      if (signal?.aborted) throw new Error("the watch was stopped");
      await this.wait(ms);
      waited += ms;
    };
    let said: string | null = null;
    let completed = false;
    try {
      while (waited < this.deadlineMs) {
        await pause(this.pollMs);
        if (said === null) {
          const comments = listOf((await this.pc.call("GET", `/api/issues/${issueId}/comments`, { as })).data, "comments")
            // Paperclip attributes its own HTTP adapter summaries to the agent too.
            .filter((c) => c?.authorAgentId === agentId && typeof c.body === "string" &&
              c.metadata?.authorizationReason !== "internal_agent_write")
            .sort((a, b) => String(a.createdAt ?? "").localeCompare(String(b.createdAt ?? "")));
          const last = comments.findLast((c) => c.body.startsWith(ASK_ANSWER_MARKER)) ?? comments.at(-1);
          if (!last) continue;
          completed = last.body.startsWith(ASK_ANSWER_MARKER);
          const message = String(last.body);
          const reply = completed ? message.slice(ASK_ANSWER_MARKER.length) : message;
          await tell(reply);
          said = reply;
        }
        const status = await this.endOf(issueId, as, pause, completed);
        if (!status) continue;
        const c = (await this.pc.call("GET", `/api/issues/${issueId}/cost-summary`, { as })).data ?? {};
        const cost = { inputTokens: Number(c.inputTokens) || 0, cachedInputTokens: Number(c.cachedInputTokens) || 0, outputTokens: Number(c.outputTokens) || 0, worthCents: Number(c.costCentsExact ?? c.costCents) || 0 };
        await this.pool?.query(
          `UPDATE paperclip.asks SET status = $2, answered_at = now(), input_tokens = $3, cached_input_tokens = $4, output_tokens = $5, worth_cents = $6 WHERE issue_id = $1`,
          [issueId, status, cost.inputTokens, cost.cachedInputTokens, cost.outputTokens, cost.worthCents],
        );
        return { status, said, cost };
      }
      // Told: the agent's comment came, but the run held the task past the deadline. The row says late.
      if (said !== null) this.log({ event: "paperclip.ask.no_end", issueId });
      await this.pool?.query("UPDATE paperclip.asks SET status = 'late' WHERE issue_id = $1", [issueId]);
      return { status: "late", said, cost: null };
    } catch (e) {
      this.log({ event: "paperclip.ask.watch_failed", issueId, why: String((e as Error)?.message ?? e).slice(0, 200) });
      return { status: "late", said, cost: null, broke: true };
    }
  }

  /**
   * How the task ended, read after the agent's comment: done, answered; cancelled, or let go by the run (back to todo,
   * as the bridge does when a run did not finish), failed. The bridge comments first and closes the task after, so
   * the status is read until it is done or cancelled, up to settleMs; still in progress then, read once more. A task
   * still in progress, or whose status cannot be read, has no end yet. Paperclip recovery can hold a task in progress or return it to
   * todo before the bridge finishes. When the agent marked its comment complete, the original asker closes it.
   */
  private async endOf(issueId: string, as: As, pause: (ms: number) => Promise<void>, completed: boolean): Promise<"answered" | "failed" | null> {
    const read = async () => {
      const issue = (await this.pc.call("GET", `/api/issues/${issueId}`, { as })).data;
      return String((issue?.issue ?? issue)?.status ?? "");
    };
    const moving = (status: string) => status === "in_progress" || status === "";
    let status = await read();
    for (let waited = 0; status !== "done" && status !== "cancelled" && waited < this.settleMs; waited += this.settlePollMs) {
      await pause(this.settlePollMs);
      status = await read();
    }
    if (moving(status)) {
      await pause(this.settlePollMs);
      status = await read();
    }
    if (status === "done") return "answered";
    if (completed && (status === "todo" || status === "in_progress")) {
      await this.pc.must("close the completed ask", "PATCH", `/api/issues/${issueId}`, { as, body: { status: "done" } });
      return await read() === "done" ? "answered" : null;
    }
    return moving(status) ? null : "failed";
  }

  /** One ask from a caller with no room: made and watched; the agent's comment comes back as `said`. */
  async ask(user: BlockUser, from: AskFrom, question: string, signal?: AbortSignal): Promise<(Ended & { task: string }) | NotStarted> {
    const started = await this.start(user, from, question, { refusePaused: true });
    if ("none" in started) return started;
    return { ...(await this.watch(started, async () => {}, signal)), task: started.task };
  }
}
