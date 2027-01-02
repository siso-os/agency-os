// origin: siso build. The server says itself when something is wrong. Whatever finds a fault raises it here under a name, and lets it go when it
// is over; here it is told once, again after a while that grows, and once when it is back, in the night only what may wake somebody. It also
// watches what has to report from elsewhere, looks at the backups, and calls somebody outside who hears it when this machine is silent.
import { newId, PAGED, type House } from '../base/model.ts'
import type { Box } from '../base/box.ts'
import { dayIn, wall, zoneOf } from '../calendar/times.ts'
import { newKey } from '../doors/keys.ts'
import type { Two } from '../keys/services.ts'
import { causes, isStopping, saysCause } from '../snags/cause.ts'
import { isOpen } from '../snags/snags.ts'
import { COPY_SAYS, doubtOf, inUse, judge, type BadBackup, type Copy, type CopySaid, type Used } from '../watch/copies.ts'
import { OFFSITE_FAULT, isOffsiteRed, publicOffsite, updateOffsite, type OffsiteKept, type OffsiteRaw } from '../watch/offsite.ts'
import { closeLost, fixerOf, holderOf, ladderOf, learnt, nextStep, PERSON_REST, type Before, type Rung, type StepKind, type Tried } from '../watch/ladder.ts'
import { againAt, DAY, HOUR, lateFrom, notAhead, SECOND_LOOK, standsStill, STEADY } from '../watch/late.ts'
import { ALARMS, kindOfJob, levelOf, NIGHT, type Alarm, type Level } from '../watch/level.ts'
import { MOST_THINGS, OFTENS, type Outside, type Seen, type Watching, type Wrong } from '../watch/names.ts'
import { ASLEEP, readSaw, type Saw } from '../watch/saw.ts'
import { checkDependencies, type DependencySpec, type StrictHealthCheckOutcome } from '../watch/dependency-health.ts'
import { stockToWatchRaisings, type StockEvaluation } from '../watch/resource-stock.ts'
import type { CopyShelf } from './copies.ts'
import { isZeroEgress, type EnvReader } from './egress.ts'
import type { Told as JobTold } from './jobs.ts'
import type { Reach } from './reach.ts'
import { NotThere } from './reach.ts'
import { nightEnds } from './send.ts'
import type { Keep } from './sql.ts'
import { createTelemetry, instrumentRun, resolveTraceparent, sanitizeHearUsersText, type HearUsersFaultSummary, type OpsMetricsSnapshot, type RawFaultInput, type ResolvedTraceContext, type ServerTelemetry, type TelemetryOptions } from './telemetry.ts'
import type { Vault } from './vault.ts'

export interface WatchRouteAuth {
  /** Returns true when the caller is an authenticated owner/ops principal. */
  isOwner?: boolean | ((request: Request) => boolean | Promise<boolean>)
  /** Optional distinction so authenticated non-owners receive 403 while unauthenticated callers receive 401. */
  isAuthenticated?: boolean | ((request: Request) => boolean | Promise<boolean>)
  /** Optional ops bearer/header token checked in constant time against Authorization: Bearer or x-ops-token. */
  opsToken?: string
}

export interface HealthzPayload {
  readonly ok: boolean
  readonly schema: 'healthz/1'
  readonly uptimeMs: number
  readonly checkedAt: number
}

function sameSecret(given: string, expected: string): boolean {
  if (!expected) return false
  const a = new TextEncoder().encode(given)
  const b = new TextEncoder().encode(expected)
  const len = Math.max(a.length, b.length)
  let diff = a.length ^ b.length
  for (let i = 0; i < len; i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0)
  return diff === 0
}

function extractOpsToken(request: Request): string | null {
  const headerToken = request.headers.get('x-ops-token')?.trim()
  if (headerToken) return headerToken
  const auth = request.headers.get('authorization')?.trim() ?? ''
  const match = /^Bearer\s+(\S+)$/i.exec(auth)
  return match?.[1] ?? null
}

async function authorizeOps(request: Request, auth?: WatchRouteAuth): Promise<'ok' | 'unauthenticated' | 'forbidden'> {
  if (!auth) return 'unauthenticated'
  if (auth.opsToken) {
    const token = extractOpsToken(request)
    if (token && sameSecret(token, auth.opsToken)) return 'ok'
  }
  if (auth.isOwner !== undefined) {
    const owner = typeof auth.isOwner === 'function' ? await auth.isOwner(request) : auth.isOwner
    if (owner) return 'ok'
    if (auth.isAuthenticated !== undefined) {
      const authed = typeof auth.isAuthenticated === 'function' ? await auth.isAuthenticated(request) : auth.isAuthenticated
      if (authed) return 'forbidden'
    }
    return 'unauthenticated'
  }
  return 'unauthenticated'
}

function jsonResponse(body: unknown, status: number, trace: ResolvedTraceContext, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', traceparent: trace.raw, ...extra },
  })
}

function withTraceparent(response: Response, trace: ResolvedTraceContext): Response {
  const headers = new Headers(response.headers)
  headers.set('traceparent', trace.raw)
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers })
}

const isTelemetryInstance = (value: unknown): value is ServerTelemetry =>
  !!value && typeof value === 'object' && typeof (value as ServerTelemetry).snapshot === 'function' && typeof (value as ServerTelemetry).recordRequest === 'function'

/** One that is raised. `over`: it is well since then, and is let go when it stays so. */
interface Raised { kind: Alarm; name: Two; line: Two; page: string; since: number; told?: number; times: number; over?: number; job?: string; thing?: string; seen?: Seen; /** What was tried so far (`ladder.ts`). */ tried?: Tried[] }
interface Kept { id: string; name: string; every: number; key: string; at: number; by: string; last?: number }
/** What is told at one time. `code`: a short name of it for a word outside, never what a customer or an error said. */
export interface Telling { how: 'wrong' | 'still' | 'back'; level: Level; ids: string[]; kinds: Alarm[]; names: Two[]; line: Two; page: string }
/** What this server can do about it. Nothing of it: the ladder has only its last step, a person. */
export interface Hands {
  /** How often that job runs, or nothing when there is none of that name. */ every(job: string): number | undefined
  /** Runs it once more. Gives whether it is well now. */ again(job: string): Promise<boolean>
  /** Gives it to an agent; nothing when none may. */ agent?(id: string, what: { name: Two; line: Two; tried: Tried[] }): Promise<{ who: string; job: string } | null>
  /** Whether an owner named an agent for this. */ hasAgent(): boolean
  /** It is theirs now. */ person(who: string, what: { id: string; name: Two; line: Two; level: Level; tried: Tried[] }): Promise<void>
}
/** So many of what helped before are remembered. */
const MOST_BEFORE = 60, /** A job ran twice just now: a third time at once is no other try. */ SETTLE = 2 * 60_000
export interface Watched {
  keep: Pick<Keep, 'beside' | 'big'>; box: Box; vault: Pick<Vault, 'get'>; reach?: Reach; shelf?: CopyShelf; /** Everybody's seat is open, to look around in: nobody is told that it has no backup. */ trying?: boolean
  /** The address of this server, for what reports here. */ address?: string
  tell(one: Telling): Promise<void>
  began?: number
  /** What else is too quiet, asked each time the clock goes on: a bank that reports itself (`bank-feed.ts`). */ quiet?: (now: number) => Map<string, Raising>
  /** What the backup's own timer wrote down about the copies in another place (`BACKUP_STATUS` in `start.ts`). Left out: nothing is read. */ offsite?: () => OffsiteRaw
  /** Called when a raised fault clears (`letGo`), so active owner notices can clear right away. */ cleared?: (id: string) => Promise<void> | void
  /** How the backup stands, for the owners' own page: what is wrong with it, or nothing. Told after every look. */ backup?: (bad: BadBackup | undefined) => Promise<void> | void
  hands?: Hands
  /** The server's surroundings, read at each call: under `ZERO_EGRESS=1` nobody outside is called, whatever was kept or set (`egress.ts`). Left out: this process's own. */ env?: EnvReader
  /** Optional in-process telemetry collector or options for latency, slow-SQL and hear-users fault summaries. */ telemetry?: ServerTelemetry | TelemetryOptions
  /** Optional authentication policy for `/api/ops/metrics`. Defaults to fail-closed (401) when omitted. */ opsAuth?: WatchRouteAuth
  /** Optional dependency probes for strict `/api/health` (never returns `ok: true` on auth/protocol errors). */ dependencies?: readonly DependencySpec[]
  /** Release identifier echoed by `/api/health`. */ release?: string
  /** HTTP status when only non-critical dependencies fail on `/api/health`. Defaults to `503`. */ degradedHttpStatus?: 200 | 503
  /** Optional operational resource stock evaluations surfaced under `feed.stock.*` during `round()`. */ resourceStock?: () => readonly StockEvaluation[]
}
export type Raising = Pick<Raised, 'kind' | 'name' | 'line' | 'page'> & Partial<Pick<Raised, 'job' | 'thing' | 'since'>>
export const OUTSIDE = 'watch'
/** A page of an uptime service answers with a few words. */
const ANSWER = 200_000

export async function openWatch({ keep, box, vault, reach, shelf, trying, address = '', tell, began: up = Date.now(), quiet, offsite: offsiteCheck, cleared, backup, hands, env = (name) => process.env[name], telemetry, opsAuth, dependencies = [], release, degradedHttpStatus = 503, resourceStock }: Watched) {
  const metricsCollector: ServerTelemetry = isTelemetryInstance(telemetry) ? telemetry : createTelemetry({ began: up, ...(telemetry ?? {}) })
  /** The way out, while this install may use one: nothing under `ZERO_EGRESS=1`, so a watcher kept from before is not called either. */
  const out = (): Reach | undefined => (isZeroEgress(env) ? undefined : reach)
  const read = <T>(key: string, none: T) => keep.beside((run): T => { const timed = instrumentRun(run, metricsCollector, 'watch/sql'); for (const { value } of timed('SELECT value FROM about WHERE key = ?', key)) { try { return JSON.parse(String(value)) as T } catch { return none } } return none })
  const put = (key: string, value: unknown) => keep.beside((run) => { const timed = instrumentRun(run, metricsCollector, 'watch/sql'); timed('INSERT OR REPLACE INTO about (key, value) VALUES (?, ?)', key, JSON.stringify(value)) })
  const raised = new Map(Object.entries(await read<Record<string, Raised>>('watch/raised', {}))), things = await read<Kept[]>('watch/things', [])
  let copies = await read<CopySaid>('watch/copies', { looked: 0, many: 0 }), offsiteState: OffsiteKept = offsiteCheck ? await read<OffsiteKept>('watch/offsite', { code: 'NO_TARGET' }) : { code: 'NO_TARGET' }, called = await read<Pick<Outside, 'last' | 'ok' | 'why'>>('watch/outside', {}), saw = (await read<{ said?: Saw }>('watch/saw', {})).said, line: Promise<unknown> = Promise.resolve(), /** Since when we run; before that nothing could come in. */ began = up, /** When a look last came to its end. */ looked = began
  let used = await read<Used>('watch/used', { since: 0, days: [] })
  const helped = new Map(Object.entries(await read<Record<string, Before>>('watch/before', {}))), going = new Set<string>(), goneIds = new Set<string>()
  const house = () => box.one('house', 'house') as House, save = () => put('watch/raised', Object.fromEntries(raised))
  const flushCleared = async () => { const ids = [...goneIds]; goneIds.clear(); for (const id of ids) await cleared?.(id) }
  /** One after another: two that find a fault at once do not tell it twice. */
  const turn = <T>(run: () => Promise<T>): Promise<T> => { const next = line.then(run, run); line = next.catch(() => {}); return next }

  function raise(id: string, what: Raising, now: number): boolean {
    const had = raised.get(id)
    if (had && !had.over && had.line[0] === what.line[0]) return false
    raised.set(id, { since: now, times: 0, ...had, ...what, ...(had ? { since: had.since } : {}), over: undefined })
    metricsCollector.recordFault({
      id,
      source: id.startsWith('snag.') ? 'visitor' : id.startsWith('job.') ? 'job' : 'watch',
      kind: what.kind,
      page: what.page,
      summary: what.line[0],
      at: now,
    })
    return true
  }
  function letGo(id: string, now: number): boolean {
    const had = raised.get(id)
    if (!had || had.over) return false
    const how = learnt(had.tried ?? [], now, had.seen?.by)
    if (how) { helped.delete(id); helped.set(id, how); for (const old of [...helped.keys()].slice(0, -MOST_BEFORE)) helped.delete(old); void put('watch/before', Object.fromEntries(helped)).catch(() => {}) }
    // Nobody heard of it: there is nothing to take back.
    if (had.told === undefined) raised.delete(id); else had.over = now
    goneIds.add(id)
    return true
  }
  /** Raises what is so and lets go what is not, of all whose name begins alike. */
  function stands(of: string, now: number, found: Map<string, Raising>): boolean {
    let news = false
    for (const [id, what] of found) news = raise(id, what, now) || news
    for (const id of raised.keys()) if (id.startsWith(of) && !found.has(id)) news = letGo(id, now) || news
    return news
  }

  const lateThings = (now: number) => new Map(things.filter((one) => now >= lateFrom(one, began)).map((one): [string, Raising] => [`thing.${one.id}`, { kind: 'arrive', name: [one.name, one.name], line: ['It has not reported', 'Chưa báo về'], page: 'settings/runs', thing: one.id, since: one.last! + one.every }]))
  const badCopy = (): Map<string, Raising> => new Map(copies.wrong && copies.doubt === undefined ? [['copies', { kind: 'backup', name: ['The backup', 'Bản sao lưu'], line: COPY_SAYS[copies.wrong], page: 'settings/runs' }]] : [])
  /** A copy found wrong a moment ago is looked at once more before anything is said of it: until then what was said stands. */
  const tellBackup = async () => {
    if (!shelf || (copies.wrong && copies.doubt !== undefined)) return
    await backup?.(copies.wrong ? { wrong: copies.wrong, since: raised.get('copies')?.since ?? copies.looked, ...(shelf.make ? { make: true as const } : {}) } : undefined)
  }
  const badOffsite = (): Map<string, Raising> => {
    if (!offsiteCheck || !isOffsiteRed(offsiteState.code)) return new Map()
    const line = OFFSITE_FAULT[offsiteState.code as keyof typeof OFFSITE_FAULT] ?? OFFSITE_FAULT.ERROR
    return new Map([['offsite', { kind: 'backup', name: ['Copy in another place', 'Bản sao ngoài máy chủ'], line, page: 'settings/data' }]])
  }
  /** What an agent took from here is not mended because it was taken: it stands until they say so. */
  const stillOn = (job?: string) => !!job && box.one('job', job)?.state !== 'done' && [...raised.values()].some((one) => one.tried?.some((each) => each.job === job))
  /** What our own watcher outside sees down. What it could not look at is no fault of the business. */
  const down = (): Map<string, Raising> => new Map((saw?.parts ?? []).filter((one) => one.state === 'down').map((one): [string, Raising] => [`out.${one.id}`, { kind: 'customers', name: one.name, line: ['Nobody can open it from outside', 'Bên ngoài không mở được'], page: 'problems', since: one.since }]))
  /** What stops customers. Everything else that broke stands under Problems, and waits there. */
  const stuck = (): Map<string, Raising> => {
    const says = causes(box.all('snag').filter((one) => one.how === 'outside' && isOpen(one) && (one.state === 'new' || stillOn(one.job)))).filter(isStopping), words = (vi: boolean) => (one: (typeof says)[number]) => saysCause(one, vi, (at) => new Date(wall(at, zoneOf(box))).toISOString().slice(11, 16))
    return new Map(says.map((one): [string, Raising] => [`snag.${one.key}`, { kind: 'customers', name: ALARMS.customers[1], line: [words(false)(one), words(true)(one)], page: 'problems', since: one.since }]))
  }

  const nextOf = (one: Raised) => againAt(one.told!, one.times, { loud: levelOf(house(), one.kind) === 'now', seen: one.seen?.at })
  /** The clock went back: what is written down of later is as new as now, or nothing would be late, or said again, until then. */
  function healed(now: number): boolean {
    let news = false; began = notAhead(began, now)
    for (const one of things) if (one.last !== undefined && one.last > now) { one.last = notAhead(one.last, now); news = true }
    for (const one of raised.values()) for (const key of ['since', 'told', 'over'] as const) { const at = one[key]; if (at !== undefined && at > now) { one[key] = notAhead(at, now); news = true } }
    return news
  }

  /** Whatever has to be said now, all of one kind in one word. */
  async function speak(now: number): Promise<number> {
    const night = nightEnds(now, NIGHT, zoneOf(box)) > 0, heaps = new Map<string, Telling>()
    const add = (how: Telling['how'], id: string, one: Raised) => { const level = levelOf(house(), one.kind); if (level === 'morning' && night) return false; const key = `${how} ${level}`, had = heaps.get(key); if (had) { had.ids.push(id); had.kinds.push(one.kind); had.names.push(one.name); had.page = had.page === one.page ? one.page : 'settings/runs' } else heaps.set(key, { how, level, ids: [id], kinds: [one.kind], names: [one.name], line: one.line, page: one.page }); return true }
    const after: (() => void)[] = []
    for (const [id, one] of raised) {
      if (one.over) { if (now - one.over >= STEADY && add('back', id, one)) after.push(() => { raised.delete(id) }) }
      else if (one.told === undefined || now >= nextOf(one)) { if (add(one.told === undefined ? 'wrong' : 'still', id, one)) after.push(() => { one.told = now; one.times += 1; delete one.seen }) }
    }
    if (!heaps.size) return 0
    // Written down first: told twice because it fell over in between is worse than a word that comes an hour late.
    for (const run of after) run()
    await save()
    for (const one of heaps.values()) await tell(one)
    return after.length
  }

  /** In use, and not a copy anywhere. Asked only for as long as there is none. */
  async function neverCopied(now: number): Promise<boolean> {
    if (trying || offsiteState.code !== 'NO_TARGET') return false
    if (!inUse(used)) {
      const after = Math.max(used.since || now, now - DAY), today = dayIn(now, zoneOf(box))
      const wrote = PAGED.some((kind) => (keep.big ? keep.big.countWhere(kind, "COALESCE(json_extract(value, '$.made'), json_extract(value, '$.at'), 0) > ? AND COALESCE(json_extract(value, '$.made'), json_extract(value, '$.at'), 0) <= ?", after, now) > 0
        : box.all(kind).some((one) => { const at = 'made' in one ? one.made : one.at; return at > after && at <= now })))
      const next: Used = { since: used.since || now, days: wrote && !used.days.includes(today) ? [...used.days, today] : used.days }
      if (next.since !== used.since || next.days !== used.days) { used = next; await put('watch/used', used) }
    }
    return inUse(used)
  }
  async function lookAt(now: number, asked = false): Promise<void> {
    if (!shelf) return
    // Opening one takes a while, so it is done by night, or when it was not done for longer than a day.
    const hour = new Date(wall(now, zoneOf(box))).getUTCHours(), open = asked || now - (copies.opened ?? 0) >= DAY + 2 * HOUR || (hour >= 2 && hour < 6)
    let all: Copy[] | undefined
    try { all = await shelf.look(open) } catch { /* the place did not answer: what was true before still stands, and gets older */ }
    const before = copies, rowsBy = (at: number) => (keep.big ? keep.big.countWhere('row', "COALESCE(json_extract(value, '$.made'), 0) < ?", at - HOUR) : box.all('row').filter((one) => one.made < at - HOUR).length)
    copies = { ...(all?.length || (all && !before.many) ? judge(all, now, rowsBy) : all ? { ...before, unread: undefined, wrong: 'gone' as const } : { ...before, unread: true as const, ...(!before.wrong && before.at !== undefined && now - before.at > 2 * DAY ? { wrong: 'old' as const } : {}) }), looked: now, place: shelf.place, ...(open && all ? { opened: now } : before.opened ? { opened: before.opened } : {}) }
    // What was found when it was opened is not forgotten by a look that did not open it.
    if (all && copies.at === before.at && copies.people === undefined) copies = { ...copies, ...(before.people === undefined ? {} : { people: before.people, rows: before.rows, things: before.things }), ...(!copies.wrong && (before.wrong === 'empty' || before.wrong === 'bare' || before.wrong === 'broken') ? { wrong: before.wrong } : {}) }
    // Found wrong for the first time: nobody is told before a second look finds the same (`round`).
    if (all && !copies.many && !copies.wrong && await neverCopied(now)) copies = { ...copies, wrong: 'never' }
    copies = { ...copies, doubt: doubtOf(copies.wrong, before, now, !all) }
    await put('watch/copies', copies)
  }
  async function lookOffsite(now?: number): Promise<void> {
    if (!offsiteCheck) return
    let raw: OffsiteRaw
    try { raw = offsiteCheck() } catch { raw = { ok: false, code: 'ERROR' } }
    await turn(async () => {
      offsiteState = updateOffsite(raw, offsiteState); await put('watch/offsite', offsiteState)
      if (stands('offsite', now ?? Date.now(), badOffsite())) await save()
      await flushCleared()
    })
  }
  /** Nobody is called by a server that stands still itself, or that cannot write any more: then it is the silence that is heard. */
  async function call(now: number, asked = false): Promise<boolean> {
    const way = out()
    if (!way) return false
    const given = await vault.get(OUTSIDE)
    if (!given || (!asked && standsStill(looked, now))) return false
    await put('watch/outside', { ...called, last: now })
    try {
      const said = readSaw((await way(given.address!, ANSWER)).bytes), sleeps = !!said && Math.abs(now - said.looked) > ASLEEP
      saw = said; await put('watch/saw', { ...(said ? { said } : {}) }); called = { last: now, ok: !sleeps, ...(sleeps ? { why: 'asleep' as const } : {}) }
    } catch (error) {
      // It answered, only with more than anybody wants to read.
      called = error instanceof NotThere && error.why === 'large' ? { last: now, ok: true } : { last: now, ok: false, why: 'quiet' }
    }
    await put('watch/outside', called)
    if (!called.ok && !asked) throw new Error(called.why === 'asleep' ? 'The watcher outside answers, and has not looked for long' : 'The watcher outside did not answer')
    return true
  }
  /** The server can do that at all, for this one. */
  const can = (id: string, does: StepKind): boolean => { const job = id.startsWith('job.') ? id.slice(4) : undefined; return does === 'wait' || (does === 'again' ? !!job && hands?.every(job) !== undefined : does === 'look' ? (id === 'offsite' ? !!offsiteCheck : !!shelf) : does === 'ask' ? !!out() && !!saw?.parts.some((one) => `out.${one.id}` === id && one.address) : does === 'agent' && !!hands?.agent && hands.hasAgent()) }
  /** Whether the step did what it should; whether that helped is seen when the fault goes. */
  async function does(id: string, one: Raised, step: Rung): Promise<Partial<Tried> & { came: 'did' | 'no' }> {
    const safeLine: Two = [sanitizeHearUsersText(one.line[0]) || one.line[0], sanitizeHearUsersText(one.line[1]) || one.line[1]]
    const about = { name: one.name, line: safeLine, tried: one.tried!.slice(0, -1) }
    if (step.does === 'again') return { came: (await hands!.again(id.slice(4))) ? 'did' : 'no' }
    if (step.does === 'look' && id === 'offsite') { await lookOffsite(); return { came: isOffsiteRed(offsiteState.code) ? 'no' : 'did' } }
    if (step.does === 'look') { await turn(async () => { await lookAt(Date.now(), true); if (stands('copies', Date.now(), badCopy())) await save(); await flushCleared(); await tellBackup() }); return { came: copies.wrong ? 'no' : 'did' } }
    if (step.does === 'ask') { try { await reach!(saw!.parts.find((each) => `out.${each.id}` === id)!.address!, ANSWER); return { came: 'did' } } catch (error) { return { came: error instanceof NotThere && error.why === 'large' ? 'did' : 'no' } } }
    if (step.does === 'agent') { const got = await hands!.agent!(id, about); return got ? { came: 'did', ...got } : { came: 'no' } }
    return { came: 'did' }
  }
  /** Goes one step up on everything that is wrong. Each step is written down before it is done, and done outside the row, so that one that
   *  hangs holds up nothing. Gives the steps that go now. */
  const mend = (now = Date.now()): Promise<Promise<void>[]> => turn(async () => {
    const begun: [string, Raised, Rung][] = []; let news = false
    if (!hands) return []
    for (const [id, one] of raised) {
      // Somebody has it in hands: the machine does not work against them.
      if (one.over || one.seen) continue
      const tried = one.tried ??= [], rungs = ladderOf(id, one.job === undefined ? undefined : hands.every(one.job))
      news = closeLost(tried, rungs, now, going.has(id)) || news
      const step = nextStep(rungs, tried, now, { does: (kind) => can(id, kind), before: helped.get(id) })
      if (!step || (step.does === 'again' && now - one.since < SETTLE)) continue
      const level = levelOf(house(), one.kind)
      if (step.does === 'person') {
        if (level === 'morning' && nightEnds(now, NIGHT, zoneOf(box)) > 0) continue
        const owner = ownerIn(), who = fixerOf(house(), one.kind, (each) => { const person = box.one('person', each); return !!person && !person.left && !person.agent }, owner)
        if (!who) continue
        tried.push({ does: 'person', at: now, ended: now, came: 'did', who, next: now + PERSON_REST }); news = true
        // An owner was told when it began; with nothing tried since, there is nothing more to say.
        if (who !== owner || tried.length > 1) begun.push([id, one, step])
        continue
      }
      // A long story is cut in the middle: how it began, and the last of it.
      if (tried.length > 24) tried.splice(6, tried.length - 24)
      tried.push({ does: step.does, at: now, next: now + step.most + step.rest, ...(step.does === 'wait' ? { ended: now, came: 'did' as const, next: now + step.rest } : {}) }); news = true
      if (step.does !== 'wait') { going.add(id); begun.push([id, one, step]) }
    }
    if (news) await save()
    return begun.map(async ([id, one, step]) => {
      if (step.does === 'person') return hands.person(one.tried!.at(-1)!.who!, { id, name: one.name, line: one.line, level: levelOf(house(), one.kind), tried: one.tried! })
      const mine = one.tried!.at(-1)!, began = Date.now(); let clock: ReturnType<typeof setTimeout> | undefined
      const came = await Promise.race([does(id, one, step).catch(() => ({ came: 'no' as const })), new Promise<{ came: 'late' }>((late) => { clock = setTimeout(() => { late({ came: 'late' }) }, step.most) })])
      clearTimeout(clock)
      const ended = now + (Date.now() - began)
      await turn(async () => { going.delete(id); Object.assign(mine, { ...came, ended, next: ended + step.rest }); await save() })
    })
  })
  const ownerIn = () => { const all = box.all('person').filter((one) => one.access === 'owner' && !one.agent && !one.left); return (all.find((one) => one.id === house().me) ?? all[0])?.id }
  const beat = (key: string) => `${address.replace(/\/$/, '')}/in/beat/${key}`
  const hostOf = (words: string) => { try { return new URL(words).host } catch { return undefined } }
  const alive = async (now = Date.now()): Promise<boolean> => { if (standsStill(looked, now)) return false; try { return await keep.beside((run) => [...instrumentRun(run, metricsCollector, 'watch/sql')('SELECT 1 AS n')].length === 1) } catch { return false } }
  const health = async (now = Date.now()): Promise<HealthzPayload> => ({
    ok: await alive(now),
    schema: 'healthz/1',
    uptimeMs: Math.max(0, Math.floor(now - metricsCollector.began)),
    checkedAt: now,
  })
  const apiHealth = async (now = Date.now()): Promise<StrictHealthCheckOutcome> =>
    checkDependencies({
      dependencies: [{ name: 'db', critical: true, probe: async () => await alive(now) }, ...dependencies],
      startedAtMs: metricsCollector.began,
      release,
      degradedHttpStatus,
      clock: () => now,
    })
  const handle = async (request: Request, auth: WatchRouteAuth | undefined = opsAuth): Promise<Response | null> => {
    const pathname = new URL(request.url).pathname
    if (pathname !== '/healthz' && pathname !== '/api/healthz' && pathname !== '/api/health' && pathname !== '/api/ops/metrics' && pathname !== '/ops/metrics') return null
    const trace = resolveTraceparent(request)
    const start = performance.now()
    if (pathname === '/api/health') {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        metricsCollector.recordRequest(pathname, performance.now() - start, 405)
        return new Response(null, { status: 405, headers: { allow: 'GET, HEAD', 'cache-control': 'no-store', traceparent: trace.raw } })
      }
      const { httpStatus, payload } = await apiHealth()
      metricsCollector.recordRequest(pathname, performance.now() - start, httpStatus)
      if (request.method === 'HEAD') return new Response(null, { status: httpStatus, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', traceparent: trace.raw } })
      return jsonResponse(payload, httpStatus, trace)
    }
    if (pathname === '/healthz' || pathname === '/api/healthz') {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        metricsCollector.recordRequest(pathname, performance.now() - start, 405)
        return new Response(null, { status: 405, headers: { allow: 'GET, HEAD', 'cache-control': 'no-store', traceparent: trace.raw } })
      }
      const status = await health()
      const code = status.ok ? 200 : 503
      metricsCollector.recordRequest(pathname, performance.now() - start, code)
      if (request.method === 'HEAD') return new Response(null, { status: code, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', traceparent: trace.raw } })
      return jsonResponse(status, code, trace)
    }
    const decision = await authorizeOps(request, auth)
    if (decision === 'unauthenticated') {
      metricsCollector.recordRequest(pathname, performance.now() - start, 401)
      return jsonResponse({ error: 'Authentication required' }, 401, trace)
    }
    if (decision === 'forbidden') {
      metricsCollector.recordRequest(pathname, performance.now() - start, 403)
      return jsonResponse({ error: 'Owner access required' }, 403, trace)
    }
    if (request.method !== 'GET') {
      metricsCollector.recordRequest(pathname, performance.now() - start, 405)
      return new Response(null, { status: 405, headers: { allow: 'GET', 'cache-control': 'no-store', traceparent: trace.raw } })
    }
    const snap = metricsCollector.snapshot()
    metricsCollector.recordRequest(pathname, performance.now() - start, 200)
    return jsonResponse(snap, 200, trace)
  }
  const wrapFetch = <TArgs extends unknown[]>(handler: (request: Request, ...rest: TArgs) => Promise<Response>, auth: WatchRouteAuth | undefined = opsAuth) =>
    async (request: Request, ...rest: TArgs): Promise<Response> => {
      const direct = await handle(request, auth)
      if (direct) return direct
      const trace = resolveTraceparent(request)
      const pathname = new URL(request.url).pathname
      const headers = new Headers(request.headers)
      if (!request.headers.has('traceparent')) headers.set('traceparent', trace.raw)
      const tracedRequest = new Request(request, { headers })
      const start = performance.now()
      try {
        const response = await handler(tracedRequest, ...rest)
        metricsCollector.recordRequest(pathname, performance.now() - start, response.status)
        if (response.status >= 500) {
          metricsCollector.recordFault({
            id: `http.${response.status}`,
            source: 'server',
            kind: 'http-5xx',
            page: pathname,
            summary: `HTTP ${response.status}`,
            traceId: trace.traceId,
          })
        }
        return withTraceparent(response, trace)
      } catch (error) {
        metricsCollector.recordRequest(pathname, performance.now() - start, 500)
        metricsCollector.recordFault({
          id: 'http.unhandled',
          source: 'server',
          kind: 'unhandled',
          page: pathname,
          error,
          traceId: trace.traceId,
        })
        throw error
      }
    }
  return {
    telemetry: metricsCollector,
    metrics: (now = Date.now()): OpsMetricsSnapshot => metricsCollector.snapshot(now),
    recordFault: (raw: RawFaultInput): HearUsersFaultSummary => metricsCollector.recordFault(raw),
    health,
    apiHealth,
    handle,
    wrapFetch,
    /** What a job says of itself (jobs.ts). */
    job: ({ id, name, how, why }: JobTold & { name: Two }, now = Date.now()) => turn(async () => {
      const news = how === 'well' ? letGo(`job.${id}`, now) : raise(`job.${id}`, { kind: kindOfJob(id), name, job: id, page: 'settings/runs', line: how === 'quiet' ? ['It has not run well for a long time', 'Đã lâu chưa chạy được'] : why === 'time' ? ['It took too long and was stopped', 'Chạy quá lâu nên đã dừng'] : ['It did not work', 'Chưa chạy được'] }, now)
      if (news) { await save(); await flushCleared(); await speak(now) }
    }),
    /** The clock went on. Gives how many things were said. */
    round: (now = Date.now()) => turn(async () => { if (healed(now)) { await save(); await put('watch/things', things) } const again = copies.doubt !== undefined && Math.abs(now - copies.doubt) >= SECOND_LOOK; if (again) await lookAt(now, true); let news = stands('thing.', now, lateThings(now)); news = stands('copies', now, badCopy()) || news; news = stands('offsite', now, badOffsite()) || news; news = stands('snag.', now, stuck()) || news; news = stands('out.', now, down()) || news; if (quiet || resourceStock) { const feedFindings = new Map<string, Raising>(quiet ? quiet(now) : []); if (resourceStock) for (const [k, v] of stockToWatchRaisings(resourceStock(), now)) feedFindings.set(k, v); news = stands('feed.', now, feedFindings) || news } if (news) await save(); await flushCleared(); const said = await speak(now); if (again || said) await tellBackup(); looked = now; return said }),
    copies: (now = Date.now(), asked = false) => turn(async () => { await lookAt(now, asked); if (stands('copies', now, badCopy())) await save(); await flushCleared(); const told = await speak(now); await tellBackup(); return told }),
    /** The one step that ends "never". */
    makeCopy: (now = Date.now) => turn(async () => { await shelf!.make!(); await lookAt(now(), true); if (stands('copies', now(), badCopy())) await save(); await flushCleared(); await tellBackup() }),
    offsite: async (now = Date.now()) => { await lookOffsite(now); return turn(() => speak(now)) },
    call, mend,
    /** Somebody elsewhere reports. Said often, it is written down once a minute. */
    heard: (key: string, now = Date.now()) => turn(async () => {
      const one = things.find((each) => each.key === key)
      if (!one) return false
      const write = one.last === undefined || Math.abs(now - one.last) >= 60_000 || raised.has(`thing.${one.id}`)
      one.last = now; if (letGo(`thing.${one.id}`, now)) { await save(); await flushCleared() }
      if (write) await put('watch/things', things)
      return true
    }),
    add: (name: string, every: number, by: string, now = Date.now()) => turn(async (): Promise<'much' | 'wrong' | 'ok'> => {
      const called = name.replace(/\s+/g, ' ').trim().slice(0, 60)
      if (!called || !OFTENS.includes(every as (typeof OFTENS)[number])) return 'wrong'
      if (things.length >= MOST_THINGS) return 'much'
      things.push({ id: newId(), name: called, every, key: newKey(), at: now, by }); await put('watch/things', things); return 'ok'
    }),
    end: (id: string) => turn(async () => { const n = things.findIndex((one) => one.id === id); if (n < 0) return false; things.splice(n, 1); await put('watch/things', things); if (raised.delete(`thing.${id}`)) await save(); return true }),
    /** Asked before it is kept: an address that does not answer would be a comfort that is none. */
    async answers(to: string): Promise<true | NotThere['why'] | 'egress'> { if (isZeroEgress(env)) return 'egress'; if (!reach) return 'gone'; try { await reach(to, ANSWER); return true } catch (error) { return error instanceof NotThere ? error.why === 'large' ? true : error.why : 'gone' } },
    forgetOutside: async () => { called = {}; saw = undefined; await put('watch/saw', {}); await put('watch/outside', called) },
    /** Somebody has seen these: nobody is told again for a day. Gives what nobody has seen yet. */
    seen: (ids: string[], by: string, now = Date.now()) => turn(async () => { const some = ids.filter((id) => { const one = raised.get(id); return !!one && !one.over && !one.seen }); for (const id of some) raised.get(id)!.seen = { by, at: now }; if (some.length) await save(); return new Set([...raised].filter(([, one]) => !one.over && !one.seen).map(([id]) => id)) }),
    /** Whether the watcher itself is awake, and what is kept can be read. It says nothing else. */
    alive,
    async shown(now = Date.now()): Promise<Watching> {
      /** What may not ring by night is heard when it is over. */
      const heardAt = (level: Level, at: number) => (level === 'now' ? at : nightEnds(at, NIGHT, zoneOf(box)) || at)
      const given = await vault.get(OUTSIDE)
      const wrong = [...raised].filter(([, one]) => !one.over).map(([id, { kind, name, line, page, since, told, times, job, thing, seen, tried }]): Wrong => ({ id, kind, level: levelOf(house(), kind), name, line, page, since, times, ...(told === undefined ? {} : { told }), next: heardAt(levelOf(house(), kind), told === undefined ? now : againAt(told, times, { loud: levelOf(house(), kind) === 'now', seen: seen?.at })), ...(seen ? { seen } : {}), ...(job ? { job } : {}), ...(thing ? { thing } : {}), ...(hands ? { tried: tried ?? [], has: holderOf(tried ?? [], seen?.by) } : {}), ...(helped.get(id) ? { before: helped.get(id)! } : {}) })).sort((a, z) => Number(z.level === 'now') - Number(a.level === 'now') || a.since - z.since)
      return { now, looked, wrong, copies, offsite: publicOffsite(offsiteCheck ? offsiteState : undefined), alive: `${address.replace(/\/$/, '')}/api/alive`, things: things.map(({ id, name, every, last, key }) => ({ id, name, every, ...(last === undefined ? {} : { last }), late: raised.has(`thing.${id}`) && !raised.get(`thing.${id}`)!.over, address: beat(key) })), outside: { can: !!out(), on: !!given, ...(given ? { host: hostOf(given.address!), ...called, ...(saw ? { saw } : {}) } : {}) } }
    },
  }
}
export type Watch = Awaited<ReturnType<typeof openWatch>>
