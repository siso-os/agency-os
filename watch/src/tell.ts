// origin: siso build
// Durable alert queue and direct HTTP delivery for Telegram and ntfy channels with retry backoff.

export type Way = 'telegram' | 'ntfy'

export interface Env {
  TELEGRAM_TOKEN?: string
  TELEGRAM_CHAT?: string
  NTFY_TOPIC?: string
  NTFY_URL?: string
  NTFY_TOKEN?: string
}

export interface Post {
  id: string
  at: number
  way: Way
  words: string
  parts: string[]
  how: 'down' | 'still' | 'back'
  tries: number
  next: number
}

export const KEEP = 6 * 3_600_000
export const TRIES = 8
export const AT_ONCE = 10
export const LONGEST = 30 * 60_000

const SEND_TIMEOUT_MS = 8_000
const BASE_RETRY_MS = 60_000

export function waysOf(env: Env): Way[] {
  const channels: Way[] = []
  if (env.TELEGRAM_TOKEN?.trim() && env.TELEGRAM_CHAT?.trim()) channels.push('telegram')
  if (env.NTFY_TOPIC?.trim()) channels.push('ntfy')
  return channels
}

/** Enqueue a notification per active channel while discarding older pending items fully superseded by these parts. */
export function add(
  posts: Post[],
  draft: Omit<Post, 'way' | 'tries' | 'next' | 'id'>,
  ways: readonly Way[],
  makeId: () => string,
): Post[] {
  const covered = new Set(draft.parts)
  const retained = posts.filter((queued) => queued.parts.some((partId) => !covered.has(partId)))
  const added = ways.map<Post>((way) => ({
    ...draft,
    id: makeId(),
    way,
    tries: 0,
    next: draft.at,
  }))
  return [...retained, ...added]
}

export function due(posts: readonly Post[], now: number): Post[] {
  const ready: Post[] = []
  for (const item of posts) {
    if (item.next <= now) {
      ready.push(item)
      if (ready.length >= AT_ONCE) break
    }
  }
  return ready
}

/** Advance attempt count and backoff schedule before the network send so crashes cannot grant free retries. */
export function claimed(post: Post, now: number): Post {
  const delayMs = Math.min(LONGEST, BASE_RETRY_MS * 2 ** post.tries)
  return {
    ...post,
    tries: post.tries + 1,
    next: now + delayMs,
  }
}

export function isOver(post: Post, now: number): boolean {
  return post.tries >= TRIES || now - post.at > KEEP
}

export type Went = { gone: true } | { gone: false; again: boolean; after?: number }

function parseRetrySeconds(headerVal: string | null, payloadVal?: number): number | undefined {
  const candidate = payloadVal ?? (headerVal ? Number(headerVal) : Number.NaN)
  if (!Number.isFinite(candidate) || candidate <= 0) return undefined
  return Math.min(candidate, KEEP / 1000)
}

export async function send(
  post: Post,
  env: Env,
  get: (address: string, init: RequestInit) => Promise<Response>,
): Promise<Went> {
  const isTelegram = post.way === 'telegram'
  const telegramToken = env.TELEGRAM_TOKEN?.trim()
  if (isTelegram && !telegramToken) return { gone: false, again: false }

  const endpoint = isTelegram
    ? `https://api.telegram.org/bot${telegramToken}/sendMessage`
    : env.NTFY_URL || 'https://ntfy.sh'

  const payload = isTelegram
    ? { chat_id: env.TELEGRAM_CHAT, text: post.words, disable_web_page_preview: true }
    : { topic: env.NTFY_TOPIC, message: post.words, priority: post.how === 'back' ? 3 : 5 }

  const headers: Record<string, string> = { 'content-type': 'application/json' }
  const ntfyToken = env.NTFY_TOKEN?.trim()
  if (!isTelegram && ntfyToken) {
    headers.authorization = `Bearer ${ntfyToken}`
  }

  let res: Response | null = null
  try {
    res = await get(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      redirect: 'manual',
      signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    })
  } catch {
    return { gone: false, again: true }
  }

  let tgJson: { ok?: boolean; parameters?: { retry_after?: number } } | null = null
  if (isTelegram) {
    tgJson = await res.json().catch(() => null)
  } else {
    void res.body?.cancel().catch(() => {})
  }

  const delivered = res.ok && (!isTelegram || tgJson?.ok === true)
  if (delivered) return { gone: true }

  const after = parseRetrySeconds(res.headers.get('retry-after'), tgJson?.parameters?.retry_after)
  const retryable = res.ok || res.status === 429 || res.status >= 500
  return after !== undefined ? { gone: false, again: retryable, after } : { gone: false, again: retryable }
}
