// origin: siso build. A whole app that runs already, with all its pages: it goes on running where it is, and stands in this workspace under the
// addresses it has. `own/shop/server.ts` is one line, `own/shop/block.tsx` another (`../own/running.ts`):
//   export default running({ at: 'http://127.0.0.1:3400' })                                  its own way in goes on working
//   export default running({ at: 'http://127.0.0.1:3400', key: process.env.SHOP_KEY })       one way in: it is told who asks (pass.ts)
// Its pages run on this workspace's own address, so they are trusted as this workspace's own are: it is for the business's own app.
import { appLogin, type AppLogin } from './app-login.ts'
import { FRAME } from './frame.ts'
import { asThere, isLine, OURS, wired, type Door, type Whole, type Wire } from './own.ts'
import { passFor } from './pass.ts'

export interface Running {
  /** Where it runs. */
  at: string
  login?: AppLogin
  /** The key both have. Left out, nobody is told who asks, and its own sign-in stands in its page. */
  key?: string
  /** What anybody may open without signing in here, as they can there: `['/invoice', '/track']`. Such a page stands by itself. */
  open?: string[]
}
/** What its answers may not do to an address that is not its own. */
const KEPT = /^(set-cookie|connection|keep-alive|transfer-encoding|content-encoding|content-length|strict-transport-security|clear-site-data|service-worker-allowed|alt-svc|x-frame-options)$/i
/** A body up to this size goes on whole, a larger one as it comes in. */
const WHOLE = 8 * 1024 * 1024
/** How long it may take to begin its answer. What it sends after that, and a large file on its way there, take as long as they take. */
const BEGINS = 15_000

/** Is this a page, and not what a page asks for? */
export const asksPage = ({ headers, method }: Request) => { const dest = headers.get('sec-fetch-dest'); return (method === 'GET' || method === 'POST') && (dest ? /^(document|iframe|frame)$/.test(dest) : !!headers.get('accept')?.includes('text/html')) }
/** The way it is said to a page that it cannot be had: the frame round it draws the words (own/hold.ts), and by itself it opens in the frame. */
export const noPage = (why: 'away' | 'door' | 'shut', status: number) => new Response(`<!doctype html><meta charset="utf-8"><title></title>${tag({ why })}`, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'content-security-policy': "default-src 'none'; script-src 'self'; frame-ancestors 'self'", 'x-frame-options': 'SAMEORIGIN', 'referrer-policy': 'same-origin' } })
const tag = ({ why, bare, nonce }: { why?: string; /** It may stand by itself. */ bare?: boolean; nonce?: string }) => `<script src="${FRAME}"${why ? ` data-why="${why}"` : ''}${bare ? ' data-bare' : ''}${nonce ? ` nonce="${nonce}"` : ''}></script>`
/** Does one of these begin the address? */
export const under = (begins: string[], path: string) => begins.some((one) => path === one || path.startsWith(`${one.replace(/\/$/, '')}/`))

/** Every cookie of ours: who is in (`bos4600`), a browser we know (`bos4600k`), an app being let in (`bosChallenge`), where somebody came from, a
 *  customer's own page, and what we keep for an app. */
const OUR_COOKIE = /^(?:(?:bos(?:\d*k?|[A-Z]\w*)|came|cp_sess)=|own\.)/
/** Its cookies live beside ours. One it hides from its pages is kept by our own name for it, one for each person, so that whoever signs in next on
 *  this browser does not come in as the last one; one its pages read has to keep its name. Ours never leave. */
export const jarOf = (who: { id: string } | null) => `own.${who ? who.id.replace(/[^\w-]/g, '_') : ''}.`
export function cookiesFor(all: string, jar: string): string {
  const each = all.split(/;\s*/).filter(Boolean), mine = each.filter((one) => one.startsWith(jar)).map((one) => one.slice(jar.length)), has = new Set(mine.map((one) => one.split('=')[0]))
  return [...mine, ...each.filter((one) => !OUR_COOKIE.test(one) && !has.has(one.split('=')[0]))].join('; ')
}
export function cookieFrom(line: string, jar: string, sealed: boolean): string | null {
  const [pair = '', ...more] = line.split(';').map((one) => one.trim()), hidden = more.some((one) => /^httponly$/i.test(one))
  if (!hidden && OUR_COOKIE.test(pair)) return null
  return [hidden ? jar + pair : pair, ...more.filter((one) => !/^domain=/i.test(one) && (sealed || !/^(secure|partitioned)$/i.test(one))).map((one) => one.replace(/^samesite=none$/i, 'SameSite=Lax'))].join('; ')
}
/** It may say what its pages load, and we say who may stand round them: this workspace and nobody else. Our one script is let in. */
export function policyFrom(said: string | null): { policy: string; nonce: string } {
  const nonce = /'nonce-([\w+/=-]+)'/.exec(said ?? '')?.[1] ?? ''
  const one = (words: string) => {
    const parts = words.split(';').map((each) => each.trim()).filter((each) => each && !/^frame-ancestors\b/i.test(each)), name = ['script-src-elem', 'script-src', 'default-src'].find((which) => parts.some((each) => each.toLowerCase().startsWith(`${which} `)))
    const lets = nonce || !name ? parts : parts.flatMap((each) => { const [first = '', ...rest] = each.split(/\s+/); if (first.toLowerCase() !== name || rest.includes("'self'")) return [each]; const next = [...rest.filter((word) => word !== "'none'"), "'self'"].join(' '); return name === 'default-src' ? [each, `script-src ${next}`] : [`${first} ${next}`] })
    return [...lets, "frame-ancestors 'self'"].join('; ')
  }
  return { policy: (said ?? '').split(',').map(one).join(', '), nonce }
}
/** Puts our script first into the head of its page, before anything of its own runs, whatever the letters of the page are kept in. */
export function withScript(body: ReadableStream<Uint8Array>, script: string): ReadableStream<Uint8Array> {
  let held = new Uint8Array(0), done = false
  const put = (last: boolean) => {
    const words = Array.from(held.subarray(0, 4_096), (one) => String.fromCharCode(one)).join(''), at = /^(?:\xEF\xBB\xBF)?\s*(?:<!--[^]*?-->\s*)*(?:<!doctype[^>]*>\s*)?(?:<!--[^]*?-->\s*)*(?:<html(?:\s[^>]*)?>\s*)?(?:<head(?:\s[^>]*)?>)?/i.exec(words)![0].length
    if (!last && !/<head[\s>]/i.test(words.slice(0, at)) && held.length < 4_096) return null
    done = true
    return [held.subarray(0, at), new TextEncoder().encode(script), held.subarray(at)]
  }
  return body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(part, out) { if (done) return out.enqueue(part); const all = new Uint8Array(held.length + part.length); all.set(held); all.set(part, held.length); held = all; for (const one of put(false) ?? []) out.enqueue(one) },
    flush(out) { if (!done) for (const one of put(true) ?? []) out.enqueue(one) },
  }))
}

export function running({ at, key, login, open = [] }: Running): Door & { whole: Whole } {
  const home = new URL(at)
  if (login && key) throw new Error('Choose one sign-in method')
  const enter = login && appLogin(home, login)
  const wire: Whole['wire'] = async (request, who, sessionCookie) => {
    const from = new URL(request.url), to = new URL(from.pathname + from.search, home), jar = jarOf(who)
    if (to.origin !== home.origin) return new Response(null, { status: 400 })
    // It has a script of its own that goes between its pages and the net: at this address that place is taken.
    if (request.headers.get('service-worker')) return new Response(null, { status: 404 })
    const headers = new Headers([...request.headers].filter(([name]) => !OURS.test(name))), cookies = cookiesFor(request.headers.get('cookie') ?? '', jar)
    if (enter && who && !sessionCookie) return new Response(null, { status: 401 })
    if (enter && who && sessionCookie) {
      const other = cookies.split(/;\s*/).filter(pair => pair && pair.split('=')[0]!.trim() !== enter.config.cookie)
      headers.set('cookie', [...other, sessionCookie].join('; '))
    }
    else if (!enter && cookies) headers.set('cookie', cookies)
    if (who && key) headers.set('x-pass', await passFor(who, key))
    asThere(headers, request, home)
    return { to: to.href, headers: [...headers], jar, ...(enter ? { sessionName: enter.config.cookie } : {}), ...(under(open, from.pathname) ? { bare: true } : {}) }
  }
  return Object.assign(async (request: Request, who: Parameters<Door>[1]) => { const one = await wire(request, who); return one instanceof Response ? one : isLine(request) ? wired(one) : carry(one, request) }, { whole: { open, wire, ...(enter ? { login: enter } : {}) } })
}
/** Takes a request there and brings its answer back as it has to be here. `request` is the one the browser sent, for its body. */
export async function carry({ to, headers: lines, sessionName, jar = '', bare }: Wire, request: Request, begins = BEGINS): Promise<Response> {
  const from = new URL(request.url), home = new URL(to), page = asksPage(request), headers = new Headers(lines); headers.set('accept-encoding', 'gzip, br')
  const size = request.headers.get('content-length'), body = request.method === 'GET' || request.method === 'HEAD' ? undefined : size !== null && Number(size) <= WHOLE ? await request.arrayBuffer() : request.body
  const late = new AbortController(), clock = body instanceof ReadableStream ? undefined : setTimeout(() => late.abort(), begins)
  let said: Response
  try { said = await fetch(to, { method: request.method, headers, body, redirect: 'manual', signal: AbortSignal.any([request.signal, late.signal]), ...(body instanceof ReadableStream ? { duplex: 'half' } : {}) } as RequestInit) } catch (error) { if (request.signal.aborted) throw error; const status = late.signal.aborted ? 504 : 502; return page ? noPage('away', status) : new Response(JSON.stringify({ why: 'It does not answer just now.' }), { status, headers: { 'content-type': 'application/json' } }) } finally { clearTimeout(clock) }
  const back = new Headers([...said.headers].filter(([name]) => !KEPT.test(name))), { policy, nonce } = policyFrom(said.headers.get('content-security-policy')), length = said.headers.get('content-length')
  for (const line of said.headers.getSetCookie()) {
    if (sessionName && line.split('=')[0]!.trim() === sessionName) continue
    const one = cookieFrom(line, jar, from.protocol === 'https:')
    if (one) back.append('set-cookie', one)
  }
  const next = back.get('location'); if (next && URL.canParse(next) && new URL(next).origin === home.origin) back.set('location', next.slice(new URL(next).origin.length) || '/')
  back.set('content-security-policy', policy); back.set('x-frame-options', 'SAMEORIGIN')
  // Its pages say where they come from: that is how what they ask for finds its way back to it (front.ts).
  if (/^(no-referrer|origin|strict-origin)$/i.test(back.get('referrer-policy') ?? '')) back.set('referrer-policy', 'same-origin')
  const html = page && !!said.body && /text\/html/i.test(back.get('content-type') ?? '') && !/^attachment/i.test(back.get('content-disposition') ?? '')
  if (length && !html && !said.headers.has('content-encoding')) back.set('content-length', length)
  // "/" is our own first page too, so neither may be kept as the other.
  if (home.pathname === '/') back.set('cache-control', 'no-store')
  return new Response(html ? withScript(said.body!, tag({ bare, nonce })) : said.body, { status: said.status, headers: back })
}
