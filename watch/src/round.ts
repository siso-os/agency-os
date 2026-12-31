// origin: siso build
// Minute-level orchestration: sanitize deployment config, persist transitions and outbox atomically, and format snapshots.
import type { Get, Thing } from './look.ts'
import { DAY, daysOf, GAP, observe, SAVES, trim, type Flip, type Part, type Past } from './parts.ts'
import { add, claimed, due, isOver, send, waysOf, type Env, type Post } from './tell.ts'

export interface House {
  name: string
  lang: 'en' | 'vi'
  zone: string
  things: Thing[]
  always: string
}

export interface Now {
  parts: Record<string, Part>
  looked: number
  saved: number
  posts: Post[]
  called?: number
}

export interface Store {
  get<T>(key: string): Promise<T | undefined>
  put(entries: Record<string, unknown>): Promise<void>
}

export interface Shown {
  id: string
  name: [string, string]
  state: 'up' | 'down' | 'blind'
  since: number
  bars: string
  share?: number
  address?: string
}

export interface Standing {
  is: 'watcher'
  looked: number
  page?: string
  parts: Shown[]
  past: { id: string; from: number; to?: number }[]
}

export const MOST = 30
/** Maximum quiet interval before a push-heartbeat target is considered missing. */
export const QUIET = 12 * 60_000

const ID_PATTERN = /^[a-z0-9-]{1,40}$/
const HTTPS_PATTERN = /^https:\/\//

function validThing(candidate: unknown): candidate is Thing {
  if (!candidate || typeof candidate !== 'object') return false
  const item = candidate as Partial<Thing>
  if (!ID_PATTERN.test(item.id ?? '')) return false
  if (!Array.isArray(item.name) || typeof item.name[0] !== 'string' || !item.name[0].trim()) return false
  if (item.calls) return true
  return typeof item.address === 'string' && HTTPS_PATTERN.test(item.address)
}

function resolveZone(candidate: unknown): string {
  if (typeof candidate !== 'string' || !candidate) return 'UTC'
  try {
    new Intl.DateTimeFormat('en', { timeZone: candidate })
    return candidate
  } catch {
    return 'UTC'
  }
}

/** Parse and sanitize worker configuration; malformed or empty input safely disables monitoring. */
export function houseOf(input: unknown): House {
  let raw: Partial<House> | null = null
  if (typeof input === 'string') {
    try {
      raw = JSON.parse(input) as Partial<House> | null
    } catch {
      raw = null
    }
  } else if (input && typeof input === 'object') {
    raw = input as Partial<House>
  }

  const deduped = new Set<string>()
  const things: Thing[] = []
  if (Array.isArray(raw?.things)) {
    for (const candidate of raw.things) {
      if (!validThing(candidate) || deduped.has(candidate.id)) continue
      deduped.add(candidate.id)
      things.push({
        ...candidate,
        name: [candidate.name[0], candidate.name[1] || candidate.name[0]],
      })
      if (things.length >= MOST) break
    }
  }

  return {
    name: typeof raw?.name === 'string' ? raw.name.slice(0, 80) : '',
    lang: raw?.lang === 'vi' ? 'vi' : 'en',
    zone: resolveZone(raw?.zone),
    things,
    always: typeof raw?.always === 'string' ? raw.always : 'https://example.com/',
  }
}

export function clockIn(timestamp: number, zone: string, lang: string): string {
  return new Intl.DateTimeFormat(lang === 'vi' ? 'vi-VN' : 'en-GB', {
    timeZone: zone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(timestamp)
}

export function dayIn(timestamp: number, zone: string, lang: string): string {
  return new Intl.DateTimeFormat(lang === 'vi' ? 'vi-VN' : 'en-GB', {
    timeZone: zone,
    day: 'numeric',
    month: lang === 'vi' ? 'numeric' : 'short',
  }).format(timestamp)
}

function formatStamp(timestamp: number, now: number, house: House): string {
  const day = dayIn(timestamp, house.zone, house.lang)
  const today = dayIn(now, house.zone, house.lang)
  const clock = clockIn(timestamp, house.zone, house.lang)
  return day === today ? clock : `${day}, ${clock}`
}

function buildAlertText(kind: Flip['how'], batch: Flip[], house: House, now: number): string {
  const langIdx = house.lang === 'vi' ? 1 : 0
  const labels = batch
    .map((flip) => house.things.find((t) => t.id === flip.id)?.name[langIdx] ?? flip.id)
    .join(', ')
  const earliest = Math.min(...batch.map((flip) => flip.since))
  const sinceText = formatStamp(earliest, now, house)
  const prefix = house.name ? `${house.name}: ` : ''

  if (kind === 'back') {
    const recoveredAt = formatStamp(now, now, house)
    return house.lang === 'vi'
      ? `${prefix}${labels} đã mở lại được. Bị gián đoạn từ ${sinceText} đến ${recoveredAt}.`
      : `${prefix}${labels} can be opened again. Away from ${sinceText} to ${recoveredAt}.`
  }

  if (house.lang === 'vi') {
    const adverb = kind === 'still' ? 'vẫn ' : ''
    return `${prefix}${labels} ${adverb}không mở được từ bên ngoài, từ ${sinceText}.`
  }
  const adverb = kind === 'still' ? 'still ' : ''
  return `${prefix}${labels} ${adverb}cannot be opened from outside, since ${sinceText}.`
}

export async function readNow(store: Store): Promise<Now> {
  const existing = await store.get<Now>('now')
  return existing ?? { parts: {}, looked: 0, saved: 0, posts: [] }
}

export async function readPast(store: Store): Promise<Past> {
  const existing = await store.get<Past>('past')
  return existing ?? { downs: [], gaps: [] }
}

function allSteady(
  state: Now,
  observations: readonly { id: string; ok: boolean | null }[],
): boolean {
  if (Object.keys(state.parts).length !== observations.length) return false
  for (const obs of observations) {
    const current = state.parts[obs.id]
    if (!current) return false
    if (obs.ok === null) {
      if (current.blind === undefined) return false
    } else {
      if (current.blind !== undefined || !obs.ok || current.state !== 'up' || current.misses > 0) {
        return false
      }
    }
  }
  return true
}

/** Execute one scheduled minute: evaluate probes, persist state + claimed alerts, then deliver. Returns key writes. */
export async function round(
  store: Store,
  house: House,
  looks: Map<string, boolean | null>,
  env: Env,
  get: Get,
  now: number,
  makeId: () => string = () => crypto.randomUUID(),
): Promise<number> {
  if (!house.things.length) return 0

  const state = await readNow(store)
  let history: Past | undefined
  let writeCount = 0

  const persist = async (entries: Record<string, unknown>): Promise<void> => {
    writeCount += Object.keys(entries).length
    await store.put(entries)
  }

  const observations = house.things.map((item) => ({
    id: item.id,
    ok: item.calls
      ? state.called === undefined
        ? null
        : now - state.called <= QUIET
      : (looks.get(item.id) ?? null),
  }))

  const watcherSlept = state.looked > 0 && now - state.looked > GAP
  const quietTick = !watcherSlept && allSteady(state, observations)

  let stateDirty = false
  let historyDirty = false

  if (!quietTick) {
    history = await readPast(store)
    if (watcherSlept) {
      history.gaps.push({ part: '', from: state.looked, to: now })
      stateDirty = true
      historyDirty = true
    }

    const step = observe(state.parts, history, observations, now)
    stateDirty = stateDirty || step.news
    historyDirty = historyDirty || step.past

    const channels = waysOf(env)
    for (const kind of ['down', 'still', 'back'] as const) {
      const grouped = step.flips.filter((flip) => flip.how === kind)
      if (!grouped.length) continue
      state.posts = add(
        state.posts,
        {
          at: now,
          how: kind,
          parts: grouped.map((flip) => flip.id),
          words: buildAlertText(kind, grouped, house, now),
        },
        channels,
        makeId,
      )
    }
  }

  state.looked = now

  const expiredAny = state.posts.some((post) => isOver(post, now))
  const livePosts = state.posts.filter((post) => !isOver(post, now))
  const batchToSend = due(livePosts, now).map((post) => claimed(post, now))
  const claimedById = new Map(batchToSend.map((post) => [post.id, post]))
  state.posts = livePosts.map((post) => claimedById.get(post.id) ?? post)

  if (historyDirty && history) trim(history, now)

  const checkpointDue = now - state.saved >= SAVES
  if (stateDirty || expiredAny || batchToSend.length > 0 || checkpointDue) {
    state.saved = now
    const payload: Record<string, unknown> = { now: state }
    if (historyDirty && history) payload.past = history
    await persist(payload)
  }

  if (!batchToSend.length) return writeCount

  const outcomes = await Promise.all(batchToSend.map((post) => send(post, env, get)))
  const outcomeById = new Map(batchToSend.map((post, idx) => [post.id, outcomes[idx]!]))

  const remaining: Post[] = []
  for (const post of state.posts) {
    const result = outcomeById.get(post.id)
    if (!result) {
      remaining.push(post)
      continue
    }
    if (result.gone || !result.again) continue
    const retryAfterMs = (result.after ?? 0) * 1000
    remaining.push({ ...post, next: Math.max(post.next, now + retryAfterMs) })
  }
  state.posts = remaining
  await persist({ now: state })
  return writeCount
}

/** Record an inbound business heartbeat when at least one configured target uses push liveness. */
export async function called(store: Store, house: House, now: number): Promise<void> {
  if (!house.things.some((item) => item.calls)) return
  const state = await readNow(store)
  state.called = now
  await store.put({ now: state })
}

/** Assemble a public or internal status snapshot with 90-day bars and 14-day incident history. */
export async function standing(
  store: Store,
  house: House,
  now: number,
  options: { all?: boolean; page?: string } = {},
): Promise<Standing> {
  const showAll = options.all ?? false
  const [state, history] = await Promise.all([readNow(store), readPast(store)])
  const visible = house.things.filter((item) => showAll || !item.inside)
  const visibleIds = new Set(visible.map((item) => item.id))
  const stale = now - state.looked > GAP
  const effectiveHistory: Past = stale
    ? { ...history, gaps: [...history.gaps, { part: '', from: state.looked, to: now }] }
    : history

  const parts: Shown[] = visible.map((item) => {
    const record = state.parts[item.id]
    if (!record) {
      return {
        id: item.id,
        name: item.name,
        state: 'blind',
        since: now,
        bars: ' '.repeat(90),
      }
    }

    const isBlind = stale || record.blind !== undefined || record.state === 'waiting'
    const resolvedState: Shown['state'] = isBlind ? 'blind' : record.state === 'down' ? 'down' : 'up'
    const since = stale ? state.looked : (record.blind ?? record.since)
    const rollup = daysOf(item.id, record, effectiveHistory, now)

    return {
      id: item.id,
      name: item.name,
      state: resolvedState,
      since,
      ...rollup,
      ...(showAll && item.address ? { address: item.address } : {}),
    }
  })

  const cutoff = now - 14 * DAY
  const past = history.downs
    .filter((span) => visibleIds.has(span.part) && (span.to ?? now) > cutoff)
    .map((span) => ({
      id: span.part,
      from: span.from,
      ...(span.to !== undefined ? { to: span.to } : {}),
    }))
    .sort((a, b) => b.from - a.from)
    .slice(0, 20)

  return {
    is: 'watcher',
    looked: state.looked,
    ...(options.page ? { page: options.page } : {}),
    parts,
    past,
  }
}
