// The T3 bridge: Paperclip's http adapter POSTs a run here ({agentId, runId, context}); the bridge checks the caller
// with the agent's own key (GET /api/agents/me must name that agent), takes the run's task, runs it as one
// `t3 thread start --wait --json` in the bridge's T3 project, posts the reply as the task's comment, closes the task and
// records the run's cost. A run with no task does nothing ("nothing runs without a task"). The answer to Paperclip is
// may be acknowledged before a long run finishes, so the task and the run can close at different times.
import { spawn } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { Paperclip, PaperclipError, type As, type Fetch } from "./api.ts";
import { asAsker, endAsker, type Asker } from "./asker.ts";
import { ASK_ANSWER_MARKER, LiveRuns, MCP_NAME, subjectOf, withoutStamp } from "./person.ts";
import type { BridgeSettings } from "./settings.ts";

/** Where the bridge's cost events say they came from. The cost feed skips them: the seat's own transcript is already counted (token-ledger). */
export const BRIDGE_BILLER = "t3-bridge";

export type T3Result = { threadId: string | null; status: string; reply: string; error: string | null };
export type T3Runner = (argv: string[], input: string, timeoutS: number) => Promise<{ code: number | null; stdout: string; stderr: string; timedOut: boolean }>;

/** The CLI's environment: PATH, HOME and T3's own variables, nothing of the bridge's (its sync secret above all). */
export function t3Env(env: Record<string, string | undefined>): Record<string, string> {
  return Object.fromEntries(Object.entries(env).filter((e): e is [string, string] => e[1] !== undefined && (e[0] === "PATH" || e[0] === "HOME" || e[0].startsWith("T3CODE_"))));
}

/** Runs the CLI with the prompt on stdin, killing it at the time limit. */
export const spawnT3: T3Runner = (argv, input, timeoutS) =>
  new Promise((resolve) => {
    const child = spawn(argv[0]!, argv.slice(1), { stdio: ["pipe", "pipe", "pipe"], env: t3Env(process.env) });
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGTERM");
    }, timeoutS * 1000);
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr = (stderr + d).slice(-4000)));
    // The CLI can exit before reading stdin. Keep its exit status and stderr instead of crashing the bridge.
    child.stdin.on("error", (e) => { stderr = (`${e.message}\n${stderr}`).slice(-4000); });
    child.on("error", (e) => {
      clearTimeout(timer);
      resolve({ code: null, stdout, stderr: String(e.message), timedOut });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code, stdout, stderr, timedOut });
    });
    child.stdin.end(input);
  });

/** The argv for one run. The project is an absolute path: a relative one resolves on T3's server, not here. */
export function t3Argv(b: BridgeSettings, title: string, project = b.project): string[] {
  return [
    ...b.t3,
    "thread", "start",
    ...(b.baseDir ? ["--base-dir", b.baseDir] : []),
    "--wait", "--json",
    ...(b.provider ? ["--provider", b.provider, "--model", b.model] : []),
    "--title", title.slice(0, 80),
    project,
    "-",
  ];
}

/** The last line of the CLI's output that is its JSON answer. */
export function parseT3(stdout: string): T3Result | null {
  for (const line of stdout.trim().split("\n").reverse()) {
    try {
      const d = JSON.parse(line);
      if (d && typeof d === "object" && "status" in d)
        return { threadId: d.threadId ?? null, status: String(d.status), reply: typeof d.reply === "string" ? d.reply : "", error: d.error ? String(d.error) : null };
    } catch {
      /* not the JSON line */
    }
  }
  return null;
}

export function promptFor(issue: { identifier?: string | null; title?: string; description?: string | null }, runId: string, login?: string): string {
  return [
    `Paperclip task ${issue.identifier ?? ""}: ${issue.title ?? "(no title)"}`.trim(),
    "",
    issue.description?.trim() || "(no description)",
    "",
    ...(login
      ? [`You act as ${login}. Work in the host's system only through its "${MCP_NAME}" tools: they carry ${login}'s own rights, and a change you make there is a proposal someone else approves.`]
      : []),
    "Answer the task. Your last message is posted to the task as its answer and the task is then closed.",
    `(Paperclip run ${runId})`,
  ].join("\n");
}

// Claude list prices, milli-USD per 1M tokens (rate USD * 1000): input, cache write (5 min), cache write (1 h), cache read, output.
// Because 1 USD = 100 cents = 10^6 ten-thousandths of a cent (cents * 1e4), tokens * rateUsd equals cents * 1e4 directly.
// Scaling rates by 1000 keeps every table value an exact BigInt (smallest rate step is $0.001 / 1M tokens).
// The same table token-ledger prices plan-seat tokens with (agents/harness/scripts/token-where.py RATES, read 15 Nov 2026).
// What the run was worth, never money spent: the bridge's runs are plan runs.
const RATE_SCALE = 1000n;
const CENTS_SCALE = 10_000n;
const RATES_MILLI_USD: Array<[string, [bigint, bigint, bigint, bigint, bigint]]> = [
  ["fable-5-2", [8000n, 10000n, 16000n, 200n, 40000n]],
  ["fable", [10000n, 12500n, 20000n, 250n, 50000n]],
  ["opus-5", [4000n, 5000n, 8000n, 200n, 20000n]],
  ["opus", [5000n, 6250n, 10000n, 500n, 25000n]],
  ["sonnet-5", [2000n, 2500n, 4000n, 100n, 10000n]],
  ["sonnet", [3000n, 3750n, 6000n, 300n, 15000n]],
  ["haiku-5", [100n, 125n, 200n, 10n, 500n]],
  ["haiku", [1000n, 1250n, 2000n, 100n, 5000n]],
];

/** Formats integer ten-thousandths of a cent (cents * 10_000) as a fixed 4-decimal string without float toFixed(). */
export function formatCents4(scaled: bigint): string {
  const neg = scaled < 0n;
  const abs = neg ? -scaled : scaled;
  const whole = abs / CENTS_SCALE;
  const frac = (abs % CENTS_SCALE).toString().padStart(4, "0");
  return `${neg ? "-" : ""}${whole}.${frac}`;
}

export type RunCost = { model: string; input: number; cacheRead: number; cacheWrite: number; output: number; cents: number; priced: boolean };

/** Sums one Claude transcript's usage (each message once) at list price, returning exact integer micro-cents (cents * 10_000). */
export function priceTranscriptScaled(lines: string[]): { cost: RunCost; centsScaled: bigint } {
  const seen = new Set<string>();
  const t = { model: "", input: 0, cacheRead: 0, w5: 0, w1: 0, output: 0 };
  for (const line of lines) {
    let d: any;
    try {
      d = JSON.parse(line);
    } catch {
      continue;
    }
    const m = d?.message;
    if (d?.type !== "assistant" || !m?.usage) continue;
    const id = `${m.id ?? ""}|${d.requestId ?? ""}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const u = m.usage;
    t.model = m.model || t.model;
    t.input += u.input_tokens ?? 0;
    t.cacheRead += u.cache_read_input_tokens ?? 0;
    const w = u.cache_creation_input_tokens ?? 0;
    const w1 = u.cache_creation?.ephemeral_1h_input_tokens ?? 0;
    t.w1 += w1;
    t.w5 += Math.max(0, w - w1);
    t.output += u.output_tokens ?? 0;
  }
  const rate = RATES_MILLI_USD.find(([k]) => t.model.toLowerCase().includes(k))?.[1];
  const raw = rate
    ? BigInt(t.input) * rate[0] + BigInt(t.w5) * rate[1] + BigInt(t.w1) * rate[2] + BigInt(t.cacheRead) * rate[3] + BigInt(t.output) * rate[4]
    : 0n;
  // Half-up rounding from milli-(1e-4 cent) to integer ten-thousandths of a cent.
  const centsScaled = (raw + RATE_SCALE / 2n) / RATE_SCALE;
  const cost: RunCost = {
    model: t.model,
    input: t.input,
    cacheRead: t.cacheRead,
    cacheWrite: t.w5 + t.w1,
    output: t.output,
    cents: Number(centsScaled) / 1e4,
    priced: !!rate && seen.size > 0,
  };
  return { cost, centsScaled };
}

/** Sums one Claude transcript's usage (each message once) at list price. */
export function priceTranscript(lines: string[]): RunCost {
  return priceTranscriptScaled(lines).cost;
}

/** Claude names a project's transcript folder after its path, every character that is not a letter or digit as "-". */
export const transcriptDir = (projects: string, project: string) => join(projects, project.replace(/[^a-zA-Z0-9]/g, "-"));

/** The run's transcript: the newest file written since the run began that names the run. */
export function findTranscript(dir: string, runId: string, since: number): string[] | null {
  let names: string[];
  try {
    names = readdirSync(dir).filter((n) => n.endsWith(".jsonl"));
  } catch {
    return null;
  }
  const fresh = names
    .map((n) => ({ path: join(dir, n), mtime: statSync(join(dir, n)).mtimeMs }))
    .filter((f) => f.mtime >= since - 5_000)
    .sort((a, b) => b.mtime - a.mtime);
  for (const f of fresh) {
    const text = readFileSync(f.path, "utf8");
    if (text.includes(runId)) return text.split("\n");
  }
  return null;
}

export type Task = { id: string; identifier: string | null; title: string; description: string | null; status: string };
/**
 * The task as Paperclip's invoke carries it: context.paperclipWake.issue, which Paperclip reads from its own database
 * (2026.1106.0, buildPaperclipWakePayload: id, identifier, title, description up to 12 000 characters, status). The
 * bridge reads no task through the agent's key: that key acts for the user who made it (the sync's account), not the
 * asker, so Paperclip's privacy refuses it an asker's private task. null: not this run's task, or its words cut.
 */
export function taskOfInvoke(payload: any, issueId: string): Task | null {
  const t = payload?.context?.paperclipWake?.issue;
  if (!t || t.id !== issueId || t.descriptionTruncated === true || typeof t.title !== "string") return null;
  return { id: t.id, identifier: typeof t.identifier === "string" ? t.identifier : null, title: t.title, description: typeof t.description === "string" ? t.description : null, status: String(t.status ?? "") };
}

export type BridgeAnswer = { status: number; body: Record<string, unknown> };
/** secret: the sync secret (checks the person mark, asks the host for the token); live: the runs the relay serves; osFetch: the host. */
export type BridgeDeps = { t3?: T3Runner; now?: () => number; log?: (event: Record<string, unknown>) => void; secret?: string; live?: LiveRuns; osFetch?: Fetch; claimWaitMs?: number };
const answer = (status: number, body: Record<string, unknown>): BridgeAnswer => ({ status, body });

/** One run, end to end. Never throws: every outcome is an answer for Paperclip's http adapter. */
export async function runBridge(
  pc: Paperclip,
  b: BridgeSettings | null,
  authorization: string | undefined,
  payload: any,
  deps: BridgeDeps = {},
): Promise<BridgeAnswer> {
  const log = deps.log ?? ((e) => console.log(JSON.stringify(e)));
  const now = deps.now ?? Date.now;
  const t3 = deps.t3 ?? spawnT3;
  const key = /^Bearer\s+(\S+)$/i.exec(authorization ?? "")?.[1];
  if (!key) return answer(401, { error: "no agent key" });
  let agent;
  try {
    agent = await pc.agentOf(key);
  } catch {
    return answer(503, { error: "Paperclip did not answer" });
  }
  if (!agent) return answer(401, { error: "Paperclip does not know this key" });
  if (typeof payload?.agentId !== "string" || payload.agentId !== agent.id) return answer(403, { error: "the key is not this run's agent" });
  const runId = typeof payload.runId === "string" ? payload.runId : "";
  const issueId = payload.context?.issueId ?? payload.context?.taskId;
  if (typeof issueId !== "string" || !issueId) {
    log({ event: "paperclip.bridge.no_task", agentId: agent.id, runId, wake: payload.context?.wakeReason ?? null });
    return answer(200, { skipped: "no task: nothing runs without one" });
  }
  if (!b) return answer(503, { error: "the bridge's T3 side is not set (PAPERCLIP_BRIDGE_T3)" });
  // As the person who asked (asker.ts): only an agent the sync made and signed, and only the host's ask stamp names them.
  const p = b.person ?? null;
  if (p && !subjectOf(deps.secret ?? "", agent)) {
    log({ event: "paperclip.bridge.no_mark", agentId: agent.id, runId });
    return answer(403, { error: "this agent's mark from the people sync is missing or does not hold: the bridge runs only the agents the sync made" });
  }
  const ctx = { live: deps.live ?? new LiveRuns(), osFetch: deps.osFetch ?? (((u, i) => fetch(u, i)) as Fetch), secret: deps.secret ?? "", log, claimWaitMs: deps.claimWaitMs };
  const as: As = { bearer: key };
  const started = now();
  if (p && ctx.live.issues.has(issueId)) return answer(200, { skipped: "this task is already running in the bridge" });
  if (p) ctx.live.issues.add(issueId);
  let asker: Asker | null = null;
  try {
    const issue = taskOfInvoke(payload, issueId);
    if (!issue) {
      log({ event: "paperclip.bridge.no_task_text", agentId: agent.id, runId, issueId });
      await pc.call("POST", `/api/issues/${issueId}/comments`, { as, runId, body: { body: "Paperclip's call carried no words for this task (or cut them): nothing ran. Ask again in the room." } });
      return answer(422, { error: "the invoke carries no task words for this task (context.paperclipWake.issue): nothing runs" });
    }
    if (["done", "cancelled"].includes(issue.status)) return answer(200, { skipped: `the task is ${issue.status}` });
    const checkout = await pc.call("POST", `/api/issues/${issueId}/checkout`, {
      as,
      runId,
      body: { agentId: agent.id, expectedStatuses: ["backlog", "todo", "in_progress", "blocked", "in_review"] },
    });
    if (![200, 201, 409].includes(checkout.status)) throw new PaperclipError(checkout.status, "check the task out", checkout.data);
    if (p) {
      const got = await asAsker({ ...ctx, pc, as, runId, issueId, issue, agentId: agent.id, b, p, t3, now });
      if ("why" in got) {
        await pc.call("POST", `/api/issues/${issueId}/comments`, { as, runId, body: { body: got.why } });
        await pc.call("POST", `/api/issues/${issueId}/release`, { as, runId, body: {} });
        log({ event: "paperclip.bridge.refused", agentId: agent.id, runId, issueId, status: got.status });
        return answer(got.status, { error: got.why });
      }
      asker = got;
    }
    const who = asker?.who ?? null;
    const project = asker?.project ?? b.project;
    log({ event: "paperclip.bridge.run", agentId: agent.id, runId, issueId, issue: issue.identifier ?? null, login: who?.login ?? null });
    const out = await t3(t3Argv(b, `Paperclip ${issue.identifier ?? ""} ${issue.title ?? ""}`.replace(/\s+/g, " ").trim(), project), promptFor({ ...issue, description: withoutStamp(issue.description) }, runId, who?.login), b.timeoutS);
    const result = parseT3(out.stdout);
    const priced = (() => {
      if (!b.transcripts) return null;
      const lines = findTranscript(transcriptDir(b.transcripts, project), runId, started);
      return lines ? priceTranscriptScaled(lines) : null;
    })();
    const cost = priced?.cost ?? null;
    if (cost && priced) {
      await pc.call("POST", `/api/companies/${agent.companyId}/cost-events`, {
        as,
        runId,
        body: {
          agentId: agent.id,
          issueId,
          heartbeatRunId: runId || undefined,
          provider: "anthropic",
          biller: BRIDGE_BILLER,
          billingType: "subscription_included",
          billingCode: BRIDGE_BILLER,
          costStatus: cost.priced ? "estimated" : "unpriced",
          model: cost.model || b.model || "unknown",
          inputTokens: cost.input,
          cachedInputTokens: cost.cacheRead,
          outputTokens: cost.output,
          costCents: formatCents4(priced.centsScaled),
          occurredAt: new Date(now()).toISOString(),
          idempotencyKey: `${BRIDGE_BILLER}:${runId || issueId}`,
        },
      });
    }
    if (!result || result.status !== "completed" || !result.reply.trim()) {
      const why = out.timedOut ? `timed out after ${b.timeoutS} s` : result?.error ?? (out.stderr.trim().split("\n").pop() || `T3 exited ${out.code}`);
      await pc.call("POST", `/api/issues/${issueId}/comments`, { as, runId, body: { body: `The bridge's T3 run did not finish: ${why}` } });
      await pc.call("POST", `/api/issues/${issueId}/release`, { as, runId, body: {} });
      log({ event: "paperclip.bridge.failed", agentId: agent.id, runId, issueId, why: why.slice(0, 200) });
      return answer(502, { error: `T3 run did not finish: ${why}`.slice(0, 300), threadId: result?.threadId ?? null });
    }
    const owner = asker;
    if (owner && p) {
      asker = null;
      await endAsker(owner, { ...ctx, p });
    }
    const reply = owner ? ASK_ANSWER_MARKER + result.reply : result.reply;
    await pc.must("post the answer", "POST", `/api/issues/${issueId}/comments`, { as, runId, body: { body: reply } });
    const close = await pc.call("PATCH", `/api/issues/${issueId}`, { as, runId, body: { status: "done" } });
    const lostOwnership = (close.status === 403 && close.data?.code === "recovery_source_authority_required")
      || (close.status === 409 && close.data?.error === "Issue run ownership conflict");
    if (owner && lostOwnership) {
      log({ event: "paperclip.bridge.close_deferred", agentId: agent.id, runId, issueId });
      return answer(200, { ok: true, issueId, threadId: result.threadId, closeDeferred: true });
    }
    if (close.status !== 200) throw new PaperclipError(close.status, "close the task", close.data);
    log({ event: "paperclip.bridge.done", agentId: agent.id, runId, issueId, threadId: result.threadId, cents: cost?.cents ?? null, ms: now() - started });
    return answer(200, { ok: true, issueId, threadId: result.threadId, costCents: cost?.cents ?? null });
  } catch (e) {
    const msg = String((e as Error)?.message ?? e).slice(0, 300);
    log({ event: "paperclip.bridge.error", agentId: agent.id, runId, issueId, message: msg });
    return answer(e instanceof PaperclipError ? 502 : 500, { error: msg });
  } finally {
    // However the run ended (answered, failed, late): the handle dies, the entry names none, the host ends the token.
    try {
      if (asker && p) await endAsker(asker, { ...ctx, p });
    } finally {
      if (p) ctx.live.issues.delete(issueId);
    }
  }
}
