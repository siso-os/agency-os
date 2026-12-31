// Server middleware for the existing app. The returned principal is for this request only.
import { createHmac, timingSafeEqual } from 'node:crypto'

export interface Staff { id: string; name: string; role: string; access: 'member' | 'owner'; roles: string[] }
interface Pass extends Staff { aud: string; until: number; nonce: string; path: string; method: string }

function local(origin: string) {
  const url = new URL(origin)
  if (url.origin !== origin || !['http:', 'https:'].includes(url.protocol) ||
    !['127.0.0.1', '[::1]'].includes(url.hostname)) throw new Error('Expected a pinned loopback origin')
  return origin
}

export function staffVerifier({ workspace, app, key }: { workspace: string; app: string; key: string }) {
  const redeem = local(workspace) + '/app/front-door', audience = local(app)
  if (!key || key.length < 32) throw new Error('Set a dedicated front door key')
  return async (request: Request): Promise<Staff | null> => {
    const ticket = request.headers.get('x-pass'), url = new URL(request.url)
    if (!ticket || ticket.length > 8192 || url.origin !== audience) return null
    const match = /^([\w-]+)\.([\w-]{43})$/.exec(ticket)
    if (!match) return null
    const expected = createHmac('sha256', key).update(match[1]!).digest('base64url')
    if (!timingSafeEqual(Buffer.from(expected), Buffer.from(match[2]!))) return null
    try {
      const pass = JSON.parse(Buffer.from(match[1]!, 'base64url').toString()) as Pass
      const { id, name, role, roles, access, until } = pass
      if (pass.aud !== audience || pass.path !== url.pathname + url.search || pass.method !== request.method ||
        !pass.nonce || !Number.isSafeInteger(until) || until <= Date.now() || until > Date.now() + 60_000 ||
        !id || ![id, name, role].every(value => typeof value === 'string') ||
        !Array.isArray(roles) || !roles.every(value => typeof value === 'string' && value) ||
        (access !== 'member' && access !== 'owner')) return null
      const result = await fetch(redeem, { method: 'POST', headers: { 'x-pass': ticket },
        redirect: 'error', signal: AbortSignal.any([request.signal, AbortSignal.timeout(3000)]) })
      return result.status === 204 && until > Date.now() ? { id, name, role, roles, access } : null
    } catch { return null }
  }
}
