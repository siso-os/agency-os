// origin: siso build. The door of a short link (`/r/<code>`), and how what brought somebody stays with them: which link and when, never who.
// Only a shop that switched it on keeps it in the browser, for 90 days. Everybody else's visitors get nothing stored: the words stand in the addresses
// of the pages they go through, and are gone with the visit.
// Taps are gathered for a moment and written together, so that a busy evening is one line in the book and not a thousand.
import type { Box } from '../base/box.ts'
import type { Came, Touch } from '../base/model.ts'
import { slowed } from '../wires/web.ts'
import { houseAt } from '../server/outside.ts'
import { dayAt } from '../shop-brand/rewards.ts'
import { isMachine, isOut, KEEPS_DAYS, ROUTE, tapped, touchOf } from './route.ts'
import { chatAt } from './chat.ts'
import { awayOf, mainShop, pathOf, shopsOf } from '../shop/shops.ts'
import { cameAgain, lastOf, readCame, REMEMBERS, touchIn, writeCame } from './touch.ts'

const NAME = 'came', MINUTE = 60_000, GATHER = 4_000, /** An address that is opened again later than this is another visit. */ VISIT = 12 * 60 * MINUTE
/** Did the shop choose to have it remembered in the browser? */
export const remembers = (box: Box, site = mainShop(box)): boolean => site?.shop?.remembers === true
/** What an address of ours says: what it was given on the way, and the words of an advert. */
function inAddress(at: URL, now: number): Came | undefined {
  const had = readCame(at.searchParams.get(NAME) ?? undefined, now)
  return cameAgain(had && now - lastOf(had).at <= VISIT ? had : undefined, touchIn(at.searchParams, now))
}
/** A part of a page is asked for without them: then the page it was asked from says it. */
function askedFrom(request: Request, now: number): Came | undefined {
  try { const from = new URL(request.headers.get('referer') ?? ''); return from.host === new URL(request.url).host ? inAddress(from, now) : undefined } catch { return }
}
export const cameBy = (request: Request, keeps: boolean, now = Date.now()): Came | undefined => (!keeps ? inAddress(new URL(request.url), now) ?? askedFrom(request, now) : readCame(/(?:^|;\s*)came=([\w-]*)/.exec(request.headers.get('cookie') ?? '')?.[1], now))
const kept = (request: Request, came: Came) => `${NAME}=${writeCame(came)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${REMEMBERS / 1000}${request.url.startsWith('https:') ? '; Secure' : ''}`
/** At an address of its own a shop begins at "/", and every page there is ours. */
const IN_SHOP = /^\/(?:s|shops\/[a-z0-9-]+)\/[ai]\//, AT_HOME = /^\/(?!\/|[ai]\/)/
/** The same address, with what brought them in it. Only pages: a picture or a file needs none. */
const along = (to: string, came: string, and = '&', home = false): string => ((home ? AT_HOME.test(to) : isOut(to) && !IN_SHOP.test(to)) && !/[?&;]came=/.test(to) ? carry(to, came, and) : to)
function carry(to: string, came: string, and = '&'): string {
  const [page = '', part] = to.split('#', 2); return `${page}${page.includes('?') ? and : '?'}${NAME}=${came}${part === undefined ? '' : `#${part}`}`
}
/** Every way on from a page. `data-go` and `data-to` are addresses under `/o/` (`outside/run.ts`). A form that only asks loses the words of its address, so they are a field of it. */
const waysOn = (html: string, came: string, home: boolean): string => html.replace(/<(?:a|form|button)\s[^>]*>/gi, (tag) => {
  const asks = /^<form/i.test(tag) && !/\smethod="post"/i.test(tag)
  if (asks) return `${tag}<input type="hidden" name="${NAME}" value="${came}">`
  return tag.replace(/(\s(?:href|action|formaction)=")([^"]*)"/gi, (_, name: string, to: string) => `${name}${along(to, came, '&amp;', home)}"`).replace(/(\sdata-(?:go|to)=")([^"]*)"/g, (_, name: string, to: string) => `${name}${along(`/o/${to}`, came, '&amp;').slice(3)}"`)
})
async function carried(request: Request, answer: Response, now: number, home: boolean): Promise<Response> {
  const came = isMachine(request.headers.get('user-agent')) ? undefined : cameBy(request, false, now); if (!came) return answer
  const words = writeCame(came), headers = new Headers(answer.headers), type = headers.get('content-type') ?? ''
  for (const name of ['location', 'x-to']) { const to = headers.get(name); if (to) headers.set(name, along(to, words, '&', home)) }
  if (!answer.body || !/^(text\/html|application\/json)/.test(type)) return new Response(answer.body, { status: answer.status, headers })
  const text = await answer.text(); headers.delete('content-length')
  if (type.startsWith('text/html')) return new Response(waysOn(text, words, home), { status: answer.status, headers })
  const said = JSON.parse(text) as { html?: string; to?: string }
  return new Response(JSON.stringify({ ...said, ...(said.html ? { html: waysOn(said.html, words, home) } : {}), ...(said.to ? { to: along(`/o/${said.to}`, words).slice(3) } : {}) }), { status: answer.status, headers })
}
/** A page of ours answers. What brought them goes on with them: in the browser where the shop chose that, else in the ways on from this page. */
export async function remember(request: Request, answer: Response, keeps: boolean, now = Date.now(), home = false): Promise<Response> {
  if (!keeps) return carried(request, answer, now, home)
  if (request.method !== 'GET' || answer.status !== 200 || !answer.headers.get('content-type')?.startsWith('text/html')) return answer
  // Somebody led here from another address of ours has it in the address, and no browser of theirs knows it here yet.
  const url = new URL(request.url), had = cameBy(request, true, now), came = had ? (touchIn(url.searchParams, now) && cameAgain(had, touchIn(url.searchParams, now))) : inAddress(url, now); if (came) answer.headers.append('set-cookie', kept(request, came))
  return answer
}

interface Door { box: Box; inTurn: <T>(run: () => Promise<T>) => Promise<T>; /** The number WhatsApp answers on, when it is joined up. */ line: () => Promise<string | undefined> }
export function openRoutes({ box, inTurn, line }: Door) {
  const looking = slowed(120, MINUTE), counting = slowed(20, MINUTE), wait = new Map<string, number>(); let timer: ReturnType<typeof setTimeout> | undefined
  const write = () => inTurn(async () => {
    timer = undefined; if (!wait.size) return
    const some = [...wait]; wait.clear(); const zone = box.one('house', 'house')?.zone ?? 'UTC', day = dayAt(Date.now(), zone)
    box.quietly(() => { for (const [id, many] of some) { const one = box.one('route', id); if (one) box.patch('route', id, { taps: tapped(one.taps, day, many, dayAt(Date.now() - KEEPS_DAYS * 86_400_000, zone)) }) } })
    await box.settled()
  }).catch((error) => console.error(error))
  return {
    write, stop: async () => { if (timer) { clearTimeout(timer); await write() } },
    async open(request: Request, path: string, from: string): Promise<Response> {
      const bare = (status: number, headers: Record<string, string> = {}) => new Response(null, { status, headers: { 'cache-control': 'no-store', 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex', ...headers } })
      if (request.method !== 'GET' && request.method !== 'HEAD') return bare(405, { allow: 'GET, HEAD' })
      const whom = houseAt(from), code = path.toLowerCase(); if (looking(whom)) return bare(429, { 'retry-after': '60' })
      const one = ROUTE.test(code) ? box.all('route').find((each) => each.code === code) : undefined, shop = shopsOf(box).find((each) => each.on), front = shop && `${pathOf(shop)}/`
      // One that is shut, or was never there, still brings whoever scanned an old poster to the shop.
      if (!one || one.off) return front ? bare(302, { location: awayOf(box, front) ?? front }) : bare(404)
      const now = Date.now(), touch: Touch = touchOf(one, now), to = one.to === 'chat' ? chatAt(box, one.code, await line()) ?? front : one.to; if (!to) return bare(404)
      const away = awayOf(box, to), answer = bare(302, { location: away ?? to })
      if (request.method === 'GET' && !isMachine(request.headers.get('user-agent')) && !/prefetch|prerender/i.test(request.headers.get('sec-purpose') ?? request.headers.get('purpose') ?? '')) {
        const keeps = remembers(box), came = cameAgain(cameBy(request, keeps, now), touch)!
        if (keeps && !away) answer.headers.append('set-cookie', kept(request, came)); else answer.headers.set('location', away ? carry(away, writeCame(came)) : along(to, writeCame(came)))
        if (!counting(whom)) { wait.set(one.id, (wait.get(one.id) ?? 0) + 1); timer ??= setTimeout(() => void write(), GATHER) }
      }
      return answer
    },
  }
}
