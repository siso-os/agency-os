// origin: siso build. A key is tried where it is for before it is kept. Each of these only asks whose key it is: nothing is sent to anybody.
import { minorDigits } from '@siso-blocks/bos'
import { createStripeClient } from '@siso-blocks/connect/providers/stripe'
import { tryModelKey } from '@siso-blocks/loop'
import { AI_SERVICE_MAP, targetFromVault } from './at-work.ts'
import type { Values } from './vault.ts'

export type Tried = { line?: string } | { no: true } | { quiet: true }
type Way = typeof fetch
const LASTS = 12_000
const ask = async (way: Way, to: string, headers: Record<string, string> = {}): Promise<{ status: number; body: Record<string, unknown> }> => {
  const answer = await way(to, { headers, redirect: 'manual', signal: AbortSignal.timeout(LASTS) }), text = (await answer.text()).slice(0, 200_000)
  let body: unknown = null
  try { body = JSON.parse(text) } catch { /* it said something else than it says when all is well */ }
  return { status: answer.status, body: (body && typeof body === 'object' ? body : {}) as Record<string, unknown> }
}
export const basic = (name: string, word: string) => `Basic ${btoa(`${name}:${word}`)}`
const HOW: Record<string, (values: Values, way: Way) => Promise<Tried>> = {
  async stripe({ key }, way) {
    const res = await createStripeClient({ key: key!, digits: minorDigits, fetch: way }).verifyKey()
    return res.ok ? { line: res.label } : res.retryable ? { quiet: true } : { no: true }
  },
  // Whose account it is, and that it is the one they named. The word for the next token is not tried: it is good once.
  async zalo({ token, oa }, way) {
    const { status, body } = await ask(way, 'https://openapi.zalo.me/v2.0/oa/getoa', { access_token: token! }), data = (body.data ?? {}) as { name?: unknown; oa_id?: unknown; oaid?: unknown }, its = data.oa_id ?? data.oaid
    if (status >= 500 || status === 429 || body.error === -32) return { quiet: true }
    return status === 200 && body.error === 0 && (its === undefined || String(its) === oa) ? { ...(typeof data.name === 'string' ? { line: data.name.slice(0, 80) } : {}) } : { no: true }
  },
  async telegram({ token }, way) { const { status, body } = await ask(way, `https://api.telegram.org/bot${token}/getMe`), name = (body.result as { username?: string } | undefined)?.username; return status === 200 && body.ok ? { ...(name ? { line: `@${name}` } : {}) } : status >= 500 || status === 429 ? { quiet: true } : { no: true } },
  // A key that may only send is not let look at the domains either, and says so by name: that is the one we ask for.
  async email({ key, from }, way) { const { status, body } = await ask(way, 'https://api.resend.com/domains', { authorization: `Bearer ${key}` }); return status === 200 || body.name === 'restricted_api_key' ? { line: from! } : status >= 500 || status === 429 ? { quiet: true } : { no: true } },
  async sms({ account, token, from }, way) { const { status, body } = await ask(way, `https://api.twilio.com/2010-04-01/Accounts/${account}.json`, { authorization: basic(account!, token!) }); return status === 200 && (body.status ?? 'active') === 'active' ? { line: from! } : status >= 500 || status === 429 ? { quiet: true } : { no: true } },
}
export async function tryOut(id: string, values: Values, way: Way): Promise<Tried> {
  if (id in AI_SERVICE_MAP) {
    const target = targetFromVault(id, values, 'check')
    if (!target) return { no: true }
    const checked = await tryModelKey(target, way, LASTS)
    return checked.ok ? (checked.line ? { line: checked.line } : {}) : checked.kind === 'quiet' ? { quiet: true } : { no: true }
  }
  // One of a block of their own: whether it is right only that block knows.
  if (!HOW[id]) return {}
  try { return await HOW[id](values, way) } catch { return { quiet: true } }
}
