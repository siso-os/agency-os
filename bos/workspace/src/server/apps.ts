// origin: siso build. The door for somebody's own AI app. It signs in as they would, in the browser, and gets short keys that work at /mcp and
// nowhere else; beside it stand the keys people make themselves. OAuth 2.1 (draft 13) as the Model Context Protocol writes it down in its
// revision 2026-07-28: RFC 9728 and 8414 say where, RFC 7636 (S256 only) ties a code to who asked, RFC 8707 a key to this address, RFC 9207 an
// answer to us. An app is known by a document at its own address, or, for older ones, by RFC 7591. Only hashes are kept.
import type { Person } from '../base/model.ts'
import { safe } from '../base/html.ts'
import { slowed } from '../wires/web.ts'
import { KEY_LASTS, KNOWN, MOST_KEYS, appOf, isComputer, knownAs, letsIn, mayConnect, nameOf, type App, type AppFor, type Linked, type LetIn } from '../apps/names.ts'
import type { Reach } from './reach.ts'
import type { Here } from './sight.ts'
import type { Keep } from './sql.ts'
import { LINES, LOOK } from './stop-page.ts'
import { placeOf } from './tries.ts'

const SECOND = 1_000, MINUTE = 60 * SECOND, DAY = 86_400_000
/** How long each is good for: the question on the page, the code it ends in, the key for the work, and the one that fetches the next. */
export const ASK_LASTS = 10 * MINUTE, CODE_LASTS = MINUTE, WORK_LASTS = 30 * MINUTE, NEXT_LASTS = 30 * DAY, WHOLE = 180 * DAY
/** Of questions nobody has opened yet, and of apps nobody has let in yet, so many from one address. */
const MOST_FROM = 20
const MOST_ASKS = 500, MOST_APPS = 10, MOST_ANNOUNCED = 200, MOST_DOC = 16_000, DOC_LASTS = 60 * MINUTE, NOTED = 5 * MINUTE
export const DOOR = '/letin', SCOPES = ['read', 'write'] as const

/** `client` and `to` (the address its keys are for) are what a key is looked at against; a key somebody made has neither. */
interface Grant extends Linked { client?: string; back?: string; to?: string }
interface Token { grant: string; what: 'work' | 'next' | 'spent' | 'own'; until: number }
/** An app as it describes itself. */
interface Client { id: string; name: string; backs: string[]; by?: string }
interface Asking extends LetIn { client: string; back: string; state?: string; proof: string; to: string; until: number; person?: string; /** Which address it came from. */ place: string }
interface Code { asking: Asking; person: string; reads: boolean; until: number; spent?: string }

const plain = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
const secret = () => plain(crypto.getRandomValues(new Uint8Array(32))), short = () => plain(crypto.getRandomValues(new Uint8Array(9)))
const hash = async (words: string) => plain(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(words))))

/** An address a browser may be sent back to: a website that is locked, or a program on the same computer. */
export function backHost(said: unknown): string | null {
  if (typeof said !== 'string' || said.length > 500 || !/^[\x21-\x7e]+$/.test(said) || /[\\#"<>]/.test(said) || !URL.canParse(said)) return null
  const { protocol, hostname, username, password } = new URL(said)
  if (username || password || !hostname) return null
  return protocol === 'https:' ? hostname : protocol === 'http:' && isComputer(hostname) ? hostname : null
}
/** Letter by letter. Only a program on somebody's own computer may name another port: it gets whichever is free (RFC 8252, 7.3). */
export function sameBack(known: string, said: string): boolean {
  if (known === said) return true
  const cut = (one: string) => /^(http:\/\/(?:127\.0\.0\.1|\[::1\]|localhost))(?::\d{1,5})?(\/.*)?$/.exec(one), a = cut(known), z = cut(said)
  return !!a && !!z && a[1] === z[1] && (a[2] ?? '') === (z[2] ?? '')
}
const listed = (said: unknown): string[] | null => (Array.isArray(said) && said.length > 0 && said.length <= 20 && said.every((one) => backHost(one)) ? (said as string[]) : null)
const with_ = (address: string, more: Record<string, string | undefined>) => { const said = new URLSearchParams(Object.entries(more).filter((one): one is [string, string] => one[1] !== undefined)); return `${address}${address.includes('?') ? '&' : '?'}${said}` }
const json = (value: unknown, status = 200, more: Record<string, string> = {}) => new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', pragma: 'no-cache', ...more } })
/** The errors have names of their own in the standard; an app reads those and not our words. */
const wrong = (error: string, error_description: string, status = 400, more: Record<string, string> = {}) => json({ error, error_description }, status, more)

/** The oldest of whoever has the most of them. */
function crowded<T>(some: T[], by: (one: T) => string): T | undefined { const many = new Map<string, T[]>(); for (const one of some) many.set(by(one), [...(many.get(by(one)) ?? []), one]); return [...many.values()].sort((a, z) => z.length - a.length)[0]?.[0] }

export interface Working { app: App; person: string; grant: string }
export async function openApps({ keep, here, reach, address, off, tell, now = Date.now, body }: {
  keep: Pick<Keep, 'secrets'>; here: Here; /** Reads the document an app describes itself in. Left out: such an app is not taken. */ reach?: Reach
  /** Our public address. Left out, only a browser on this machine can sign in: a name out of the request is anybody's to choose. */ address?: string
  /** Nobody signs in here, so nobody can sign an app in. */ off?: boolean
  tell(person: string, en: string, vi: string): void; now?: () => number
  body(request: Request, most: number): Promise<Uint8Array | null> }) {
  const { secrets } = keep, grants = new Map<string, Grant>(), asks = new Map<string, Asking>(), codes = new Map<string, Code>(), known = new Map<string, { one: Client; until: number }>()
  const knocks = slowed(60, MINUTE), announces = slowed(10, MINUTE), wrongs = slowed(20, MINUTE), strangers = slowed(20, MINUTE)
  for (const [, text] of await secrets.list('app/')) { const one = JSON.parse(text) as Grant; grants.set(one.id, one) }
  // One at a time: a code or a key that comes twice at the same moment is still taken once.
  let line: Promise<unknown> = Promise.resolve()
  const turn = <T>(run: () => Promise<T>): Promise<T> => { const next = line.then(run, run); line = next.catch(() => {}); return next }
  const rules = () => (off ? undefined : here.one('house', 'house')?.apps), vi = () => here.one('house', 'house')?.lang === 'vi'
  const may = (person: string) => !off && mayConnect(here, here.one('person', person))
  const save = (one: Grant) => secrets.put(`app/${one.id}`, JSON.stringify(one))
  const mint = async (kind: 'bosa' | 'bosn' | 'bosk', token: Token) => { const key = `${kind}_${secret()}`; await secrets.put(`apptoken/${await hash(key)}`, JSON.stringify(token)); return key }
  const read = async (key: string): Promise<Token | null> => { const text = await secrets.get(`apptoken/${await hash(key)}`); return text ? (JSON.parse(text) as Token) : null }
  /** What it was let in for is over from this moment; its keys are looked at against it, so they are too. */
  const drop = async (id: string) => { if (!grants.delete(id)) return; await secrets.take(`app/${id}`); for (const [key, text] of await secrets.list('apptoken/')) if ((JSON.parse(text) as Token).grant === id) await secrets.take(key) }
  const dropAll = async (which: (one: Grant) => boolean) => { let n = 0; for (const one of [...grants.values()]) if (which(one)) { await drop(one.id); n++ } return n }
  const stands = (one: Grant | undefined): one is Grant => !!one && one.until > now() && may(one.person) && (one.kind === 'key' || (!!one.back && letsIn(rules(), backHost(one.back) ?? '')))

  /** Where we are, for an app: our own address, or this machine as it was called. Nothing when neither can be relied on. */
  function base(request: Request): string | null {
    if (off) return null
    const at = new URL(address ?? request.url), locked = at.protocol === 'https:' || isComputer(at.hostname)
    return locked && (address || isComputer(at.hostname)) ? at.origin : null
  }
  const mcp = (at: string) => `${at}/mcp`
  /** The same address, whatever the size of its letters before the first slash. */
  const forUs = (said: string | null, at: string) => said === null || (URL.canParse(said) && !said.includes('#') && new URL(said).href === mcp(at))
  const page = (title: string, line: string, status = 400) => new Response(`<!doctype html><html lang="${vi() ? 'vi' : 'en'}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>${safe(here.one('house', 'house')?.name ?? '')}</title><style>${LOOK}</style><main><h1>${safe(title)}</h1><p>${safe(line)}</p></main></html>`, { status, headers: { ...LINES, 'x-frame-options': 'DENY' } })
  const say = (en: string, viet: string) => (vi() ? viet : en)

  const speaksFor = (by: string, host: string) => host === by || (knownAs(host) ?? host) === knownAs(by)
  /** Who is this that says it is an app? */
  async function clientOf(id: string, back: string): Promise<Client | null> {
    if (/^[\w-]{12}$/.test(id)) { const text = await secrets.get(`appclient/${id}`); return text ? (JSON.parse(text) as { one: Client }).one : null }
    if (!reach || id.length > 500 || !/^https:\/\/[^/?#]+\/[^#]+$/.test(id) || /\/\.{1,2}(?:\/|$|\?)/.test(id) || backHost(id) === null) return null
    const had = known.get(id); if (had && had.until > now()) return had.one
    // Nobody has us ask around for them: a website is spoken for by itself, and of places no owner knows only a few a minute are asked, whoever wants it.
    const from = new URL(id).hostname, host = backHost(back)
    if (!host || !letsIn(rules(), host)) return null
    if (!letsIn(rules(), from) && !knownAs(from) && strangers('all', now())) return null
    const { bytes, at } = await reach(id, MOST_DOC)
    if (at !== id) return null
    const doc = JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>, backs = listed(doc.redirect_uris), name = nameOf(doc.client_name), by = new URL(id).hostname
    // It may know several ways to show who it is. We ask for none of them, so it has to be content with that.
    const ways = [doc.token_endpoint_auth_method ?? 'none', ...(Array.isArray(doc.token_endpoint_auth_methods_supported) ? doc.token_endpoint_auth_methods_supported : [])]
    if (doc.client_id !== id || !backs || !name || !ways.includes('none') || 'client_secret' in doc) return null
    // A website is spoken for by itself: a document elsewhere does not send its people there.
    if (backs.some((one) => { const host = backHost(one)!; return !isComputer(host) && !speaksFor(by, host) })) return null
    const one: Client = { id, name, backs, by }
    known.delete(id); known.set(id, { one, until: now() + DOC_LASTS }); if (known.size > MOST_ANNOUNCED) known.delete(known.keys().next().value!)
    return one
  }

  async function authorize(request: Request, at: string, from: string): Promise<Response> {
    const { searchParams: said } = new URL(request.url), all = [...said.keys()], one = (key: string) => said.get(key) ?? undefined, id = one('client_id') ?? '', back = one('redirect_uri') ?? ''
    const twice = (key: string) => all.filter((each) => each === key).length > 1
    const bad = () => page(say('This app cannot be let in', 'Không thể cho ứng dụng này vào'), say('It did not say who it is in a way we can check. Nothing was opened. Remove it in your app and add our address again.', 'Ứng dụng không cho biết nó là ai theo cách kiểm tra được. Chưa có gì được mở. Hãy xoá nó trong ứng dụng của bạn rồi thêm lại địa chỉ của chúng tôi.'))
    // Until we know that the address is the app's own, nobody is sent to it.
    if (twice('client_id') || twice('redirect_uri')) return bad()
    const host = backHost(back)
    if (!host || (/^https:/.test(id) && URL.canParse(id) && !isComputer(host) && !speaksFor(new URL(id).hostname, host))) return bad()
    // Asked before anything is fetched: an address nobody lets in is no reason to go anywhere.
    if (!letsIn(rules(), host)) return page(say('An owner has not let this app in', 'Chủ chưa cho phép ứng dụng này'), say(`${isComputer(host) ? 'Programs on a computer' : host} can be let in under Settings, Connected apps.`, `Có thể cho phép ${isComputer(host) ? 'chương trình trên máy tính' : host} trong Cài đặt, Ứng dụng đã kết nối.`), 403)
    const client = await clientOf(id, back).catch(() => null)
    if (!client || !client.backs.some((each) => sameBack(each, back))) return bad()
    const state = one('state'), no = (error: string, error_description: string) => new Response(null, { status: 302, headers: { location: with_(back, { error, error_description, state, iss: at }), 'cache-control': 'no-store' } })
    if (all.some((key) => key !== 'resource' && twice(key))) return no('invalid_request', 'A parameter was sent twice.')
    if (one('response_type') !== 'code') return no('unsupported_response_type', 'Only a code is given.')
    if (!/^[\w-]{43}$/.test(one('code_challenge') ?? '') || one('code_challenge_method') !== 'S256') return no('invalid_request', 'A code_challenge with S256 is needed.')
    if (said.getAll('resource').some((each) => !forUs(each, at))) return no('invalid_target', `Only ${mcp(at)} can be asked for.`)
    if ((state?.length ?? 0) > 2_000) return no('invalid_request', 'The state is too long.')
    const scopes = (one('scope') ?? '').split(' ').filter(Boolean), writes = !scopes.some((each) => (SCOPES as readonly string[]).includes(each)) || scopes.includes('write')
    const place = placeOf(from); for (const [key, each] of asks) if (each.until < now()) asks.delete(key)
    // Whoever asks a lot pushes out their own, and never one that somebody has before them.
    const crowd = [...asks].filter(([, each]) => !each.person), own = crowd.filter(([, each]) => each.place === place); if (own.length >= MOST_FROM) asks.delete(own[0]![0]); else if (asks.size >= MOST_ASKS) asks.delete((crowded(crowd, ([, each]) => each.place) ?? [...asks][0]!)[0])
    const which = knownAs(host), computer = isComputer(host), key = secret()
    asks.set(key, { name: which ? KNOWN[which]!.name : client.name, host, ...(client.by ? { by: client.by } : {}), computer, writes, known: !!which, client: client.id, back, ...(state === undefined ? {} : { state }), proof: one('code_challenge')!, to: mcp(at), until: now() + ASK_LASTS, place })
    return new Response(null, { status: 302, headers: { location: `${at}/#/settings/apps/ask/${key}`, 'cache-control': 'no-store' } })
  }

  async function register(request: Request, from: string): Promise<Response> {
    if (announces(placeOf(from), now())) return wrong('temporarily_unavailable', 'Too many at once. Try again in a minute.', 429, { 'retry-after': '60' })
    const bytes = await body(request, MOST_DOC); let said: Record<string, unknown> | null = null
    try { said = bytes && (JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>) } catch { /* said below */ }
    if (!said || typeof said !== 'object') return wrong('invalid_client_metadata', 'Send one JSON object.')
    const backs = listed(said.redirect_uris)
    if (!backs || backs.some((one) => !letsIn(rules(), backHost(one)!))) return wrong('invalid_redirect_uri', 'Every redirect address has to be one that an owner of this business lets in.')
    const all = (await secrets.list('appclient/')).map(([key, text]) => ({ key, ...(JSON.parse(text) as { one: Client; at: number; from?: string }) })), used = new Set([...grants.values()].map((one) => one.client)), idle = all.filter((one) => !used.has(one.one.id)).sort((a, z) => a.at - z.at)
    const place = (await hash(placeOf(from))).slice(0, 8), old = idle.filter((one) => now() - one.at > DAY), fresh = idle.filter((one) => now() - one.at <= DAY), own = fresh.filter((one) => one.from === place)
    if (own.length >= MOST_FROM) old.push(own[0]!); else if (fresh.length >= MOST_ANNOUNCED) old.push(crowded(fresh, (one) => one.from ?? '')!)
    for (const one of old) await secrets.take(one.key)
    const one: Client = { id: short(), name: nameOf(said.client_name) || 'App', backs }
    await secrets.put(`appclient/${one.id}`, JSON.stringify({ one, at: now(), from: place }))
    return json({ client_id: one.id, client_id_issued_at: Math.floor(now() / SECOND), client_name: one.name, redirect_uris: backs, grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none' }, 201)
  }

  const handOver = async (one: Grant) => ({ access_token: await mint('bosa', { grant: one.id, what: 'work', until: now() + WORK_LASTS }), token_type: 'Bearer', expires_in: WORK_LASTS / SECOND, refresh_token: await mint('bosn', { grant: one.id, what: 'next', until: Math.min(one.until, now() + NEXT_LASTS) }), scope: one.reads ? 'read' : 'read write' })
  async function token(request: Request, at: string, from: string): Promise<Response> {
    // Everybody who uses one AI company comes from the same few addresses: wrong tries slow down wrong tries, and a right one always opens.
    const place = placeOf(from), no = (error: string, words: string) => (wrongs(place, now()) ? wrong('temporarily_unavailable', 'Too many wrong tries. Wait a minute.', 429, { 'retry-after': '60' }) : wrong(error, words))
    if (!/^application\/x-www-form-urlencoded\b/i.test(request.headers.get('content-type') ?? '')) return no('invalid_request', 'Send it as a form.')
    const bytes = await body(request, 16_000)
    if (!bytes) return no('invalid_request', 'That is too long.')
    const said = new URLSearchParams(new TextDecoder().decode(bytes)), one = (key: string) => said.get(key) ?? ''
    if ([...said.keys()].some((key, n, all) => key !== 'resource' && all.indexOf(key) !== n)) return no('invalid_request', 'A parameter was sent twice.')
    if (said.getAll('resource').some((each) => !forUs(each, at))) return no('invalid_target', `Only ${mcp(at)} can be asked for.`)
    if (one('grant_type') === 'authorization_code') return turn(async () => {
      const key = await hash(one('code')), code = codes.get(key), had = code?.asking
      if (!code || !had || code.until + ASK_LASTS < now() || had.client !== one('client_id') || had.to !== mcp(at) || (said.has('redirect_uri') && had.back !== one('redirect_uri')) || !/^[\w.~-]{43,128}$/.test(one('code_verifier')) || (await hash(one('code_verifier'))) !== had.proof) return no('invalid_grant', 'That code opens nothing.')
      // The whole of it a second time: one of the two who came with it stole it, so nobody keeps what it gave.
      if (code.spent) { await drop(code.spent); return no('invalid_grant', 'That code was used already.') }
      if (code.until < now() || !may(code.person) || !letsIn(rules(), had.host)) return no('invalid_grant', 'That code opens nothing any more.')
      // One for each person and app. On computers there may be several of the same.
      if (!had.computer) await dropAll((each) => each.person === code.person && each.kind === 'app' && each.host === had.host)
      const theirs = [...grants.values()].filter((each) => each.person === code.person && each.kind === 'app').sort((a, z) => (a.used ?? a.at) - (z.used ?? z.at)); while (theirs.length >= MOST_APPS) await drop(theirs.shift()!.id)
      const made: Grant = { id: short(), person: code.person, kind: 'app', for: 'app', name: had.name, host: had.host, reads: code.reads, at: now(), until: now() + WHOLE, client: had.client, back: had.back, to: had.to }
      await save(made); grants.set(made.id, made); code.spent = made.id
      tell(made.person, `${made.name} is connected now and works as you. If that was not you, end it in the settings.`, `${made.name} đã kết nối và làm việc với tư cách của bạn. Nếu không phải bạn, hãy ngắt trong cài đặt.`)
      return json(await handOver(made))
    })
    if (one('grant_type') === 'refresh_token') return turn(async () => {
      const given = one('refresh_token'), had = /^bosn_[\w-]{43}$/.test(given) ? await read(given) : null, grant = had ? grants.get(had.grant) : undefined
      if (!had || !grant || (had.what !== 'next' && had.what !== 'spent') || grant.client !== one('client_id')) return no('invalid_grant', 'That key opens nothing.')
      // Somebody has it who should not, and nobody can say which of the two.
      if (had.what === 'spent') { await drop(grant.id); tell(grant.person, `${grant.name} was signed out: a key of it was used twice, so somebody else may have had it. Connect it again.`, `${grant.name} đã bị ngắt: một khoá của nó được dùng hai lần, có thể người khác đã có khoá đó. Hãy kết nối lại.`); return no('invalid_grant', 'That key was used already, so the whole connection has ended.') }
      if (had.until < now() || !stands(grant) || grant.to !== mcp(at)) return no('invalid_grant', 'That connection has ended.')
      const asked = one('scope').split(' ').filter(Boolean)
      if (asked.includes('write') && grant.reads) return no('invalid_scope', 'It was let in to read only.')
      await secrets.put(`apptoken/${await hash(given)}`, JSON.stringify({ ...had, what: 'spent' } satisfies Token))
      return json(await handOver(grant))
    })
    return no('unsupported_grant_type', 'A code or a refresh token.')
  }

  /** What an app is told that has no key, or one that does not fit. */
  const challenge = (request: Request, more = '') => { const at = rules()?.on ? base(request) : null; return at ? `Bearer ${more}resource_metadata="${at}/.well-known/oauth-protected-resource/mcp", scope="read write"` : 'Bearer' }
  return {
    challenge,
    /** What somebody gives their app. */
    at: (request: Request) => { const at = base(request); return at && mcp(at) },
    /** The documents an app finds us by, and the three things it asks. Null: that is not asked here. */
    async open(request: Request, path: string, from: string): Promise<Response | null> {
      const { method } = request, at = rules()?.on ? base(request) : null, is = (how: string, where: string) => method === how && path === where
      if (!at) return path === `${DOOR}/authorize` ? page(say('Nobody lets apps in here', 'Ở đây chưa cho ứng dụng nào vào'), off ? say('This is a demo.', 'Đây là bản dùng thử.') : rules()?.on ? say('This business has no safe address of its own yet. Whoever runs the server sets ADDRESS to one that begins with https.', 'Doanh nghiệp này chưa có địa chỉ an toàn. Người vận hành cần đặt ADDRESS bắt đầu bằng https.') : say('An owner can switch it on under Settings, Connected apps.', 'Chủ có thể bật trong Cài đặt, Ứng dụng đã kết nối.'), 404) : json({ why: say('There is nothing here.', 'Không có gì ở đây.') }, 404)
      const shown = { 'access-control-allow-origin': '*', 'cache-control': 'public, max-age=300' }
      if (is('GET', '/.well-known/oauth-protected-resource/mcp') || is('GET', '/.well-known/oauth-protected-resource')) return json({ resource: mcp(at), authorization_servers: [at], scopes_supported: SCOPES, bearer_methods_supported: ['header'], resource_name: here.one('house', 'house')?.name }, 200, shown)
      if (is('GET', '/.well-known/oauth-authorization-server')) return json({ issuer: at, authorization_endpoint: `${at}${DOOR}/authorize`, token_endpoint: `${at}${DOOR}/token`, registration_endpoint: `${at}${DOOR}/register`, revocation_endpoint: `${at}${DOOR}/revoke`, scopes_supported: SCOPES, response_types_supported: ['code'], response_modes_supported: ['query'], grant_types_supported: ['authorization_code', 'refresh_token'], token_endpoint_auth_methods_supported: ['none'], revocation_endpoint_auth_methods_supported: ['none'], code_challenge_methods_supported: ['S256'], client_id_metadata_document_supported: !!reach, authorization_response_iss_parameter_supported: true }, 200, shown)
      if (!path.startsWith(`${DOOR}/`)) return json({ why: say('There is nothing here.', 'Không có gì ở đây.') }, 404)
      if (is('GET', `${DOOR}/authorize`)) return knocks(placeOf(from), now()) ? page(say('That was a lot at once', 'Quá nhiều lần một lúc'), say('Wait a minute, then try again.', 'Hãy đợi một phút rồi thử lại.'), 429) : authorize(request, at, from)
      if (is('POST', `${DOOR}/register`)) return register(request, from)
      if (is('POST', `${DOOR}/token`)) return token(request, at, from)
      // An app that says goodbye. Whether there was such a key is not said (RFC 7009).
      if (is('POST', `${DOOR}/revoke`)) { const bytes = await body(request, 16_000), given = bytes ? new URLSearchParams(new TextDecoder().decode(bytes)).get('token') ?? '' : '', had = /^bos[ank]_[\w-]{43}$/.test(given) ? await read(given) : null; if (had) await turn(() => drop(had.grant)); return new Response(null, { status: 200, headers: { 'cache-control': 'no-store' } }) }
      return json({ why: say('There is nothing here.', 'Không có gì ở đây.') }, [`${DOOR}/authorize`, `${DOOR}/register`, `${DOOR}/token`, `${DOOR}/revoke`].includes(path) ? 405 : 404)
    },
    /** Whose app or key this is, from the `Authorization` line and nowhere else. Looked at against how things stand now, each time. */
    async of(request: Request): Promise<Working | null> {
      const given = /^Bearer (bos[ak]_[\w-]{43})$/i.exec(request.headers.get('authorization') ?? '')?.[1], had = given ? await read(given) : null, grant = had ? grants.get(had.grant) : undefined, at = base(request)
      if (!had || (had.what !== 'work' && had.what !== 'own') || had.until < now() || !stands(grant)) return null
      if (grant.kind === 'app' && (!at || grant.to !== mcp(at))) return null
      if (now() - (grant.used ?? 0) > NOTED) { const next = { ...grant, used: now() }; grants.set(grant.id, next); await save(next) }
      return { app: appOf(grant), person: grant.person, grant: grant.id }
    },
    /** What the page asks. The first who looks is the one it is for. */
    ask(id: string, person: string): LetIn | null {
      const one = asks.get(id)
      if (!one || one.until < now() || (one.person && one.person !== person)) return null
      one.person = person
      const { name, host, by, computer, writes, known: isKnown } = one
      return { name, host, ...(by && by !== host ? { by } : {}), computer, writes, known: isKnown }
    },
    may,
    async answer(id: string, person: string, yes: boolean, reads: boolean): Promise<string | null> {
      const one = asks.get(id)
      if (!one || one.until < now() || one.person !== person) return null
      asks.delete(id)
      const { back, state, to } = one, iss = to.slice(0, -4)
      if (!yes) return with_(back, { error: 'access_denied', state, iss })
      if (!may(person)) return null
      for (const [key, each] of codes) if (each.until + ASK_LASTS < now()) codes.delete(key)
      const code = secret(); codes.set(await hash(code), { asking: one, person, reads: reads || !one.writes, until: now() + CODE_LASTS })
      return with_(back, { code, state, iss })
    },
    list: (person: string, all: boolean): Linked[] => [...grants.values()].filter((one) => (all || one.person === person) && one.until > now()).map(({ client: _client, back: _back, to: _to, ...one }) => one).sort((a, z) => (z.used ?? z.at) - (a.used ?? a.at)),
    /** A key of their own, shown this once. `many`: they have as many as anybody gets. */
    make: (person: string, what: Exclude<AppFor, 'app'>, name: string): Promise<(Linked & { key: string }) | 'many' | 'no'> => turn(async () => {
      if (!may(person)) return 'no'
      await dropAll((one) => one.person === person && one.until < now())
      if ([...grants.values()].filter((one) => one.person === person && one.kind === 'key').length >= MOST_KEYS) return 'many'
      const id = short(), until = now() + KEY_LASTS, key = await mint('bosk', { grant: id, what: 'own', until }), one: Grant = { id, person, kind: 'key', for: what, name: nameOf(name), reads: what === 'read', end: key.slice(-4), at: now(), until }
      await save(one); grants.set(id, one); return { id, person, kind: 'key', for: what, name: one.name, reads: one.reads, end: one.end, at: one.at, until, key }
    }),
    end: (id: string, person: string | null) => turn(async () => { const one = grants.get(id); if (!one || (person !== null && one.person !== person)) return false; await drop(id); return true }),
    endAll: (person: string | null, except?: string) => turn(() => dropAll((one) => (except ? one.person !== except : person === null || one.person === person))),
    /** Somebody left, or chose a new password: whoever knew the old one is out here too. */
    async gone(person: string) { for (const [key, one] of asks) if (one.person === person) asks.delete(key); for (const [key, one] of codes) if (one.person === person) codes.delete(key); return turn(() => dropAll((one) => one.person === person)) },
    /** The rules, a role or somebody's roles have changed: what nobody may have any more is over at once. Gives whose. */
    look: () => turn(async () => { const over = [...grants.values()].filter((one): boolean => !stands(one)); for (const one of over) await drop(one.id); return over.map((one) => one.id) }),
    /** Keys that are too old to open anything are thrown away. */
    async tidy() { let n = 0; for (const [key, text] of await secrets.list('apptoken/')) { const one = JSON.parse(text) as Token; if (one.until < now() || !grants.has(one.grant)) { await secrets.take(key); n++ } } return n + (await turn(() => dropAll((one) => one.until < now()))) },
    isOver: (id: string) => !grants.has(id),
  }
}
export type Apps = Awaited<ReturnType<typeof openApps>>
