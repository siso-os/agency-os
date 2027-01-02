// origin: siso build. The ways in. A person comes in by a link that works once, or by a name and a password (ways.ts), and is then signed
// in on that browser; an agent by a key in every request. Only the SHA-256 of each is kept, so whoever reads the store cannot come in with it.
import { guardResponse, onDeparture } from './revocation.ts'
import { Shut } from './ways.ts'
import type { AgentKey, Session } from '../base/model.ts'
import type { Here } from './sight.ts'
import { GRACE, type Ticket, type Account, type appLogin } from './app-login.ts'
import type { Seal } from './seal.ts'
import type { Keep } from './sql.ts'

const HOUR = 3_600_000, DAY = 24 * HOUR
export const LINK_LASTS = 7 * DAY, SESSION_LASTS = 30 * DAY, KNOWN_LASTS = 180 * DAY
interface Link { person: string; by: string | null; until: number }
interface Kept { external?: boolean; id: string; person: string; where: string; at: number; seen: number; until: number; /** What was said as they came in, hashed. */ said?: string; /** They came in by a link somebody made for whoever lost their way in: until then a new password needs no old one. */ back?: number }
/** So long after such a link. */
const BACK = 30 * 60_000

const plain = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
const secret = () => plain(crypto.getRandomValues(new Uint8Array(32))), short = () => plain(crypto.getRandomValues(new Uint8Array(9)))
const hash = async (words: string) => plain(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(words))))
/** "Firefox, Windows": enough to know your own browsers apart. */
export function whereFrom(agent: string): string {
  const browser = /Edg\//.test(agent) ? 'Edge' : /OPR\//.test(agent) ? 'Opera' : /Firefox\/|FxiOS/.test(agent) ? 'Firefox' : /Chrome\/|CriOS/.test(agent) ? 'Chrome' : /Safari\//.test(agent) ? 'Safari' : ''
  const on = /iPhone/.test(agent) ? 'iPhone' : /iPad/.test(agent) ? 'iPad' : /Android/.test(agent) ? 'Android' : /Mac OS X/.test(agent) ? 'Mac' : /Windows/.test(agent) ? 'Windows' : /Linux/.test(agent) ? 'Linux' : ''
  return [browser, on].filter(Boolean).join(', ')
}

/** So many wrong tries from one address, and it has to wait: a minute, then two, then four, up to a quarter of an hour. */
const FREE = 10, FORGET = 15 * 60_000
function slowly({ secrets }: Keep) {
  const tries = new Map<string, { n: number; at: number }>(), KEY = 'limits/door', save = () => { void secrets.put(KEY, JSON.stringify([...tries].slice(-1_000))).catch((error) => console.error(error)) }
  // A server that was started again still knows who tried too often.
  void secrets.get(KEY).then((text) => { if (text) for (const [from, one] of JSON.parse(text) as [string, { n: number; at: number }][]) if (!tries.has(from) && Date.now() - one.at < FORGET) tries.set(from, one) }).catch((error) => console.error(error))
  return {
    wait(from: string) { const one = tries.get(from), left = one && one.n >= FREE ? one.at + Math.min(FORGET, 60_000 * 2 ** (one.n - FREE)) - Date.now() : 0; return Math.max(0, left) },
    wrong(from: string) {
      const now = Date.now()
      for (const [key, one] of tries) if (now - one.at > FORGET) tries.delete(key); else break
      const n = (tries.get(from)?.n ?? 0) + 1
      tries.delete(from); tries.set(from, { n, at: now }); save()
      return n
    },
    right(from: string) { if (tries.delete(from)) save() },
  }
}

/** `ended` is told the id of a session that is over, so what it still has open can be closed. */
export function doors(keep: Keep, here: Here, ended: (session: string) => void) {
  const { secrets } = keep, tries = slowly(keep), over = new Set<string>(), closed = new Set<string>(), pendingEnds = new Map<string, string>()
  const canWrite = () => keep.writersOpen?.() !== false
  const flushPendingEnds = async () => {
    if (!pendingEnds.size || !canWrite()) return
    const entries = [...pendingEnds]
    pendingEnds.clear()
    for (let i = 0; i < entries.length; i += 1) {
      const [key, id] = entries[i]!
      try {
        await secrets.take(key)
        if (provider) await secrets.take('app-ticket/' + id)
      } catch (error) {
        for (let j = i; j < entries.length; j += 1) {
          const [k, v] = entries[j]!
          pendingEnds.set(k, v)
        }
        throw error
      }
    }
  }
  const read = async <T>(key: string) => { const text = await secrets.get(key); return text ? (JSON.parse(text) as T) : null }
  const all = async <T>(prefix: string) => (await secrets.list(prefix)).map(([key, text]) => [key, JSON.parse(text) as T] as const)
  // Cookies are the same for every port of a host: two of these on one machine would sign each other out.
  const nameOf = (request: Request) => `bos${new URL(request.url).port}`
  const cookieOf = (request: Request) => (request.headers.get('cookie') ?? '').split(/;\s*/).find((one) => one.startsWith(`${nameOf(request)}=`))?.slice(nameOf(request).length + 1)
  const cookie = (request: Request, value: string, seconds: number) => `${nameOf(request)}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${seconds}${request.url.startsWith('https:') ? '; Secure' : ''}`
  type Bound = { live: AbortController; ticket: Ticket; key: string; person: string; timer?: ReturnType<typeof setTimeout>; saving?: Promise<void> }
  const tickets = new Map<string, Bound>()
  let provider: ReturnType<typeof appLogin> | undefined, seal: Seal | undefined, scope = ''
  const forget = (id: string) => { const bound = tickets.get(id); clearTimeout(bound?.timer); tickets.delete(id); bound?.live.abort() }
  const end = async (key: string, id: string) => {
    const bound = tickets.get(id)
    forget(id)
    over.add(key); closed.add(id)
    if (canWrite()) {
      pendingEnds.delete(key)
      await secrets.take(key); ended(id)
      if (bound) await bound.saving?.catch(() => {})
      if (bound || provider) await secrets.take('app-ticket/' + id)
    } else {
      pendingEnds.set(key, id)
      ended(id)
    }
    bound?.ticket.leave()
  }
  const label = (id: string, person: string) => JSON.stringify([scope, id, person])
  const persist = async (id: string, bound: Bound) => {
    if (!seal?.ready) throw new Error('App sessions require the workspace sealing key')
    if (!canWrite()) return
    const { username, cookie, confirmed, expires } = bound.ticket
    const data = await seal.shut(label(id, bound.person), JSON.stringify({ username, cookie, confirmed, expires }))
    if (tickets.get(id) === bound) await secrets.put('app-ticket/' + id, data)
  }
  const save = (id: string, bound: Bound) => bound.saving = (bound.saving ?? Promise.resolve()).catch(() => {}).then(() => persist(id, bound))
  async function check(id: string, bound: Bound, quick = false) {
    // A quick refresh may keep a session, but only a full check may time it out.
    const short = quick && Date.now() - bound.ticket.confirmed < GRACE
    let ok = await bound.ticket.check(short)
    if (short && ok === undefined && Date.now() - bound.ticket.confirmed >= GRACE) ok = await bound.ticket.check()
    if (tickets.get(id) !== bound) return false
    if (ok === false || (ok === undefined && Date.now() - bound.ticket.confirmed >= GRACE)) return false
    if (ok) await save(id, bound)
    return true
  }
  function schedule(id: string, bound: Bound) {
    if (tickets.get(id) !== bound) return
    const since = Date.now() - bound.ticket.confirmed
    const delay = since >= 45000 ? 10000 : 45000
    bound.timer = setTimeout(() => { void poll().catch(() => schedule(id, bound)) }, Math.min(delay, Math.max(1000, GRACE - since)))
    async function poll() {
      const one = await read<Kept>(bound.key)
      if (tickets.get(id) !== bound) return
      if (!one || one.until <= Date.now() || !await check(id, bound)) {
        if (tickets.get(id) === bound) await end(bound.key, id)
      } else schedule(id, bound)
    }
  }
  // With company sign-in, only owners can use a channel without a bound app session.
  const allows = (person: string, session?: string) => {
    const one = here.one('person', person)
    return !!one && !one.left && (!provider || one.access === 'owner' ||
      (!!session && !closed.has(session) && tickets.get(session)?.person === person))
  }
  const works = (person: string) => { const one = here.one('person', person); return !!one && !one.agent && !one.left }
  const generation = new Map<string, number>()
  onDeparture(keep, ({ person, sessions }) => {
    generation.set(person, (generation.get(person) ?? 0) + 1)
    for (const { key, id } of sessions) {
      const bound = tickets.get(id)
      over.add(key); closed.add(id); forget(id); ended(id)
      bound?.ticket.leave()
    }
  })
  /** Capture before asynchronous proof or hashing, then check again before issuing anything. */
  const current = (person: string) => {
    const at = generation.get(person)
    return () => works(person) && generation.get(person) === at
  }
  const requireCurrent = (live: () => boolean) => { if (!live()) throw new Shut(401, 'Sign in again.') }
  /** Only an owner makes a way in for somebody else: a link of one who is none any more is a way back in under another name. */
  const stands = ({ person, by }: Link) => allows(person) && (by === null || by === person || (works(by) && here.one('person', by)?.access === 'owner'))
  // One at a time: two ways in made or taken at the same moment must not both see that there is none.
  let line: Promise<unknown> = Promise.resolve()
  const turn = <T>(run: () => Promise<T>): Promise<T> => { const next = line.then(run, run); line = next.catch(() => {}); return next }
  const start = async (pass: string, person: string, request: Request, more: Partial<Kept> = {}) => {
    const live = current(person), key = 'session/' + await hash(pass), now = Date.now()
    requireCurrent(live)
    await secrets.put(key, JSON.stringify({ id: short(), person, where: whereFrom(request.headers.get('user-agent') ?? ''), at: now, seen: now, until: now + SESSION_LASTS, ...more } satisfies Kept))
    requireCurrent(live)
    guardResponse(request, live)
    return { person, cookie: cookie(request, pass, SESSION_LASTS / 1000) }
  }
  /** A browser that was in before is known by a cookie of its own, which opens nothing. */
  const knownOf = (request: Request) => (request.headers.get('cookie') ?? '').split(/;\s*/).find((one) => one.startsWith(`${nameOf(request)}k=`))?.slice(nameOf(request).length + 2)
  /** Somebody who asked to come in, and has no answer yet: the same link opens once it is a yes. */
  /** A link is over: used, replaced or called back. Its digest stays, and until when, never whose it was, so that who comes again with it is known not to guess. */
  const spend = async (key: string) => { const text = await secrets.take(key); if (text) await secrets.put('was-' + key, String(Date.now() + KNOWN_LASTS)); return text }
  const waits = async (token: string) => { const one = await read<Link>(`link/${await hash(token)}`); return !!one && one.until > Date.now() && !here.one('person', one.person) && !!here.one('stay', one.person)?.asks }
  return {
    tries, allows, current,
    /** Was this one signed out since? */
    isOver: (session: string) => closed.has(session),
    /** Signs somebody in who showed who they are in another way. */
    async disposeTickets() {
      const pending = [...tickets.values()].map(bound => bound.saving)
      for (const id of tickets.keys()) forget(id)
      await Promise.allSettled(pending)
    },
    async restoreApps(name: string, login: ReturnType<typeof appLogin>, keySeal: Seal) {
      if (!keySeal.ready) throw new Error('App sessions require the workspace sealing key')
      provider = login; seal = keySeal; scope = name
      await flushPendingEnds()
      login.guard(async (username, device) => {
        const person = await secrets.get('app-person/' + encodeURIComponent(name) + '/' + encodeURIComponent(username))
        if (!person) return { current: () => true, trusted: false }
        const live = current(person)
        const trusted = !!device && !!await secrets.get(`device/${person}/${await hash(device)}`)
        return { current: live, trusted }
      })
      for (const [key, one] of await all<Kept>('session/')) {
        if (over.has(key)) continue
        if (!one.external) {
          if (!allows(one.person)) await end(key, one.id)
          continue
        }
        const stored = await secrets.get('app-ticket/' + one.id)
        const text = stored && await keySeal.open(label(one.id, one.person), stored)
        if (!text || !works(one.person) || one.until <= Date.now()) { await end(key, one.id); continue }
        const bound = { live: new AbortController(), key, person: one.person, ticket: login.restore(JSON.parse(text) as Account) }
        tickets.set(one.id, bound)
        schedule(one.id, bound)
      }
    },
    appSignal(id: string) { return tickets.get(id)?.live.signal },
    appCookie(id: string) { return tickets.get(id)?.ticket.cookie },
    usesApp: () => !!provider,
    appName(id: string) { return tickets.get(id)?.ticket.username },
    async enterApp(person: string, request: Request, ticket: Ticket) {
      const live = current(person)
      const pass = secret(), key = 'session/' + await hash(pass), id = short()
      requireCurrent(live)
      const result = await start(pass, person, request, { id, external: true })
      const bound = { live: new AbortController(), key, person, ticket }
      tickets.set(id, bound)
      await save(id, bound)
      const device = ticket.cookies.find(line => line.startsWith('bosAppDevice='))?.split(';')[0]
      if (device) {
        const key = `device/${person}/${await hash(device)}`
        requireCurrent(live)
        await secrets.put(key, '1')
      }
      requireCurrent(live)
      schedule(id, bound)
      return result
    },
    enter: (person: string, request: Request) => start(secret(), person, request),
    device: {
      async of(request: Request, person: string): Promise<string | undefined> { const own = knownOf(request), key = own && await hash(own), one = key ? await read<{ person: string; until: number }>(`known/${person}/${key}`) : null; return works(person) && one?.person === person && one.until > Date.now() ? key : undefined },
      /** From now on it is one. `came`: the cookie it was just let in with, so whoever asks twice because the answer got lost is one browser and not two. */
      async keep(request: Request, person: string, came?: string): Promise<string> {
        const live = current(person)
        // Reuse a browser id only when this account already knows it.
        const own = await this.of(request, person) ? knownOf(request)! : came ? await hash(`known ${came.split(';')[0]}`) : secret()
        const key = `known/${person}/${await hash(own)}`
        requireCurrent(live)
        await secrets.put(key, JSON.stringify({ person, until: Date.now() + KNOWN_LASTS }))
        requireCurrent(live)
        return `${nameOf(request)}k=${own}; Path=/api/door; HttpOnly; SameSite=Strict; Max-Age=${KNOWN_LASTS / 1000}${request.url.startsWith('https:') ? '; Secure' : ''}` },
      async forget(person: string) { for (const [key] of await secrets.list(`known/${person}/`)) await secrets.take(key) },
    },
    /** Every other browser of theirs is signed out. */
    async others(person: string, mine?: string) { for (const [key, one] of await all<Kept>('session/')) if (one.person === person && one.id !== mine) await end(key, one.id) },
    /** They came in just now by a link that was made for them because they had no other way. */
    async cameBack(request: Request) { const pass = cookieOf(request), one = pass ? await read<Kept>(`session/${await hash(pass)}`) : null; return (one?.back ?? 0) > Date.now() },
    /** A new link for this person. The one before it stops working. */
    link(person: string, by: string | null) {
      return turn(async () => {
        for (const [key, one] of await all<Link>('link/')) if (one.person === person || one.until < Date.now()) await spend(key)
        for (const [key, until] of await secrets.list('was-link/')) if (Number(until) < Date.now()) await secrets.take(key)
        const token = secret(), until = Date.now() + LINK_LASTS
        const key = 'link/' + await hash(token)
        if (here.one('person', person)?.left || (by && here.one('person', by)?.left)) {
          if (by !== null) throw new Shut(403, 'Sign-in unavailable.')
          // The server link helper always returns a URL. Record only a denial,
          // never a grant that could become usable when the person returns.
          await secrets.put('denied-' + key, String(until))
          return { token, until }
        }
        await secrets.put(key, JSON.stringify({ person, by, until } satisfies Link))
        return { token, until }
      })
    },
    /** Does a link to them wait that would open if they pressed it now? Only looked at: nothing is used up, made or ended. */
    async hasLink(person: string) { return (await all<Link>('link/')).some(([, one]) => one.person === person && one.until > Date.now() && works(person) && stands(one)) },
    /** Whose it is, without using it: a chat that looks at every address must not use it up. */
    async look(token: string) {
      const key = 'link/' + await hash(token), one = await read<Link>(key)
      if (!one && Number(await secrets.get('denied-' + key)) > Date.now()) throw new Shut(403, 'Sign-in unavailable.')
      return one && one.until > Date.now() && works(one.person) && stands(one) ? one : null
    },
    waits,
    /** This house made it once, whatever became of it. Nobody can guess one, so it is no wrong try: a team behind one address all press their old links. */
    async made(token: string) { const key = 'link/' + await hash(token); return !!(await secrets.get(key)) || Number(await secrets.get('was-' + key)) > Date.now() },
    /** Called back: no link to them opens anything. */
    unlink: (person: string) => turn(async () => { for (const [key, one] of await all<Link>('link/')) if (one.person === person) await spend(key) }),
    /** Uses a link up. With the key the page made when it opened (`once`), the same page asking again, because the answer got lost,
     *  is let in again: its pass comes out of the two, and nothing more than its hash is kept. `'other'`: the same key, other words. */
    open(token: string, request: Request, once = '', words = '') {
      return turn(async () => {
        const pass = once ? await hash(`pass ${token} ${once}`) : secret(), key = `session/${await hash(pass)}`, said = once ? await hash(words) : undefined, now = Date.now()
        const letIn = (person: string) => ({ person, cookie: cookie(request, pass, SESSION_LASTS / 1000) })
        const had = once ? await read<Kept>(key) : null
        if (had) return had.until > now && !over.has(key) && works(had.person) && allows(had.person) ? (had.said === said ? letIn(had.person) : 'other' as const) : null
        // Whoever still waits for a yes does not use theirs up by trying.
        if (await waits(token)) return null
        const text = await spend(`link/${await hash(token)}`), link = text ? (JSON.parse(text) as Link) : null
        if (!link || link.until < now || !works(link.person) || !stands(link)) return null
        return start(pass, link.person, request, { said, ...(link.by === link.person ? {} : { back: now + BACK }) })
      })
    },
    /** Who is asking. `cookie` is there when the thirty days begin again, because they were here. */
    async session(request: Request): Promise<{ person: string; id: string; cookie?: string } | null> {
      await flushPendingEnds()
      const pass = cookieOf(request)
      if (!pass) return null
      const key = `session/${await hash(pass)}`, one = await read<Kept>(key), now = Date.now()
      if (!one || over.has(key)) return null
      const live = current(one.person)
      guardResponse(request, live)
      const bound = tickets.get(one.id)
      const revoked = one.external && (!bound || (new URL(request.url).pathname.endsWith('/hello') && !await check(one.id, bound, true)))
      if (one.until < now || !live() || !allows(one.person, one.external ? one.id : undefined) || revoked || over.has(key)) { await end(key, one.id); return null }
      if (now - one.seen < HOUR || !canWrite()) return { person: one.person, id: one.id }
      await secrets.put(key, JSON.stringify({ ...one, seen: now, until: now + SESSION_LASTS }))
      if (!live() || over.has(key)) { await secrets.take(key); return null }
      return { person: one.person, id: one.id, cookie: cookie(request, pass, SESSION_LASTS / 1000) }
    },
    async sessions(person: string, mine?: string): Promise<Session[]> { await flushPendingEnds(); return (await all<Kept>('session/')).filter(([key, one]) => !over.has(key) && one.person === person && one.until > Date.now()).map(([, { id, where, at, seen }]) => ({ id, where, at, seen, ...(id === mine ? { here: true } : {}) })).sort((a, z) => z.seen - a.seen) },
    /** When each of them last came in, as far as a sign-in of theirs is still kept. */
    async lately(): Promise<Record<string, number>> { await flushPendingEnds(); const out: Record<string, number> = {}; for (const [key, one] of await all<Kept>('session/')) if (!over.has(key)) out[one.person] = Math.max(out[one.person] ?? 0, one.seen); return out },
    async endSession(person: string, id: string) { await flushPendingEnds(); for (const [key, one] of await all<Kept>('session/')) if (one.person === person && one.id === id) await end(key, id) },
    async leave(request: Request) { await flushPendingEnds(); const pass = cookieOf(request), key = pass && `session/${await hash(pass)}`, one = key ? await read<Kept>(key) : null; if (key && one) await end(key, one.id); return cookie(request, '', 0) },
    async anybody() { await flushPendingEnds(); return (await secrets.list('session/')).some(([key]) => !over.has(key)) },
    /** An owner no longer: what they made as one is over, the links for others and the keys they know. Gives whose keys those were. */
    async noOwner(person: string): Promise<string[]> {
      if (!allows(person)) for (const [key, one] of await all<Kept>('session/')) {
        if (one.person === person && !allows(person, one.id)) await end(key, one.id)
      }
      for (const [key, one] of await all<Link>('link/')) if (one.by === person && one.person !== person) await spend(key)
      const keys = (await all<AgentKey>('key/')).filter(([, one]) => one.by === person)
      for (const [key] of keys) { over.add(key); await secrets.take(key) }
      return [...new Set(keys.map(([, one]) => one.agent))]
    },
    /** Somebody who is not here any more: every way in they had is shut. */
    async gone(person: string) {
      for (const [key, one] of await all<Link>('link/')) if (one.person === person) await spend(key)
      for (const [key, one] of await all<Kept>('session/')) if (one.person === person) await end(key, one.id)
      for (const [key, one] of await all<AgentKey>('key/')) if (one.agent === person) await secrets.take(key)
      for (const key of [...(await secrets.list(`known/${person}/`)).map(([one]) => one), `word/${person}`, `step/${person}`]) await secrets.take(key)
    },
    keys: {
      async list(): Promise<AgentKey[]> { return (await all<AgentKey>('key/')).map(([, one]) => one).sort((a, z) => z.at - a.at) },
      async make(agent: string, name: string, by: string) { const key = `bos_${secret()}`, one: AgentKey = { id: short(), agent, name, end: key.slice(-4), by, at: Date.now() }; await secrets.put(`key/${await hash(key)}`, JSON.stringify(one)); return { ...one, key } },
      async end(id: string) { for (const [key, one] of await all<AgentKey>('key/')) if (one.id === id) { over.add(key); await secrets.take(key) } },
    },
    /** The agent whose key this is, from the `Authorization` line and nowhere else. */
    async agent(request: Request): Promise<string | null> {
      const given = /^Bearer (bos_[\w-]{43})$/i.exec(request.headers.get('authorization') ?? '')?.[1]
      if (!given) return null
      const key = `key/${await hash(given)}`, one = await read<AgentKey>(key), now = Date.now()
      if (!one || over.has(key) || !here.one('person', one.agent)?.agent || here.one('person', one.agent)?.left) return null
      if (now - (one.used ?? 0) > 60_000) await secrets.put(key, JSON.stringify({ ...one, used: now }))
      return one.agent
    },
  }
}
export type Doors = ReturnType<typeof doors>
