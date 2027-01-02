// origin: siso build. A workspace kept on a server (server/server.ts), as a page reads and writes it. Edits go up one step at a time,
// everybody's come down one numbered stream, and an edit of yours counts as sent once the stream has come past it: so all that came
// before it lies under it, all that came after lies over it, and every page ends up the same.
import type { Holder } from './holder.ts'
import { fill, type Opening, type OpeningView, type RecentOrder } from './opening.ts'
export type { RecentOrder } from './opening.ts'
import { mayStandAlone, served } from './alone.ts'
import { onto, slim } from './merge.ts'
import type { Texts } from './far.ts'
import { away, pause, retryAfterMs } from './pause.ts'
import type { HandWork } from '../rules/hand.ts'
import type { Line, Run } from '../runs/names.ts'
import type { Watching } from '../watch/names.ts'
import type { AutoJobsStatus } from '../watch/auto-jobs.ts'
import type { MovingNow } from '../moving/index.ts'
import type { Masking } from '../masks/names.ts'
import type { ActiveDay, MyDays } from '../days/days.ts'
import { gatheredSources } from './gather.ts'
import { registerRealtimeBus, type EphemeralTyping, type SendUpdate } from './stream.ts'
import type { LetIn, Linked as LinkedApp } from '../apps/names.ts'
import type { FeedSource } from '../bank/feed.ts'
import type { Sending } from '../send/names.ts'
import type { Joined } from '../keys/services.ts'
import type { AddressInput, BookCarrierInput, BookCarrierResult, CleanedAddress, PackSummary, TaxLookupResult, TransferQrPrepared } from './country-pack.ts'
import { PAGED, type Look, type Sure, type Way, type Forgot, type GCalInfo, type Ground, Asked, Away, Taken, Twice, Unsure, type Alike, type TakenNumber, newId, type Spot, type Stretch, type AgentKey, type Change, type Held, type House, type IceConfig, type Linked, type Past, type Payment, type Phone, type Session, type Source, type Welcome, type Wired, type Word, type Kind } from './model.ts'

/** As many and as much as the server takes at once. */
const MANY = 1_500, MUCH = 1_800_000
/** The server says something every twenty seconds. Quiet for longer than this, and the line is dead whatever the browser thinks. */
const QUIET = 50_000
/** A line that comes back within this was never away. */
const GRACE = 8_000
const AGAIN = 3_000, MODE = 'ws-mode'
export interface Hello { workspace: 1; /** Who is signed in here. */ who: string | null; /** Signed in, and the second step this house asks for is not on yet. */ step?: boolean; ask: boolean; /** It signs people in itself, with links. */ doors: boolean; /** A demo: any seat may be taken. */ seats?: boolean; /** Somebody here has a password. */ words?: boolean; /** Mounted country pack capabilities, absent when no country pack is active. */ pack?: PackSummary; /** The pages that extensions have for whoever is signed in, absent when there are none. */ extensions?: import('../../packages/sdk/index.ts').PageEntry[]; /** Another app may show these pages inside its own (holder.ts). */ held?: Holder; house: Pick<House, 'name' | 'mark' | 'line' | 'look' | 'mode' | 'lang' | 'ground'> }

declare global { interface ImportMetaEnv { DEV: boolean; PROD: boolean; MODE: string } interface ImportMeta { readonly env: ImportMetaEnv } }
// Only a development build may offer a browser book. Missing build flags fail closed too.
const deployed = () => import.meta.env?.DEV !== true || import.meta.env.PROD !== false || !['development', 'test'].includes(import.meta.env.MODE)
const failure = (code: string, reason: string) => Object.assign(new Away(`${code}: ${reason}`), { code })
const nonempty = (value: unknown): value is string => typeof value === 'string' && !!value.trim()
type Access = Partial<Pick<Hello, 'ask' | 'doors' | 'seats' | 'words' | 'who' | 'step' | 'pack'>>
function checkBase(base: string) {
  if (!['http:', 'https:'].includes(globalThis.location?.protocol) || typeof base !== 'string' || !/^\/(?:[\w-]+\/)*[\w-]+$/.test(base) || typeof fetch !== 'function')
    throw failure('WORKSPACE_CONFIG_INVALID', 'A same-origin workspace API is required')
}
function checkAccess(has: Access) {
  if (!has || typeof has.ask !== 'boolean' || typeof has.doors !== 'boolean' || !(has.who === null || nonempty(has.who))
    || [has.step, has.seats, has.words].some(flag => flag !== undefined && typeof flag !== 'boolean')
    || (!has.doors && !has.who) || (has.step && has.who))
    throw failure('WORKSPACE_AUTH_INVALID', 'Invalid workspace sign-in configuration')
}

function validHouse(house: Hello['house']) {
  return nonempty(house?.name) && nonempty(house.look) && ['light', 'dark', 'system'].includes(house.mode)
    && ['en', 'vi'].includes(house.lang) && typeof house.ground === 'string'
}

/** Only a development page can stand alone. A broken proxy or a different API must never open local books in production. */
export async function findServer(base = '/api'): Promise<Hello | null> {
  if (deployed()) checkBase(base)
  else if (!location.protocol.startsWith('http')) return null
  let answer: Response
  try { answer = await fetch(`${base}/hello`, { headers: { accept: 'application/json' }, cache: 'no-store', redirect: 'error' }) }
  catch { throw failure('WORKSPACE_UNAVAILABLE', 'No connection') }
  if (answer.status >= 500 || answer.status === 429) throw Object.assign(await away(answer), { code: 'WORKSPACE_UNAVAILABLE' })
  const said = answer.ok && answer.headers.get('content-type')?.includes('application/json') ? ((await answer.json().catch(() => null)) as Hello | null) : null
  if (!deployed()) return said?.workspace === 1 ? said : null
  if (answer.status === 401 || answer.status === 403) throw failure('WORKSPACE_AUTH_INVALID', 'Workspace access denied')
  if (answer.status !== 200 || said?.workspace !== 1) throw failure('WORKSPACE_HELLO_INVALID', 'Expected a workspace API')
  checkAccess(said)
  if (!validHouse(said.house)) throw failure('WORKSPACE_CONFIG_INVALID', 'Invalid workspace settings')
  return said
}

/** Keep the offline screen up until the server returns, including on a first visit. */
export async function reachServer(waiting: (why?: string) => void, base = '/api'): Promise<Hello | null> {
  for (let n = 0; ; n++) try {
    const hello = await findServer(base)
    if (hello) served()
    else if (mayStandAlone() === 'no') throw new Away('No server here')
    return hello
  } catch (error) {
    if (!(error instanceof Away)) throw error
    if (!n || error.until) waiting(deployed() || error.until ? error.message : undefined)
    await new Promise((done) => { setTimeout(done, pause(AGAIN, n, error)) })
  }
}

// /hello is public. Pin the installation only after the first authenticated snapshot, across reloads.
function pinInstallation(base: string, id: string) {
  const key = 'ws-installation:' + base
  try {
    const pinned = localStorage.getItem(key)
    if (pinned === null) localStorage.setItem(key, id)
    if (localStorage.getItem(key) === id) return
  } catch { throw failure('WORKSPACE_STORAGE_UNAVAILABLE', 'Cannot persist the installation identity') }
  throw failure('WORKSPACE_INSTALLATION_MISMATCH', 'This API belongs to another installation')
}

/** One key for each way in, made when its page first asks: pressed again, after an answer got lost, it is the same entry. */
const entries = new Map<string, string>()
const inOnce = (link: string) => entries.get(link) ?? (entries.set(link, `${newId()}${newId()}`), entries.get(link)!)

type FollowRelay =
  | { type: 'open'; from: string; at: number }
  | { type: 'state'; from: string; to?: string; open: boolean; at: number; spots: Spot[] }
  | { type: 'hello'; from: string; at: number }
  | { type: 'ping'; from: string }
  | { type: 'again'; from: string }
  | { type: 'here'; from: string; data: string }
  | { type: 'beat'; from: string }
  | { type: 'reset'; from: string; to?: string }
  | { type: 'word'; from: string; data: string }
  | { type: 'typing'; from: string; data: string }
  | { type: 'send'; from: string; data: string }
  | { type: 'message'; from: string; data: string; lastEventId: string }
  | { type: 'posted'; from: string; data: string; lastEventId: string }
  | { type: 'all'; from: string; data: string; lastEventId: string }
  | { type: 'error'; from: string }

export function serverSource(base = '/api', has: Access = {}, opening?: OpeningView, onDemand = false, newest?: (orders: RecentOrder[]) => void): Source {
  if (deployed()) { checkBase(base); checkAccess(has) }
  let at = 0, installationId: string | undefined, deferred: Source['deferred']
  /** When something was last heard, and whether that is long enough ago to say so. */
  let last = 0, gone = false, graced: ReturnType<typeof setTimeout> | undefined
  const lines = new Set<() => void>(), went = () => { if (!gone) graced ??= setTimeout(() => { gone = true; for (const run of lines) run() }, GRACE) }
  const heardIt = () => { last = Date.now(); clearTimeout(graced); graced = undefined; if (gone) { gone = false; for (const run of lines) run() } }
  /** Our own edits, which the stream brings back: shown already. */
  const sent = new Set<string>(), tab = newId()
  /** Who is here with you, and who wants to hear it. */
  let spots: Spot[] = [], heard: ((all: Spot[]) => void) | undefined, place = ''
  // One after the other: said out of turn, an older place would stand as the last one.
  let placing: Promise<unknown> | null = null
  const placed = () => {
    if (!place || !open || placing) return
    const now = place
    placing = fetch(`${base}/here`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: now, keepalive: true }).catch(() => undefined).then(() => { placing = null; if (place !== now) placed() })
  }
  /** What the other windows of a call have for this one. */
  const wired = new Set<(word: Word) => void>()
  const typingListeners = new Set<(event: EphemeralTyping) => void>()
  const sendListeners = new Set<(event: SendUpdate) => void>()
  let open = false, waits: { n: number; go: () => void }[] = [], again = () => {}
  /** All of it is being read once more, and until the stream after that has begun an edit of ours that is through still waits to be seen. */
  let renewing = false, joining = false
  const come = () => { waits = waits.filter((one) => { if ((open || joining) && one.n > at) return true; one.go(); return false }) }
  const past = (n: number) => new Promise<void>((go) => { if (!(open || joining) || n <= at) return go(); waits.push({ n, go }); setTimeout(go, 5_000) })

  /** Signed out in the middle of it: every request that found that out waits here, and goes again when the same person is back. */
  let out: { over: Promise<void>; end: () => void } | null = null
  const outside = new Set<() => void>(), isOut = () => { if (!out) { let end = () => {}; const over = new Promise<void>((done) => { end = done }); out = { over, end }; for (const run of outside) run() } return out.over }
  async function call(path: string, how?: RequestInit, progress?: (fraction: number) => void): Promise<Response> {
    let answer: Response
    try {
      answer = progress && how
        ? await (await import('./upload-progress.ts')).uploadProgress(base + path, how, progress)
        : await fetch(base + path, how)
    } catch { throw failure('WORKSPACE_UNAVAILABLE', 'No connection') }
    if (answer.ok) return answer
    if (deployed() && (path.startsWith('/boot') || path.startsWith('/parts') || path.startsWith('/k/'))) {
      if (answer.status === 401 || answer.status === 403) throw failure('WORKSPACE_AUTH_REQUIRED', 'Workspace access denied')
      throw failure('WORKSPACE_STORE_UNAVAILABLE', `Workspace snapshot unavailable (HTTP ${answer.status})`)
    }
    // Signed out: what is not sent yet waits on the page until somebody is back in.
    if (answer.status === 401 && has.who && has.doors && !location.hash.startsWith('#/door')) { await isOut(); return call(path, how, progress) }
    if (answer.status === 401) { if (!location.hash.startsWith('#/door')) location.hash = '#/door'; throw failure('WORKSPACE_AUTH_REQUIRED', 'Signed out') }
    const said = (await answer.json().catch(() => null)) as { why?: string; again?: Alike; taken?: TakenNumber[]; none?: boolean; full?: number; step?: boolean } | null, why = said?.why
    // Asked for a second step from now on: the page begins again, at the place where it is set up.
    if (answer.status === 403 && said?.step && !has.step) { location.reload(); throw new Away(why ?? '') }
    if (answer.status === 428) throw new Unsure(why ?? '', said?.none)
    if (answer.status === 409 && said?.taken) throw new Taken(why ?? '', said.taken)
    if (answer.status === 409 && said?.again) throw new Twice(why ?? '', said.again)
    const retryAfter = retryAfterMs(answer.headers.get('retry-after'))
    if (answer.status >= 500 || answer.status === 408 || (answer.status === 429 && path === '/changes')) throw Object.assign(new Away(why ?? 'The server does not answer'), { status: answer.status, until: said?.full ?? (retryAfter !== undefined ? Date.now() + retryAfter : undefined), ...(retryAfter !== undefined ? { retryAfter } : {}) })
    throw Object.assign(new Error(why ?? `${answer.status} ${answer.statusText}`), { status: answer.status, ...(retryAfter !== undefined ? { retryAfter } : {}) })
  }
  const get = async <T>(path: string) => (await call(path)).json() as Promise<T>
  const send = async <T>(path: string, body: unknown = {}, method = 'POST') => (await call(path, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json() as Promise<T>
  /** Who helps two browsers find each other, and the rules for a line between them, in one answer. The rules go on as said: a call keeps only a yes or a no of them (`voice/call.ts`). */
  const iceConfig = async (): Promise<IceConfig> => { const { ice, policy } = await get<IceConfig>('/ice'); return policy ? { ice, policy } : { ice } }

  /** Half a message, what somebody had open, and the figures they last saw: on a shared computer the next one finds nothing of it. */
  const forget = () => { try { for (const key of Object.keys(localStorage)) if (/^(ws-drafts|ws-open-pages|ws-num-won|ws-seen-|ws-ask)/.test(key)) localStorage.removeItem(key) } catch { /* nothing was kept then */ } }
  // Day or night is about your own eyes: it stays on this device and is never anybody else's.
  const mode = () => { try { return localStorage.getItem(MODE) as House['mode'] | null } catch { return null } }
  const dress = <T>(house: T): T => { const own = mode(); return own ? { ...house, mode: own } : house }
  const dressed = (held: Held): Held => ({ ...held, house: held.house?.map(dress) })
  const worn = (one: Change): Change => (one.of === 'house' && one.now && 'mode' in one.now ? { ...one, now: dress(one.now) } : one)
  const own = (one: Change): Change[] => {
    const change = { ...one, ...slim(one.was, one.now) }
    if (one.of !== 'house' || !change.now || !('mode' in change.now)) return [change]
    const { mode: next, ...now } = change.now as House, { mode: _, ...was } = (change.was ?? {}) as House
    try { localStorage.setItem(MODE, next) } catch { /* it lasts for this page then */ }
    return Object.keys(now).length ? [{ ...change, was: was as House, now: now as House }] : []
  }

  /** Ends when the records are there: the page counts for itself then. */
  let figures: AbortController | undefined
  /** The first look at the page. Figures that are still being worked out are put in when they stand. */
  function shown(held: Held, all: Opening) {
    if (!opening) return
    const here = Intl.DateTimeFormat().resolvedOptions().timeZone, soon = all.soon === here
    opening(held, all.overview ?? (soon ? 'soon' : undefined), all.counts!)
    if (!soon) return
    const mine = (figures = new AbortController()), { signal } = mine
    void (async () => {
      while (!signal.aborted) {
        const answer = await fetch(base + '/figures', { cache: 'no-store', redirect: 'error', signal })
        if (!answer.ok) return
        const said = await answer.json() as Pick<Opening, 'overview' | 'soon'>
        if (signal.aborted) return
        if (!said.soon) return opening(held, said.overview, all.counts!)
        await new Promise((done) => setTimeout(done, 1_000))
      }
    })().catch(() => { /* No line, or no more need of it: the records bring the figures with them. */ })
  }

  /** The large lists this page has read whole. */
  const opened = new Set<Kind>()
  /** All of it as it stands now. `renewed`: for a page that is open already, which keeps what it shows until all of it has come. */
  async function load(renewed?: { signal: AbortSignal; heard: () => void }): Promise<Held> {
    const previous = installationId, late = deferred
    if (!renewed) { installationId = undefined; deferred = undefined; opened.clear() }
    const options = { cache: 'no-store', redirect: 'error', ...(renewed ? { signal: renewed.signal } : {}) } as const
    let next: Source['deferred']
    const answer = await call('/boot?parts=1', onDemand ? { ...options, headers: { 'x-opening': 'preview' } } : options)
    const all = await answer.json().catch(() => null) as Opening | null
    renewed?.heard()
    const preview = !renewed && onDemand && all?.parts && all.counts && all.preview
    if (preview && preview.house?.length === 1 && preview.house[0]?.id === 'house' && preview.house[0].me === has.who && validHouse(preview.house[0])
      && preview.person?.some(one => one.id === has.who) && nonempty(all.installationId) && (!previous || previous === all.installationId)) {
      if (deployed()) pinInstallation(base, all.installationId)
      shown(dressed(preview), all)
    }
    // The list of products and the till show nothing without the products: those are asked for together with the small lists, not after them. Any other page asks for what it reads.
    const byKind = !renewed && onDemand && all?.parts && all.counts && all.pageSize === 2000 && typeof location !== 'undefined' && !/^#?\/?(home)?$/.test(location.hash)
    const later = async <T>(path: string): Promise<T> => (await call(path, { cache: 'no-store', redirect: 'error' })).json()
    let rows = byKind && /^#?\/?(goods|till)(?![\w-])/.test(location.hash) ? fill({ ...all, held: {} }, later, ['row'], onDemand) : undefined
    rows?.catch(() => { /* Asked for once more when a page needs them, and said there. */ })
    if (all?.parts) {
      const rest = await (await call('/parts?key=' + encodeURIComponent(all.parts), options)).json() as Opening
      if (!all.counts || rest.at !== all.at || rest.installationId !== all.installationId)
        throw failure('WORKSPACE_STORE_INVALID', 'Inconsistent workspace snapshot')
      all.held = rest.held
    }
    if (!all || !all.held || !Number.isSafeInteger(all.at) || all.at < 0)
      throw failure('WORKSPACE_STORE_INVALID', 'Missing workspace snapshot')
    if (deployed()) {
      const houses = all.held.house
      if (answer.status !== 200 || !answer.headers.get('content-type')?.includes('application/json')
        || !nonempty(all.installationId) || !Array.isArray(houses) || houses.length !== 1 || houses[0]?.id !== 'house'
        || !validHouse(houses[0]) || !Array.isArray(houses[0].places) || !Object.values(all.held).every(Array.isArray))
        throw failure('WORKSPACE_STORE_INVALID', 'Missing workspace or installation identity')
      if (!has.who || houses[0].me !== has.who) throw failure('WORKSPACE_AUTH_INVALID', 'Workspace operator changed')
      if (previous && previous !== all.installationId) throw failure('WORKSPACE_INSTALLATION_MISMATCH', 'Installation changed')
      pinInstallation(base, all.installationId)
    }
    if (all.parts) {
      if (!preview && !renewed) shown(dressed(all.held), all)
      const page = async <T>(path: string): Promise<T> => { const part = await (await call(path, options)).json() as T; renewed?.heard(); return part }
      if (renewed ? late : byKind) {
        const snapshot = { ...all, held: {} }
        // What the page has open is read before anything is put in its place, so it never goes blank under somebody's hands.
        for (let kind; (kind = PAGED.find((one) => opened.has(one) && !all.held[one]));) all.held = { ...all.held, ...(await fill(snapshot, page, [kind], onDemand)) }
        next = { counts: all.counts!, load: async (kind) => { const first = kind === 'row' ? rows : undefined; if (first) rows = undefined; const held = await (first ?? fill(snapshot, later, [kind], onDemand)); opened.add(kind); return held }, refresh: () => { if (renewing) return; at = -1; again() } }
      } else all.held = await fill(all, page, PAGED, onDemand)
    }
    deferred = next
    at = all.at
    installationId = all.installationId
    last = Date.now()
    return dressed(all.held)
  }

  /** The page as somebody else has it. Of a large business it comes in parts, asked for as that person. */
  async function lookAs(whose: string | { person: string } | { role: string }): Promise<Look & { held?: Held }> {
    const look = await send<Look & { held?: Held }>('/looks', { ...(typeof whose === 'string' ? { person: whose } : whose), parts: true })
    if (look.held) return look
    try {
      const all = await get<Opening>('/boot?parts=1'), rest = all.parts ? await get<Opening>('/parts?key=' + encodeURIComponent(all.parts)) : all
      if (rest.at !== all.at) throw failure('WORKSPACE_STORE_INVALID', 'Inconsistent workspace snapshot')
      return { ...look, held: all.parts ? await fill({ ...all, held: rest.held }, get) : rest.held }
    } catch (error) { await call('/looks', { method: 'DELETE' }).catch(() => {}); throw error }
  }

  const source: Source = {
    ...gatheredSources({ get, send, raw: (path, init) => fetch(base + path, init), doors: has.doors !== false }),
    ...(has.who && has.doors ? { out: {
      now: () => !!out, hear(run) { outside.add(run); return () => { outside.delete(run) } },
      back(_who, mine) { if (!mine) { forget(); return } const was = out; out = null; for (const run of outside) run(); was?.end() },
      look: async () => (await findServer(base))?.who ?? null,
    } } satisfies Partial<Source> : {}),
    rules: true,
    line: { since: () => (gone ? last : null), hear(run) { lines.add(run); return () => { lines.delete(run) } }, again: () => { again() } },
    // Direct readers always get a complete snapshot. Only the browser opts into deferred reads.
    get deferred() { return deferred },
    get installationId() { return installationId },
    texts: (ids) => get<Texts>('/texts?' + new URLSearchParams({ ids: ids.join(',') }).toString()),
    read: async () => {
      // Let the first screen arrive before starting the full visibility scans.
      // A slow or older server must still get the complete opening request.
      if (newest && has.who && /^#?\/?(home)?$/.test(location.hash)) {
        await fetch(base + '/newest?first=1', { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(1000) }).then(async answer => {
          if (!answer.ok) return
          const first = await answer.json() as { who?: string; installationId?: string; orders?: RecentOrder[] }
          if (first.who !== has.who || !nonempty(first.installationId) || !first.orders?.length) return
          if (deployed()) pinInstallation(base, first.installationId)
          newest(first.orders)
        }).catch(() => { /* An older server only has the complete opening. */ })
      }
      return load().finally(() => { figures?.abort(); figures = undefined })
    },
    async writeTill(till, changes) {
      if (!installationId || installationId !== till.installationId) throw failure('WORKSPACE_INSTALLATION_MISMATCH', 'Wrong installation')
      if (deployed() && !globalThis.crypto?.subtle) throw failure('WORKSPACE_CONFIG_INVALID', 'Till receipt verification requires Web Crypto')
      for (const change of changes) sent.add(change.id)
      try {
        const answer = await call('/changes', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ till, changes }) })
        const receipt = await answer.json().catch(() => null) as import('./model.ts').TillReceipt | null
        if (receipt?.id !== till.id || !Number.isSafeInteger(receipt.at) || receipt.at < 0 || !/^[a-f0-9]{64}$/.test(receipt.fingerprint)) throw new Away('Missing till receipt')
        if (globalThis.crypto?.subtle) {
          const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(changes)))
          const expected = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('')
          if (expected !== receipt.fingerprint) throw new Away('Wrong till receipt')
        }
        await past(receipt.at)
        return receipt
      } catch (error) {
        for (const change of changes) sent.delete(change.id)
        throw error
      }
    },
    async write(changes) {
      if (deployed() && !installationId) throw failure('WORKSPACE_STORE_INVALID', 'No verified workspace snapshot')
      const texts = changes.flatMap(own).map((one) => ({ id: one.id, text: JSON.stringify(one) })), parts: (typeof texts)[] = []
      let size = Infinity
      for (const one of texts) { if (size + one.text.length > MUCH || parts.at(-1)!.length >= MANY) { parts.push([]); size = 0 } parts.at(-1)!.push(one); size += one.text.length * 1.1 }
      let last = 0
      for (const [n, part] of parts.entries()) {
        for (const { id } of part) sent.add(id)
        try {
          const said = await (await call('/changes', { method: 'POST', headers: { 'content-type': 'application/json' }, body: `{${has.who ? `"who":${JSON.stringify(has.who)},` : ''}"changes":[${part.map((one) => one.text).join()}]}` })).json() as { at: number; posted?: boolean; asked?: { deed: string; words: string } }
          if (said.asked) throw new Asked(said.asked.words, said.asked.deed)
          if (said.posted) for (const { id } of part) sent.delete(id)
          last = said.at
        }
        catch (error) {
          // Refused in the middle of a long one: the page takes all of it back, so what did stand has to come down again.
          if (!(error instanceof Away)) { for (const { id } of part) sent.delete(id); if (n) { at = -1; again() } }
          throw error
        }
      }
      await past(last)
    },
    follow(hear, afresh) {
      let stream: EventSource | null = null, timer: ReturnType<typeof setTimeout> | undefined, tries = 0, over = false, stop: AbortController | undefined
      let isLeader = false, claimAbort: AbortController | null = null, releaseLock: (() => void) | null = null
      const locks = (globalThis.navigator as { locks?: { request(name: string, options: { signal?: AbortSignal }, cb: () => Promise<void>): Promise<void> } } | undefined)?.locks
      const canMultiplex = typeof locks?.request === 'function' && typeof globalThis.BroadcastChannel === 'function'
      const scope = `${globalThis.location?.origin ?? 'local'}:${base}:${installationId ?? ''}:${has.who ?? ''}`
      const bus = canMultiplex ? new BroadcastChannel(`ws-follow-bus:${scope}`) : null
      const lockName = `ws-follow-lock:${scope}`
      const relay = (msg: FollowRelay) => { try { bus?.postMessage(msg) } catch { /* channel closed */ } }

      const shutStream = () => { stream?.close(); stream = null; open = false; clearTimeout(timer); come() }
      const releaseLeadership = () => {
        claimAbort?.abort(); claimAbort = null
        const release = releaseLock; releaseLock = null
        isLeader = false
        shutStream()
        release?.()
      }
      const later = (error?: unknown) => {
        if (canMultiplex && !isLeader) return
        clearTimeout(timer); timer = setTimeout(check, error ? pause(AGAIN, tries++, error) : AGAIN)
      }
      const alive = () => {
        heardIt(); clearTimeout(timer)
        timer = setTimeout(() => {
          if (canMultiplex && !isLeader) { went(); relay({ type: 'ping', from: tab }) }
          else startStream()
        }, QUIET)
      }
      const check = () => {
        if (canMultiplex && !isLeader) return
        if (out || globalThis.location?.hash?.startsWith('#/door')) return later()
        void findServer(base).then((one) => {
          if (one?.step && !has.step) return location.reload()
          if (one && !one.who && has.who) { void isOut().then(startStream); return later() }
          if (one && !one.who && !globalThis.location?.hash?.startsWith('#/door')) location.hash = '#/door'
          startStream()
        }, later)
      }
      const renew = async () => {
        if (renewing) return
        renewing = joining = true; if (!canMultiplex || isLeader) shutStream(); else { open = false; clearTimeout(timer); come() }
        at = -1
        const asked = stop = new AbortController(), heardPage = () => { heardIt(); clearTimeout(timer); timer = setTimeout(() => asked.abort(), QUIET) }
        heardPage()
        let failed: { error: unknown } | undefined
        try {
          const held = await load({ signal: asked.signal, heard: heardPage })
          if (over) return
          sent.clear(); afresh?.(held)
        } catch (error) { failed = { error } } finally { renewing = false; clearTimeout(timer) }
        if (over) return
        if (!failed) {
          if (!canMultiplex || isLeader) startStream()
          else { open = true; joining = false; alive(); relay({ type: 'hello', from: tab, at }) }
          return
        }
        joining = false; went(); come(); if (!canMultiplex || isLeader) later(failed.error)
      }

      const handleOpen = () => { open = true; joining = false; tries = 0; alive(); placed(); come() }
      const handleHere = (data: string) => { alive(); heard?.(spots = JSON.parse(data) as Spot[]) }
      const handleWord = (data: string) => { alive(); const word = JSON.parse(data) as Word; for (const run of wired) run(word) }
      const handleTyping = (data: string) => { alive(); const event = JSON.parse(data) as EphemeralTyping; for (const run of typingListeners) run(event) }
      const handleSend = (data: string) => { alive(); const event = JSON.parse(data) as SendUpdate; for (const run of sendListeners) run(event) }
      const handleMessage = (data: string, lastEventId: string) => {
        const news = (JSON.parse(data) as Change[]).filter((one) => !sent.delete(one.id)).map(worn)
        at = Number(lastEventId); alive()
        if (news.length) hear(news)
        come()
      }
      const handlePosted = (data: string, lastEventId: string) => {
        const { held, posted } = JSON.parse(data) as { held: Held; posted: string }
        at = Number(lastEventId); deferred = undefined; alive(); afresh?.(dressed(held), posted); come()
      }
      const handleAll = (data: string, lastEventId: string) => {
        at = Number(lastEventId); deferred = undefined; alive(); afresh?.(dressed(JSON.parse(data) as Held)); come()
      }
      const handleError = () => { open = joining = false; went(); come(); heard?.(spots = []) }

      const startStream = () => {
        if (renewing || over || (canMultiplex && !isLeader)) return
        shutStream(); went()
        if (out || globalThis.location?.hash?.startsWith('#/door')) return later()
        const now = stream = new EventSource(`${base}/follow?paged=1&tab=${tab}${at < 0 ? '' : `&from=${at}`}`)
        now.onopen = () => { handleOpen(); relay({ type: 'open', from: tab, at }) }
        now.addEventListener('here', (event) => { const data = (event as MessageEvent<string>).data; handleHere(data); relay({ type: 'here', from: tab, data }) })
        now.addEventListener('beat', () => { alive(); relay({ type: 'beat', from: tab }) })
        now.addEventListener('reset', () => { if (stream === now) { relay({ type: 'reset', from: tab }); void renew() } })
        now.addEventListener('word', (event) => { const data = (event as MessageEvent<string>).data; handleWord(data); relay({ type: 'word', from: tab, data }) })
        now.addEventListener('typing', (event) => { const data = (event as MessageEvent<string>).data; handleTyping(data); relay({ type: 'typing', from: tab, data }) })
        now.addEventListener('send', (event) => { const data = (event as MessageEvent<string>).data; handleSend(data); relay({ type: 'send', from: tab, data }) })
        now.onmessage = (event: MessageEvent<string>) => {
          handleMessage(event.data, event.lastEventId)
          relay({ type: 'message', from: tab, data: event.data, lastEventId: event.lastEventId })
        }
        now.addEventListener('posted', (event) => {
          const { data, lastEventId } = event as MessageEvent<string>
          handlePosted(data, lastEventId)
          relay({ type: 'posted', from: tab, data, lastEventId })
        })
        now.addEventListener('all', (event) => {
          const { data, lastEventId } = event as MessageEvent<string>
          handleAll(data, lastEventId)
          relay({ type: 'all', from: tab, data, lastEventId })
        })
        now.onerror = () => {
          handleError(); relay({ type: 'error', from: tab })
          if (now.readyState === 2 && stream === now) later()
        }
      }

      const electLeader = () => {
        if (over) return
        if (!canMultiplex) { startStream(); return }
        claimAbort?.abort()
        const ac = claimAbort = new AbortController()
        // Announce ourselves so an existing leader immediately shares current open/spot state.
        relay({ type: 'hello', from: tab, at })
        void locks!.request(lockName, { signal: ac.signal }, () => new Promise<void>((resolve) => {
          if (over || ac.signal.aborted) { resolve(); return }
          isLeader = true
          releaseLock = resolve
          startStream()
        })).catch(() => { /* AbortError on pagehide or cleanup */ })
      }

      if (bus) {
        bus.onmessage = (event: MessageEvent<FollowRelay>) => {
          const msg = event.data
          if (!msg || msg.from === tab || over) return
          if ('to' in msg && msg.to && msg.to !== tab) return
          if (isLeader) {
            if (msg.type === 'hello') {
              if (open) relay({ type: 'state', from: tab, to: msg.from, open: true, at, spots })
              if (msg.at >= 0 && at > msg.at) relay({ type: 'reset', from: tab, to: msg.from })
            } else if (msg.type === 'ping') {
              if (open) relay({ type: 'state', from: tab, to: msg.from, open: true, at, spots })
            } else if (msg.type === 'again') {
              startStream()
            }
            return
          }
          // Follower tab consumes frames fanned out by the leader without opening a second EventSource.
          switch (msg.type) {
            case 'open': handleOpen(); break
            case 'state': if (msg.open) { handleOpen(); heard?.(spots = msg.spots) } break
            case 'here': handleHere(msg.data); break
            case 'beat': alive(); break
            case 'reset': void renew(); break
            case 'word': handleWord(msg.data); break
            case 'typing': handleTyping(msg.data); break
            case 'send': handleSend(msg.data); break
            case 'message': handleMessage(msg.data, msg.lastEventId); break
            case 'posted': handlePosted(msg.data, msg.lastEventId); break
            case 'all': handleAll(msg.data, msg.lastEventId); break
            case 'error': handleError(); break
          }
        }
      }

      again = () => {
        if (!canMultiplex || isLeader) startStream()
        else if (at < 0) void renew()
        else relay({ type: 'again', from: tab })
      }
      const hide = () => { if (canMultiplex) releaseLeadership(); else shutStream() }
      const back = (event: Event) => { if ((event as PageTransitionEvent).persisted) electLeader() }
      globalThis.addEventListener?.('pagehide', hide); globalThis.addEventListener?.('pageshow', back)
      electLeader()
      return () => {
        globalThis.removeEventListener?.('pagehide', hide); globalThis.removeEventListener?.('pageshow', back)
        over = true; joining = false; stop?.abort(); again = () => {}
        releaseLeadership()
        bus?.close()
        clearTimeout(graced); graced = undefined
      }
    },
    live: {
      // A gesture travels once, outside the last place replayed on reconnect.
      five(to,reply) { void fetch(`${base}/here`, { method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify({tab, five:to, reply}) }).catch(()=>undefined) },
      async brew(action, id) {
        const answer = await call('/here', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ brew: { action, id } }) })
        return (await answer.json()).accepted === true
      },
      say(next) { place = JSON.stringify({ tab, ...next }); placed() }, hear(run) { heard = run; run(spots); return () => { heard = undefined } }, between: {
      tab, on: () => open, hear(run) { wired.add(run); return () => { wired.delete(run) } }, ice: async () => (await iceConfig()).ice, iceConfig,
      async send(to, room, data) { await call('/word', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tab, to, room, data }) }) },
    } },
    accounts: {
      desk: () => get('/accounts'),
      open: id => send('/accounts', { id, action: 'open' }),
      frame: async (address, signal) => (await call(address, { signal, cache: 'no-store' })).blob(),
      close: async address => { await call(address, { method: 'DELETE' }) },
      decide: async (id, ticket, allow) => { await send('/accounts', { id, action: 'decide', ticket, allow }) },
    },
    logins: { put: async (id, word) => { await send(`/logins/${id}`, { word }) }, look: async (id, how) => (await send<{ word: string }>(`/logins/${id}`, { how })).word },
    steps: (row) => get<Change[]>(`/steps/${encodeURIComponent(row)}`),
    byHand: () => get<HandWork>('/byhand'),
    bin: command => command ? send('/bin', command) : get('/bin'),
    stretch: (from, until, kind) => get<Stretch>(`/then?from=${from}&until=${until}&window=day${kind ? `&kind=${kind}` : ''}`),
    async keepFile(id, file, as, progress) { await call(`/files/${id}${as ? `?${new URLSearchParams({ ...as })}` : ''}`, { method: 'PUT', headers: { 'content-type': file.type || 'application/octet-stream' }, body: file }, progress) },
    past: (doc) => get<Past[]>(`/past/${doc}`),
    fileAt: (id, wide) => `${base}/files/${id}${wide ? `?wide=${wide}` : ''}`,
    async openFile(id) { try { return await (await call(`/files/${id}`)).blob() } catch (error) { if (error instanceof Away) throw error; return null } },
    wires: { list: () => get<Wired[]>('/wires'), join: (wire, given) => send('/wires/' + wire, given), end: async (wire) => { await call('/wires/' + wire, { method: 'DELETE' }) }, fetch: async () => (await send<{ many: number }>('/wires/ready', {})).many },
    draftReply: (threadId) => send('/inbox/draft', { threadId }),
    gcal: { status: () => get<GCalInfo>('/gcal'), begin: () => send<{ url: string }>('/gcal/begin'), sync: () => send<GCalInfo>('/gcal/sync'), end: async () => { await call('/gcal', { method: 'DELETE' }) } },
    reach: async (address) => { const answer = await call(`/reach?at=${encodeURIComponent(address)}`), said = answer.headers; return { blob: await answer.blob(), type: said.get('x-said-type') ?? '', at: said.get('x-said-at') ?? address } },
    look: async (url) => { const { picture, icon, ...said } = await get<Linked>(`/look?at=${encodeURIComponent(url)}`); return { ...said, ...(picture ? { picture: base + picture } : {}), ...(icon ? { icon: base + icon } : {}) } },
    keys: { list: () => get<AgentKey[]>('/keys'), make: (agent, name) => send('/keys', { agent, name }), end: async (id) => { await call(`/keys/${id}`, { method: 'DELETE' }) } },
    phones: {
      key: async () => (await get<{ key: string }>('/phone/key')).key, list: (line) => get<Phone[]>(`/phone${line ? `?line=${encodeURIComponent(line)}` : ''}`),
      join: (line) => send<Phone>('/phone', { line }), want: (id, wants) => send<Phone>(`/phone/${id}`, wants), leave: async (id) => { await call(`/phone/${id}`, { method: 'DELETE' }) }, try: async () => (await send<{ many: number }>('/phone/try')).many,
    },
    foresee: (of, id) => get(`/forget?of=${of}&id=${encodeURIComponent(id)}`),
    async forget(of, id, papers, is, field) { const said = await send<Forgot & { asked?: { deed: string; words: string } }>('/forget', { of, id, papers, is, field }); if (said.asked) throw new Asked(said.asked.words, said.asked.deed); return said },
    ground: () => get<Ground>('/ground'),
    async icon(stamp, drawn) { for (const { size, picture } of drawn) await call(`/icon?size=${size}&stamp=${stamp}`, { method: 'POST', headers: { 'content-type': 'image/png' }, body: picture }) },
    ...(has.pack ? {
      pack: {
        summary: has.pack,
        ...(has.pack.transferQr ? {
          transferQr: {
            build: (input) => send<TransferQrPrepared>('/pack/transfer-qr/build', input),
            arrive: (input) => send<{ payment: Payment; duplicate: boolean }>('/pack/transfer-qr/arrive', input),
            undo: (input) => send<{ reversal: Payment; duplicate: boolean }>('/pack/transfer-qr/undo', input),
          },
        } : {}),
        ...(has.pack.taxLookup ? {
          taxLookup: (taxId: string) => send<TaxLookupResult>('/pack/tax/lookup', { taxId }),
        } : {}),
        ...(has.pack.addresses ? {
          tidyAddress: (input: AddressInput) => send<CleanedAddress>('/pack/address/tidy', input),
        } : {}),
        ...(has.pack.carriers.length ? {
          carriers: {
            book: (input: BookCarrierInput) => send<BookCarrierResult>('/pack/carriers/book', input),
          },
        } : {}),
      },
    } : {}),
    ...(has.seats ? { sit: (person: string) => { document.cookie = `seat=${person}; path=/; SameSite=Strict; max-age=31536000`; forget() } } : {}),
    ...(has.doors === false ? {} : {
      invite: async (person) => { const { link, until } = await send<{ link: string; until: number }>('/invite', { person }); return { link: new URL(link, location.origin + location.pathname).href, until } },
      outways: async () => (await get<{ ways: { id: string; name: [string, string] }[] }>('/outways')).ways,
      uninvite: async (person) => { await call(`/invite/${encodeURIComponent(person)}`, { method: 'DELETE' }) },
      runs: { list: async () => (await get<{ jobs: Run[] }>('/jobs')).jobs, lines: async (id) => (await get<{ lines: Line[] }>(`/jobs/${id}`)).lines, now: (id) => send<Run>(`/jobs/${id}`) },
      feeds: { list: () => get<Awaited<ReturnType<FeedSource['list']>>>('/bank-feeds'), make: (account, kind, key) => send('/bank-feeds', { account, kind, ...(key ? { key } : {}) }), try: (id) => send(`/bank-feeds/${id}/try`), end: async (id) => { await call(`/bank-feeds/${id}`, { method: 'DELETE' }) } },
      chats: { list: () => get('/chats'), connect: (way) => send('/chats', { way }), says: async (way, id, yes) => { await send(`/chats/${way}`, { id, yes }) }, leave: async (way) => { await call(`/chats/${way}`, { method: 'DELETE' }) } },
      apps: { list: () => get<{ all: LinkedApp[]; at: string | null }>('/apps'), ask: (id) => get<LetIn>(`/apps/ask/${id}`), answer: async (id, yes, reads) => (await send<{ to: string }>(`/apps/ask/${id}`, { yes, reads })).to, make: (what, name) => send('/apps', { what, name }), end: async (id) => { await call(`/apps/${id}`, { method: 'DELETE' }) }, endAll: async (person) => { await call(`/apps?of=${encodeURIComponent(person ?? 'all')}`, { method: 'DELETE' }) } },
      masks: { look: () => get<Masking>('/masks'), set: (given) => send<Masking>('/masks', given) },
      moving: {
        look: () => get<MovingNow>('/moving').catch((error: Error & { status?: number }) => { if (error.status === 404 || error.status === 403) return null; throw error }),
        piece: async ({ name, mark, size }, at, bytes) => (await call(`/moving/file?${new URLSearchParams({ name, mark, size: String(size), at: String(at) })}`, { method: 'PUT', headers: { 'content-type': 'application/octet-stream' }, body: bytes })).json() as Promise<MovingNow>,
        drop: async () => (await call('/moving/file', { method: 'DELETE' })).json() as Promise<MovingNow>,
        would: (what, how) => send('/moving/look', { what, ...how }), does: (what, copy) => send('/moving/does', { what, ...(copy ? { copy } : {}) }), changes: () => send('/moving/changes'), file: `${base}/moving/changes`,
      },
      watch: { look: () => get<Watching>('/watch'), outside: (address) => (address ? send<Watching>('/watch/outside', { address }) : call('/watch/outside', { method: 'DELETE' }).then((said) => said.json() as Promise<Watching>)), try: () => send<Watching>('/watch/try'), add: (name, every) => send<Watching>('/watch/things', { name, every }), end: async (id) => (await call(`/watch/things/${id}`, { method: 'DELETE' })).json() as Promise<Watching>, seen: (ids) => send<Watching>('/watch/seen', { ids }), copy: () => send<Watching>('/watch/copy') },
      autoJobs: { status: () => get<AutoJobsStatus>('/auto-jobs/status'), act: (action) => send<AutoJobsStatus>('/auto-jobs/action', action) },
      sending: { list: () => get<Sending>('/send'), rules: (rules) => send<Sending>('/send', { rules }), does: (id, does) => send<Sending>(`/send/${id}`, { does }) },
      services: { list: () => get<{ ready: boolean; all: Joined[] }>('/services'), put: (id, fields) => send<Joined>(`/services/${id}`, { fields }), end: async (id) => { await call(`/services/${id}`, { method: 'DELETE' }) }, openRouterModels: async () => (await get<{ models: { id: string; name: string; input: number; output: number; cacheRead?: number; cacheWrite?: number; free?: boolean }[] }>('/services/openrouter/models')).models },
      looks: { begin: lookAs, end: async () => { await call('/looks', { method: 'DELETE', keepalive: true }) }, list: async () => (await get<{ looks: Look[] }>('/looks')).looks },
      find: async (query, signal) => (await (await call(`/find?q=${encodeURIComponent(query)}`, { signal })).json() as { hits: import('./model-source.ts').SearchHit[] }).hits,
      lately: () => get<Record<string, number>>('/lately'),
      days: {
        beat: () => { void fetch(`${base}/here`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"active":true}', keepalive: true }).catch(() => undefined) },
        mine: () => get<MyDays>('/me/days'), share: (share) => send<MyDays>('/me/days', { share }),
        of: async (person) => { try { return (await get<{ days: ActiveDay[] }>(`/days/${encodeURIComponent(person)}`)).days } catch { return null } },
      },
      sure: { now: () => get<Sure>('/sure'), prove: (given) => send<Sure>('/sure', given) },
      sessions: { list: () => get<Session[]>('/sessions'), end: async (id) => { await call(`/sessions/${id}`, { method: 'DELETE' }) } },
      door: { ask: async (key, name, email) => (await send<{ link: string }>('/door/ask', { key, name, email })).link, look: async (link) => { try { return await send<Welcome>('/door/look', { link }) } catch (error) { if (error instanceof Away) throw error; return null } }, open: async (link, name, code) => (await send<{ who?: string }>('/door', { link, name, code, once: inOnce(link) })).who ?? null, enter: async (name, word, code) => (await send<{ who?: string }>('/door/word', { name, word, code })).who ?? null, words: has.words },
      ...(has.step ? { stepFirst: true } : {}),
      way: { mine: () => get<Way>('/way'), choose: (given) => send<Way>('/way/word', given), begin: (was) => send('/way/step', { was }), on: async (code) => (await send<{ codes: string[] }>('/way/step/on', { code })).codes, off: (code) => send<Way>('/way/step/off', { code }), codes: async (code) => (await send<{ codes: string[] }>('/way/step/codes', { code })).codes, letIn: async (person) => { const one = await send<{ link: string; until: number; back: import('./model.ts').StepBack }>('/way/let-in', { person }); return { ...one, link: new URL(one.link, location.origin + location.pathname).href } } },
      hooks: { secret: (rule) => send<{ secret: string; url: string }>(`/hooks/${encodeURIComponent(rule)}/secret`) },
      ruleRun: async (id, does) => { await send(`/rules/runs/${encodeURIComponent(id)}`, { does }) },
      reportNow: async (id) => (await send<{ sent: string }>('/reports/now', { id })).sent,
      leave: async () => { await send('/door/leave'); forget() },
    } satisfies Partial<Source>),
    ...(has.ask ? {
      async *ask(question, found) {
        const reader = (await call('/ask', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ question, found }) })).body!.pipeThrough(new TextDecoderStream()).getReader()
        try { for (;;) { const { done, value } = await reader.read(); if (done) return; yield value } } finally { void reader.cancel().catch(() => {}) }
      },
      async askRecords(question, found, live) {
        const res = await call('/ask', { method: 'POST', headers: { 'content-type': 'application/json', accept: live ? 'application/x-ndjson, application/json' : 'application/json' }, body: JSON.stringify({ question, found, ...(live ? { before: live.before } : {}) }), ...(live ? { signal: live.signal } : {}) })
        if (live && res.headers.get('content-type')?.includes('ndjson')) {
          const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader(); let held = ''
          try {
            for (;;) {
              const { done, value } = await reader.read(); if (done) break
              held += value; const lines = held.split('\n'); held = lines.pop()!
              for (const line of lines) {
                const one = JSON.parse(line) as { say?: string; step?: Parameters<typeof live.step>[0]; done?: Awaited<ReturnType<NonNullable<Source['askRecords']>>> }
                if (one.say !== undefined) live.say(one.say); else if (one.step) live.step(one.step); else if (one.done) return one.done
              }
            }
          } finally { void reader.cancel().catch(() => {}) }
          // It ended before the answer was whole, and what came of it is not passed off as one.
          throw new Error('cut off')
        }
        if (res.headers.get('content-type')?.includes('application/json')) return (await res.json()) as { answer: string; sources: { of: string; id: string; title: string; href: string }[] }
        return { answer: await res.text(), sources: [] }
      },
    } satisfies Partial<Source> : {}),
  }
  registerRealtimeBus(source, {
    async emitTyping(thread, writes) {
      await fetch(`${base}/typing`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ thread, writes }), keepalive: true }).catch(() => undefined)
    },
    onTyping(run) { typingListeners.add(run); return () => { typingListeners.delete(run) } },
    onSendUpdate(run) { sendListeners.add(run); return () => { sendListeners.delete(run) } },
  })
  return source
}
