// A run as the person who asked (person.ts holds the signatures, the token and the relay): what the bridge checks and
// prepares before the T3 thread starts, and undoes after. A check that fails becomes the task's comment and the task
// goes back; nothing runs, and no token is asked for before every check has passed.
import type { As, Fetch, Paperclip } from "./api.ts";
import type { T3Runner } from "./bridge.ts";
import { LiveRuns, PersonTokenError, askText, claimAsk, endToken, personProject, personToken, readStamp, writeEntry, type Ask } from "./person.ts";
import type { BridgeSettings, PersonBridge } from "./settings.ts";

export type Asker = { who: Ask; handle: string; tokenId: unknown; project: string };
export type Refusal = { status: number; why: string };
type Log = (e: Record<string, unknown>) => void;
export type AskerCtx = {
  pc: Paperclip; as: As; runId: string; issueId: string; issue: any; agentId: string; b: BridgeSettings; p: PersonBridge;
  live: LiveRuns; secret: string; osFetch: Fetch; t3: T3Runner; log: Log; now: () => number;
  /** How long a claim the host answers 404 (no ask row yet) is asked again: claimAsk's 5 s unless set. */
  claimWaitMs?: number;
};

/** An asker's folder becomes a T3 project once per bridge process; a failure (it is one already) is only logged. */
async function ensureProject(t3: T3Runner, b: BridgeSettings, dir: string, login: string, live: LiveRuns, log: Log) {
  if (live.projects.has(dir)) return;
  const out = await t3([...b.t3, "project", "add", ...(b.baseDir ? ["--base-dir", b.baseDir] : []), "--title", `Paperclip ${login}`, dir], "", 30);
  if (out.code !== 0) log({ event: "paperclip.bridge.project_add", login, code: out.code, why: out.stderr.trim().split("\n").pop()?.slice(0, 200) ?? null });
  live.projects.add(dir);
}

export async function asAsker(c: AskerCtx): Promise<Asker | Refusal> {
  // The host's stamp, for this agent, in the very words they asked. The words are Paperclip's own (the invoke's task,
  // bridge.ts taskOfInvoke), never the caller's. Who made the task and whether it is private are not in the invoke:
  // the host's claim below answers both, since the host notes an ask only for a private task it made as that login.
  const stamp = readStamp(c.secret, c.issue.description);
  if (!stamp || stamp.agentId !== c.agentId)
    return { status: 403, why: "This task did not come from the OS: ask in an OS chat room, and the agent works with your own rights there." };
  if (askText(c.issue.title, c.issue.description) !== stamp.text)
    return { status: 403, why: `This task's words changed after ${stamp.login} asked it: nothing runs on words they did not ask. Ask again in the room.` };
  const handle = c.live.open(stamp.login, (c.b.timeoutS + 60) * 1000, c.now());
  if (!handle) return { status: 409, why: `${stamp.login} already has a question running: ask again when that one is answered.` };
  let tokenId: unknown = undefined;
  try {
    // One run for one ask: the host marks the ask used first, so a stamp runs once, on the task it was made for.
    if (!(await claimAsk(c.osFetch, c.p, c.secret, c.issueId, stamp.login, c.claimWaitMs, Math.min(500, c.claimWaitMs ?? 500)))) {
      c.live.close(handle);
      return { status: 409, why: "This question has had its run already, or the OS holds no such question: ask again in the room." };
    }
    // Long enough for the run and Paperclip's wait; ended at the host as soon as the run is over.
    const got = await personToken(c.osFetch, c.p, c.secret, stamp.login, (c.b.timeoutS + 60) / 60);
    tokenId = got.id;
    c.live.arm(handle, got.token);
    const project = personProject(c.p.peopleDir, stamp.login);
    writeEntry(project, c.p.relayUrl, handle);
    await ensureProject(c.t3, c.b, project, stamp.login, c.live, c.log);
    return { who: stamp, handle, tokenId, project };
  } catch (e) {
    c.live.close(handle);
    if (tokenId !== undefined) await endToken(c.osFetch, c.p, c.secret, tokenId, c.log);
    if (!(e instanceof PersonTokenError)) throw e;
    return { status: 502, why: `The OS gave no key for ${stamp.login} (${e.status ? `it answered ${e.status}` : "it did not answer"}): the person may be locked, or the OS is down. Nothing ran.` };
  }
}

/** After the run, however it went: the handle dies, the asker's entry names none, the host ends the token. */
export async function endAsker(a: Asker, c: Pick<AskerCtx, "live" | "p" | "osFetch" | "secret" | "log">): Promise<void> {
  c.live.close(a.handle);
  writeEntry(a.project, c.p.relayUrl, null);
  await endToken(c.osFetch, c.p, c.secret, a.tokenId, c.log);
}
