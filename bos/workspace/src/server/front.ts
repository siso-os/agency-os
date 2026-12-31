// origin: siso build. Two apps at one address: this workspace, which is one page at "/", and the app that runs behind it (running.ts) with all of
// its own. Whoever holds the door (start.ts, dev.mjs, a server of somebody else's) asks here whose a request is.
//   Ours never say where they come from (`referrer-policy: no-referrer`), and pages of the other app do. So what comes from one of its pages
//   goes to it, its "/assets" and "/api" among them, and everything else is ours first and its where we have nothing.
import { revoked } from './revocation.ts'
import { FRAME } from './frame.ts'
import { pageFor, plainly, type OwnDoor } from './own.ts'

/** Stamped in by the build (`builtFrom` in bos/vite.mjs). Run from source, nothing was built. */
declare const __APP_BUILD__: { commit: string | null; changed: boolean; kit: string | null } | undefined
/** What runs here, for whoever asks `/health?version=1`. */
export const thisBuild = () => { const built = typeof __APP_BUILD__ === 'undefined' ? { commit: null, changed: false, kit: null } : __APP_BUILD__; return { version: built.kit, ...built } }
/** The same for the owner's settings, short and in words that hold: an update that stopped halfway is no kit. Null run from source, where nothing was built. */
export const runsHere = () => {
  const { commit, changed, kit } = thisBuild(), partial = kit === 'partial'
  return commit || kit ? { commit: commit?.slice(0, 12) ?? null, kit: partial ? null : kit, changed, partial } : null
}

/** The block whose app is whole. One address holds one of them: a second needs an address of its own. */
export function appBehind(own: Record<string, OwnDoor> | undefined): string | undefined {
  const all = Object.keys(own ?? {}).filter((name) => own![name]!.whole)
  if (all.length > 1) throw new Error(`own/${all.join(' and own/')} are both whole apps, and one address holds one: put the second at an address of its own, or stand its screens behind \`through\``)
  return all[0]
}
/** The letters a shop is written in lie among the built pages. */
const LETTERS = /^\/assets\/[\w-]+\.woff2$/
/** A file our build named after what is in it. */
const BUILT = /^\/assets\/.+-[\w-]{8}\.\w+$/
/** What is ours in any case: every door of `server.ts` that somebody outside opens. One that is missing here answers 404 in the real program, whatever its own tests say. */
export const PLACES = /^\/(?:(?:api|app|check|d|display|h|in|jobs|k|letin|n|o|out|p|r|s|shops|t|v)\/|(?:h|jobs|k|n|s|t|mcp|goods\/specs)$|\.well-known\/oauth-(?:protected-resource|authorization-server)(?:\/|$))/
/** A page we give to anybody outside says where it comes from, and what they press on it stays ours: every door of `PLACES` but the two the other app stands behind. */
const outside = (path: string) => PLACES.test(path) && !/^\/(?:api|app)\//.test(path)
/** Does a page of the other app ask, or the frame it stands in? */
export function fromIts({ url, headers }: { url: string; headers: Headers }): boolean {
  const { host, pathname } = new URL(url), said = headers.get('referer'), from = said && URL.canParse(said) ? new URL(said) : null
  if (pathname === FRAME || (pathname === '/' && headers.get('sec-fetch-dest') === 'document')) return false
  return !!from && (from.host === host || headers.get('sec-fetch-site') === 'same-origin') && !outside(from.pathname)
}
/** The same request at the door of its block, where it is seen who asks. */
export function toIts(name: string, request: Request): Request {
  const { origin, pathname, search } = new URL(request.url)
  return new Request(`${origin}/api/own/${name}${pathname}${search}`, request)
}
export interface Front { /** Everything this workspace answers but its built pages. */ others: (request: Request) => Promise<Response>; /** Its built pages. */ shown: (request: Request) => Promise<Response>; /** Was a shop asked at an address of its own (`shop/shops.ts`)? */ shopHere?: (request: Request) => boolean }
/** The answer to a request. `its`: the app behind gave it, so what our own pages may and may not do is not said of it. */
export async function front(request: Request, own: Record<string, OwnDoor>, { others: handle, shown, shopHere }: Front): Promise<{ said: Response; its?: boolean }> {
  const others = async (asked: Request) => {
    const response = await handle(asked)
    if (!revoked(asked)) return response
    void response.body?.cancel().catch(() => {})
    return new Response(null, { status: 401, headers: { 'cache-control': 'no-store' } })
  }
  const url = new URL(request.url), { pathname } = url, name = appBehind(own)
  // Nothing else of the workspace is there, not even the page where somebody signs in.
  if (shopHere?.(request) && pathname !== '/health') return { said: await (LETTERS.test(pathname) ? shown(request) : others(request)) }
  const redeem = name && own[name]?.whole?.redeem
  if (redeem && pathname === '/app/front-door') return { said: await redeem(request, others) }
  // A browser says which page asks for a picture used as a mask, though ours say it should not: what we built is ours all the same.
  if (name && BUILT.test(pathname) && fromIts(request)) { const ours = await shown(request); if (ours.ok) return { said: ours } }
  if (name && fromIts(request)) return { said: await others(toIts(name, request)), its: true }
  const page = request.method === 'GET' ? pageFor(own, url) : null
  if (page) return { said: new Response(null, { status: 302, headers: { location: page } }) }
  if (pathname === '/health') { const headers = { 'cache-control': 'no-store' }; return { said: url.searchParams.has('version') ? Response.json(thisBuild(), { headers }) : new Response('ok', { headers }) } }
  if (PLACES.test(pathname)) return { said: await others(request) }
  // The pages do not read a body, so it is still there for the other app.
  const said = await shown(request), whose = said.status === 404 ? plainly(own, pathname) ?? name : said.status === 405 ? name : undefined
  if (whose) return { said: await others(toIts(whose, request)), its: whose === name }
  // Nobody has it: an old address may lead on from here (`found/door.ts`).
  if (said.status === 404 && request.method !== 'POST') { const on = await others(request); if (on.status === 301) return { said: on } }
  return { said }
}
/** What stands round our own pages: with an app behind, a window that one of its pages opens is still told who opened it. */
export const alone = (own: Record<string, OwnDoor>) => (appBehind(own) ? 'same-origin-allow-popups' : 'same-origin')
