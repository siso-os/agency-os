// origin: siso build. The keys of a Zalo Official Account, kept fresh. A token of theirs lasts about a day, and the word that gets the next one is
// good once: whoever asks twice at once, or loses the answer, is locked out until somebody signs in again. So one asks at a time, and what comes back
// is written down before it is used. https://docs.zaloplatforms.com/docs/OA
import { createHash } from 'node:crypto'
import type { Keep } from './sql.ts'
import type { Values } from './vault.ts'

export const ZALO = 'https://openapi.zalo.me', TOKENS = 'https://oauth.zaloapp.com/v4/oa/access_token'
const KEPT = 'zalo/until', MINUTE = 60_000, HOUR = 60 * MINUTE
/** Renewed so long before it is over; and after a no, asked again no sooner than this. */
const EARLY = 2 * HOUR, PAUSE = 10 * MINUTE, LASTS = 12_000
/** What Zalo says by its number when it takes a token no more, also before its time. */
const OVER = new Set([-216, -220, -124])
export const tokenOver = (error: unknown) => OVER.has(Number(error))
interface Until { of: string; until: number }
const mark = (word: string) => createHash('sha256').update(word).digest('hex').slice(0, 32)

/** Who gives a good token for these keys. `dead`: Zalo has just refused that one. */
const sources = new WeakMap<Values, (dead?: string) => Promise<string | undefined>>()
/** Asks Zalo with a token that is good now. Only this renews one, so whoever merely knocks at our door spends nothing. Where Zalo says that the token is
 *  over, it is asked once more with the next one: a refusal like that did nothing. */
export async function withToken<T>(values: Values, ask: (token: string) => Promise<T>, over: (said: T) => boolean): Promise<T> {
  const source = sources.get(values), token = await source?.() ?? values.token!, said = await ask(token)
  if (!source || !over(said)) return said
  const next = await source(token)
  return !next || next === token ? said : ask(next)
}

export function openZalo({ vault, secrets, way, now = Date.now }: { vault: { get(id: string): Promise<Values | null>; renew(id: string, values: Values): Promise<void> }; secrets: Pick<Keep['secrets'], 'get' | 'put'>; way: typeof fetch; now?: () => number }) {
  let last: Promise<unknown> = Promise.resolve(), tried = 0
  const alone = <T>(run: () => Promise<T>): Promise<T> => { const next = last.then(run); last = next.catch(() => {}); return next }
  const untilOf = async (refresh: string): Promise<number> => { try { const one = JSON.parse(await secrets.get(KEPT) ?? 'null') as Until | null; return one?.of === mark(refresh) ? one.until : 0 } catch { return 0 } }
  async function renew(values: Values): Promise<Values | null> {
    tried = now()
    const answer = await way(TOKENS, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', secret_key: values.key! }, body: new URLSearchParams({ app_id: values.app!, refresh_token: values.refresh!, grant_type: 'refresh_token' }), redirect: 'manual', signal: AbortSignal.timeout(LASTS) })
    const said = await answer.json().catch(() => null) as { access_token?: unknown; refresh_token?: unknown; expires_in?: unknown } | null, lasts = Number(said?.expires_in)
    if (!answer.ok || typeof said?.access_token !== 'string' || typeof said.refresh_token !== 'string' || !(lasts > 0)) return null
    const next = { ...values, token: said.access_token, refresh: said.refresh_token }
    await vault.renew('zalo', { token: next.token, refresh: next.refresh })
    await secrets.put(KEPT, JSON.stringify({ of: mark(next.refresh), until: now() + lasts * 1000 } satisfies Until))
    return next
  }
  /** When no new one is to be had the old one is tried: the service itself says when it is over. */
  const good = (dead?: string): Promise<string | undefined> => alone(async () => {
    const values = await vault.get('zalo'); if (!values) return undefined
    const fine = dead === undefined ? await untilOf(values.refresh!) - now() > EARLY : values.token !== dead
    if (fine || now() - tried < PAUSE) return values.token
    return (await renew(values).catch(() => null) ?? values).token
  })
  return {
    /** All of them as they lie there. Whoever asks Zalo something with them goes through `withToken`. */
    async get(): Promise<Values | null> { const values = await vault.get('zalo'); if (values) sources.set(values, good); return values },
  }
}
export type Zalo = ReturnType<typeof openZalo>
