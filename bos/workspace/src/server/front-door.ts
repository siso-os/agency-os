// origin: siso build. A trusted app on this machine. Every request has its own pass and ends with it.
// There is no second browser session, and nothing the app can keep to outlive a workspace sign-out.
import { currentStaff, isLine, type Door, type Whole } from './own.ts'
import { passFor } from './pass.ts'
import { asksPage, carry, noPage } from './running.ts'

const reject = (status = 401) => new Response(null, { status, headers: { 'cache-control': 'no-store' } })
const allowed = /^(accept|accept-language|content-type|content-length|range|if-range|if-match|if-none-match|sec-fetch-dest)$/i

/** In own/<block>/server.ts, export this as default. Pin a literal loopback origin in the install. */
export function frontDoor({ at, origins, key }: { at: string; origins: readonly string[]; key?: string }): Door & { whole: Whole } {
  const home = new URL(at)
  if (home.origin !== at || !origins.includes(at) || !['127.0.0.1', '[::1]'].includes(home.hostname) ||
    !['http:', 'https:'].includes(home.protocol)) throw new Error('Pin the local app origin')
  if (!key || key.length < 32) throw new Error('Set a dedicated front door key')
  type Live = (others: Parameters<NonNullable<Whole['redeem']>>[1]) => Promise<boolean>
  const pending = new Map<string, Live>()
  const redeem: Whole['redeem'] = async (request, others) => {
    const ticket = request.headers.get('x-pass')
    if (request.method !== 'POST' || !ticket) return reject()
    const live = pending.get(ticket)
    pending.delete(ticket) // Consume before yielding, including when two copies arrive together.
    return reject(live && await live(others) ? 204 : 401)
  }
  const wire: Whole['wire'] = async (request, who) => {
    const staff = who && currentStaff(who)
    if (!staff || !who) return asksPage(request) ? noPage('shut', 403) : reject(403)
    if (isLine(request) || request.headers.has('service-worker')) return reject(403)
    const from = new URL(request.url), path = from.pathname + from.search
    if (!/^\/(?![/\\])/.test(path)) return reject(400)
    const cookie = request.headers.get('cookie')
    if (!cookie) return reject()
    const headers = new Headers([...request.headers].filter(([name]) => allowed.test(name)))
    const now = Date.now()
    const claims = { ...staff, aud: at, path, method: request.method, nonce: crypto.randomUUID() }
    const ticket = await passFor(claims, key, now)
    if (ticket.length > 8192) return reject(413)
    headers.set('x-pass', ticket)
    let accepted = false
    pending.set(ticket, async others => {
      const check = await others(new Request(from.origin + '/api/hello', { headers: { cookie } }))
      const session = check.ok && await check.json() as { who?: string }
      accepted = !!session && session.who === staff.id && Date.now() < now + 60_000 &&
        !request.signal.aborted && JSON.stringify(currentStaff(who)) === JSON.stringify(staff)
      return accepted
    })
    try {
      const response = await carry({ to: at + path, headers: [...headers] }, request, 15_000)
      // An unadapted upstream must not accidentally publish a page. No alternate cookie or redirect escapes.
      const next = response.headers.get('location')
      if (!accepted || (next && !/^\/(?![/\\])/.test(next))) {
        await response.body?.cancel()
        return asksPage(request) ? noPage('away', 502) : reject(502)
      }
      for (const name of ['set-cookie', 'refresh', 'x-pass']) response.headers.delete(name)
      response.headers.set('cache-control', 'no-store')
      return response
    } finally { pending.delete(ticket) }
  }
  const open: Door = async (request, who) => {
    const result = await wire(request, who)
    return result instanceof Response ? result : reject()
  }
  return Object.assign(open, { whole: { open: [], wire, redeem } })
}
