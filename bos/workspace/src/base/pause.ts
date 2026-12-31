// origin: siso build. How long a page waits before it asks a server again that did not answer.
import { Away } from './model.ts'

const LONGEST = 60_000, FULL = 300_000
/** Parses an HTTP Retry-After header (seconds or HTTP-date) into milliseconds from `now`. */
export function retryAfterMs(header: string | null | undefined, now = Date.now()): number | undefined {
  if (!header) return undefined
  const trimmed = header.trim()
  if (!trimmed) return undefined
  if (/^\d+(?:\.\d+)?$/.test(trimmed)) return Math.max(0, Math.ceil(Number(trimmed) * 1_000))
  const at = Date.parse(trimmed)
  return Number.isFinite(at) ? Math.max(0, at - now) : undefined
}
/** Longer each time, a minute at most: a tab left open over a weekend asks a thousand times and not a hundred thousand. A server whose day is
 *  full says when it opens again: it is asked every five minutes till then, for somebody may have given it more room. */
export const pause = (from: number, tries: number, error?: unknown, now = Date.now()) =>
  error instanceof Away && typeof error.retryAfter === 'number' && Number.isFinite(error.retryAfter)
    ? Math.min(FULL, Math.max(0, error.retryAfter))
    : error instanceof Away && error.until && error.until > now
      ? Math.min(FULL, error.until - now + 1_000)
      : Math.min(LONGEST, from * 2 ** Math.min(tries, 6))

/** What a server that is away says of itself, when it says anything. */
export async function away(answer: Response, now = Date.now()): Promise<Away> {
  const said = (await answer.json().catch(() => null)) as { why?: unknown; full?: unknown } | null, one = new Away(typeof said?.why === 'string' ? said.why : 'The server does not answer')
  if (typeof said?.full === 'number') one.until = said.full
  const wait = retryAfterMs(answer.headers.get('retry-after'), now)
  if (wait !== undefined) { one.retryAfter = wait; one.until ??= now + wait }
  return one
}
