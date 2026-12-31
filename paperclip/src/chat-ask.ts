// Asking an agent from a chat room. A person writes "@<bot> ..." in a room of the host's chat block; the host makes that
// a Paperclip task for the agent they ask, made AS that person and signed with an ask stamp (task-ask.ts: the ask
// itself, the same for a caller with no room). The answer goes back into the room as the bot when everyone who reads
// the room may see what the asker may (answersInRoom, the host's word); otherwise the room is told it waits in the
// private task. The run's tokens and worth go on the asks ledger (schema paperclip), counted against the person who
// asked. The watch runs in the host's process: a restart during a run leaves the answer in Paperclip only.
import type { BlockHost, BlockUser } from "@siso-blocks/host";
import type { Paperclip } from "./api.ts";
import type { PaperclipSettings } from "./settings.ts";
import { TaskAsk, type Pool, type Started, type TaskAskDeps } from "./task-ask.ts";

export type { Pool } from "./task-ask.ts";
/** The chat block's postAsBot, as the host hands it over. */
export type ChatPost = (input: { room: string; bot: string; display_name?: string; text: string; idempotency_key?: string; notice?: boolean }) => Promise<unknown>;
export type ChatMessage = { id: string; room: string; text: string };
/** The chat block's route a person posts a message through: the ask hook reads its answer. */
export const CHAT_MESSAGES = "/api/b/chat/rooms/:slug/messages";

export const ASK_WORDS = {
  botName: "Agent",
  asked: "{agent} is on it ({task}).",
  noAccount: "you have no Paperclip account yet: ask the CEO to run the people sync.",
  noAgent: "no agent answers for your role yet: ask the CEO to run the people sync.",
  paused: "{agent} is paused (its monthly budget is spent, or the CEO paused it); your question waits in Paperclip as {task}.",
  late: "no answer within {minutes} minutes; the task stays in Paperclip ({task}).",
  private: "answered. The answer may hold what only you may see, and others read this room, so it is in your private task {task} in Paperclip.",
  elsewhere: "your own agent works elsewhere, not through this room.",
  failed: "your question could not reach an agent ({why}).",
};
export type AskWords = typeof ASK_WORDS;

const fill = (text: string, v: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ""));
const mention = (bot: string) => new RegExp(`(^|[^A-Za-z0-9_@.-])@${bot}(?![A-Za-z0-9_-])`, "gi");
export const asksBot = (text: string, bot: string) => mention(bot).test(text);

export type Asked = { issueId: string; agentId: string; answered: Promise<"answered" | "failed" | "late"> };
/**
 * What the host's privacy guard makes of one question: `text` is all that may leave the host,
 * into the task's title and description and so into the agent's prompt; `reveal` puts the real words back into the
 * agent's answer, for the room only. A host that has nothing to hide says so with an identity guard; it is not optional,
 * so a room question cannot reach a model raw by leaving the hook out.
 */
export type Guarded = { text: string; reveal: (said: string) => string };
export type Guard = (text: string) => Promise<Guarded>;
/**
 * Whether an answer may be posted in the room: true only when everyone who reads the room may see what this person may
 * (the run had their rights). The host knows its rooms' readers; without it every answer stays in the private task.
 */
export type AnswersInRoom = (room: string, user: BlockUser) => boolean | Promise<boolean>;
export type AskDeps = TaskAskDeps & {
  post: ChatPost; words?: Partial<AskWords>; answersInRoom?: AnswersInRoom;
  /** How a question is made safe to leave the host (see Guard). Asked after `opensTo`, before any task is made. */
  guard: Guard;
  /** A person whose questions never run from a room (the host gives them no run token): the bot says `elsewhere`. */
  asksElsewhere?: (user: BlockUser) => boolean;
  /** Whether the host lets this person's questions reach an agent at all (its own list of roles, say); false, the bot says
   *  `noAgent`, as for a role with no agent, and no task is made, so nothing runs. Asked after `asksElsewhere`. */
  opensTo?: (user: BlockUser) => boolean | Promise<boolean>;
};

export class ChatAsk {
  private readonly s: PaperclipSettings;
  private readonly post: ChatPost;
  private readonly words: AskWords;
  private readonly log: (e: Record<string, unknown>) => void;
  private readonly answersInRoom: AnswersInRoom;
  private readonly asksElsewhere: (user: BlockUser) => boolean;
  private readonly opensTo: (user: BlockUser) => boolean | Promise<boolean>;
  private readonly tasks: TaskAsk;
  private readonly guard: Guard;
  constructor(pc: Paperclip, s: PaperclipSettings, deps: AskDeps) {
    if (typeof deps.guard !== "function") throw new Error("ChatAsk needs a guard: a room question must not reach an agent as it was typed");
    this.guard = deps.guard;
    this.s = s;
    this.post = deps.post;
    this.asksElsewhere = deps.asksElsewhere ?? (() => false);
    this.opensTo = deps.opensTo ?? (() => true);
    // Unknown to the block: the answer stays in the asker's private task, with only a word in the room.
    this.answersInRoom = deps.answersInRoom ?? (() => false);
    this.words = { ...ASK_WORDS, ...deps.words };
    this.log = deps.log ?? ((e) => console.log(JSON.stringify(e)));
    this.tasks = new TaskAsk(pc, s, { ...deps, log: this.log });
  }

  private say(user: BlockUser, room: string, text: string, opts: { notice?: boolean; idempotency_key?: string } = {}) {
    return this.post({ room, bot: this.s.chatBot, display_name: this.words.botName, text: `@${user.username} ${text}`.slice(0, 19_000), ...opts });
  }

  /** A person's message in a room: when it asks the bot, a task for their agent, and the watch for its answer. */
  async ask(user: BlockUser, msg: ChatMessage): Promise<Asked | null> {
    if (!asksBot(msg.text, this.s.chatBot)) return null;
    if (this.asksElsewhere(user)) {
      await this.say(user, msg.room, this.words.elsewhere).catch(() => undefined);
      return null;
    }
    if (!(await this.opensTo(user))) {
      await this.say(user, msg.room, this.words.noAgent).catch(() => undefined);
      return null;
    }
    try {
      // The guard's words alone go into the task (title and description, so the prompt); the real ones come back only in
      // the answer posted to the room (watch).
      const guarded = await this.guard(msg.text.replace(mention(this.s.chatBot), "$1").trim());
      const started = await this.tasks.start(user, { room: msg.room, message: msg.id }, guarded.text);
      if ("none" in started) {
        await this.say(user, msg.room, started.none === "noAccount" ? this.words.noAccount : this.words.noAgent);
        return null;
      }
      const { agentName: agent, task, paused } = started;
      await this.say(user, msg.room, fill(paused ? this.words.paused : this.words.asked, { agent, task }), { notice: !paused, idempotency_key: `paperclip-ask:${started.issueId}` });
      return { issueId: started.issueId, agentId: started.agentId, answered: this.watch(user, msg.room, started, guarded.reveal) };
    } catch (e) {
      const why = String((e as Error)?.message ?? e).slice(0, 200);
      this.log({ event: "paperclip.ask.failed", login: user.username, room: msg.room, why });
      await this.say(user, msg.room, fill(this.words.failed, { why })).catch(() => undefined);
      return null;
    }
  }

  /** The agent's comment into the room once (or where it waits); the late words when none came by the deadline. */
  private async watch(user: BlockUser, room: string, started: Started, reveal: Guarded["reveal"]): Promise<"answered" | "failed" | "late"> {
    const key = { idempotency_key: `paperclip-answer:${started.issueId}` };
    const ended = await this.tasks.watch(started, async (said) => {
      const here = await Promise.resolve(this.answersInRoom(room, user)).catch(() => false);
      await this.say(user, room, here ? reveal(said) : fill(this.words.private, { task: started.task }), key);
    });
    if (ended.status === "late" && ended.said === null && !ended.broke)
      await this.say(user, room, fill(this.words.late, { minutes: Math.round(this.tasks.deadlineMs / 60_000), task: started.task }), key).catch(() => undefined);
    return ended.status;
  }
}

/** Each person's asks over the last `days` days, most worth first: what /api/b/paperclip/usage answers. */
export async function usageByLogin(pool: Pool, days: number) {
  const { rows } = await pool.query(
    `SELECT login, array_agg(DISTINCT agent ORDER BY agent) AS agents, count(*)::int AS asks,
            count(*) FILTER (WHERE status = 'answered')::int AS answered,
            sum(input_tokens)::float8 AS "inputTokens", sum(cached_input_tokens)::float8 AS "cachedInputTokens",
            sum(output_tokens)::float8 AS "outputTokens", sum(worth_cents)::float8 AS "costCents"
       FROM paperclip.asks WHERE asked_at >= now() - make_interval(days => $1)
      GROUP BY login ORDER BY sum(worth_cents) DESC, login`,
    [days],
  );
  return rows as Array<{ login: string; agents: string[]; asks: number; answered: number; inputTokens: number; cachedInputTokens: number; outputTokens: number; costCents: number }>;
}

/** The hook on the chat block's message route: a person's posted message (201) goes to ask(), after the answer is sent. */
export function askHook(ask: ChatAsk, host: Pick<BlockHost, "user">) {
  return async (c: any, next: () => Promise<void>) => {
    await next();
    if (c.req.method !== "POST" || c.res?.status !== 201) return;
    const user = host.user(c);
    const msg = await c.res.clone().json().catch(() => null);
    if (!user || typeof msg?.id !== "string" || typeof msg?.room !== "string" || typeof msg?.text !== "string") return;
    void ask.ask(user, { id: msg.id, room: msg.room, text: msg.text });
  };
}
