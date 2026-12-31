// The asks ledger read one ask at a time (schema paperclip, chat-ask.ts writes it): what a check needs to judge each ask
// by its own end, never by the first reply it finds in a room. No question or answer text.
import type { ChatPost, Pool } from "./chat-ask.ts";

export type AskRow = { message_id: string; issue_id: string; identifier: string | null; login: string; room: string; status: string; asked_at: string; answered_at: string | null; answer_message_id: string | null };

/** Each ask since `since` (of these logins; null: everyone's), by the message that asked: its task, its end, the reply's id. */
export async function asksOf(pool: Pool, logins: string[] | null, since: string): Promise<AskRow[]> {
  const { rows } = await pool.query(
    `SELECT message_id, issue_id, identifier, login, room, status, asked_at, answered_at, answer_message_id
       FROM paperclip.asks WHERE ($1::text[] IS NULL OR login = ANY($1)) AND asked_at >= $2 ORDER BY asked_at`,
    [logins, since],
  );
  return rows as AskRow[];
}

/**
 * The chat block's post, keeping on each ask the message id of the bot's reply to it. The ask's watch (chat-ask.ts) posts
 * that reply (the answer, why the run did not finish, or the late notice) with the idempotency key
 * `paperclip-answer:<issue id>`; postAsBot answers with the message it made ({id, room, bot, duplicate}). A failure here
 * is only lost bookkeeping: the post itself stands.
 */
export function keepingAnswerIds(post: ChatPost, pool: Pool | null): ChatPost {
  return async (input) => {
    const posted = await post(input);
    const issueId = /^paperclip-answer:(.+)$/.exec(input.idempotency_key ?? "")?.[1];
    const id = posted && typeof (posted as { id?: unknown }).id === "string" ? (posted as { id: string }).id : null;
    if (pool && issueId && id) await pool.query("UPDATE paperclip.asks SET answer_message_id = $2 WHERE issue_id = $1", [issueId, id]).catch(() => undefined);
    return posted;
  };
}
