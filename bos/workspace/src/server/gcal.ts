// origin: siso build. Two-way Google Calendar sync per person: OAuth 2 PKCE via `@siso-blocks/connect`, sealed tokens,
// busy hours into `day` (`fed.gcal.*`, blocking bookings & rota), our dates into one dedicated calendar, strict anti-loop.
import {
  ConnectError,
  createGoogleCalendarClient,
  createOAuthBroker,
  createSyncRunner,
  googleCalendarOAuth,
  sealedStore,
  sha256Hex,
  type Bilingual,
  type ConnectStore,
  type OAuthEndpoints,
} from '@siso-blocks/connect'
import type { Box } from '../base/box.ts'
import { FED } from '../booking/feeds.ts'
import { DAY, dayAfter, dayIn, fromWall, rootOf, timesOf, zoneOf } from '../calendar/times.ts'
import type { Seal } from './seal.ts'
import type { Keep } from './sql.ts'
import type { Vault } from './vault.ts'

export interface GCalStatus {
  readonly available: boolean
  readonly connected: boolean
  readonly calendar?: string
  readonly paused?: boolean
  readonly error?: Bilingual
  readonly lastSyncAt?: number
}

export interface GCalDeps {
  readonly keep: Keep
  readonly seal: Seal
  readonly vault: Pick<Vault, 'get'>
  readonly box: Box
  readonly inTurn: <T>(run: () => Promise<T>) => Promise<T>
  readonly fetch?: typeof fetch
  readonly apiBase?: string
  readonly oauthEndpoints?: OAuthEndpoints
  readonly now?: () => number
}

interface OwnCal {
  readonly calendarId: string
  readonly summary: string
}

/** How far a person's calendars were read. Google keeps to the days it was asked for the first time, so once a week everything is read anew. */
interface Read { readonly whole: number; readonly tokens: Record<string, string> }

const AHEAD = 366 * DAY
const ANEW = 7 * DAY
const GCAL_FED = `${FED}gcal.`

function shortId(input: string): string {
  let a = 0xdeadbeef
  let z = 0x41c6ce57
  for (let i = 0; i < input.length; i += 1) {
    const ch = input.charCodeAt(i)
    a = Math.imul(a ^ ch, 2654435761)
    z = Math.imul(z ^ ch, 1597334677)
  }
  return `${(z >>> 0).toString(36)}${(a >>> 0).toString(36)}`
}

function keepAsConnectStore(keep: Pick<Keep, 'secrets'>): ConnectStore {
  return {
    get: (key) => keep.secrets.get(key),
    put: (key, value) => keep.secrets.put(key, value),
    take: (key) => keep.secrets.take(key),
    delete: async (key) => { await keep.secrets.take(key) },
  }
}

export function openGCal({ keep, seal, vault, box, inTurn, fetch: way = fetch, apiBase, oauthEndpoints, now: clock = Date.now }: GCalDeps) {
  const store = sealedStore(keepAsConnectStore(keep), seal, 'gcal/')
  const sync = createSyncRunner({ providerId: 'google-calendar', store, now: clock })
  const endpoints = oauthEndpoints ?? googleCalendarOAuth

  async function creds(): Promise<{ clientId: string; clientSecret?: string } | null> {
    const values = await vault.get('google-calendar')
    if (!values?.clientId) return null
    return { clientId: values.clientId, ...(values.clientSecret ? { clientSecret: values.clientSecret } : {}) }
  }

  async function brokerFor(origin: string) {
    const c = await creds()
    if (!c) return null
    return createOAuthBroker({
      providerId: 'google-calendar',
      endpoints,
      clientId: c.clientId,
      ...(c.clientSecret ? { clientSecret: c.clientSecret } : {}),
      redirectUri: `${origin.replace(/\/$/, '')}/api/gcal/callback`,
      store,
      fetch: way,
      now: clock,
    })
  }

  const calKey = (personId: string) => `cal/${personId}`
  const pushedKey = (personId: string) => `pushed/${personId}`
  const peopleKey = 'people'

  async function readPeople(): Promise<string[]> {
    const raw = await store.get(peopleKey)
    if (!raw) return []
    try { return JSON.parse(raw) as string[] } catch { return [] }
  }

  async function writePeople(ids: string[]): Promise<void> {
    await store.put(peopleKey, JSON.stringify([...new Set(ids)]))
  }

  async function readOwnCal(personId: string): Promise<OwnCal | null> {
    const raw = await store.get(calKey(personId))
    if (!raw) return null
    try { return JSON.parse(raw) as OwnCal } catch { return null }
  }

  async function readPushed(personId: string): Promise<Record<string, string>> {
    const raw = await store.get(pushedKey(personId))
    if (!raw) return {}
    try { return JSON.parse(raw) as Record<string, string> } catch { return {} }
  }

  /** Ensures we have exactly ONE dedicated calendar created for our workspace, never writing into primary or any other calendar. */
  async function ensureDedicatedCalendar(personId: string, client: ReturnType<typeof createGoogleCalendarClient>): Promise<OwnCal> {
    const existing = await readOwnCal(personId)
    if (existing) return existing
    const house = box.one('house', 'house')!
    const summary = house.name
    const created = await client.createCalendar(summary, box.one('person', personId)?.zone || zoneOf(box))
    const own: OwnCal = { calendarId: created.id, summary: created.summary }
    await store.put(calKey(personId), JSON.stringify(own))
    return own
  }

  const fedId = (personId: string, calendar: string, event = '') => `${GCAL_FED}${personId}.${shortId(calendar)}.${event && shortId(event)}`

  /** Their busy hours, from every calendar of their own but ours. In the book before the place it was read to is kept, so nothing is skipped. */
  async function readBusy(personId: string, client: ReturnType<typeof createGoogleCalendarClient>, own: OwnCal, cursor: string | null): Promise<string> {
    const now = clock(), zone = box.one('person', personId)?.zone || zoneOf(box)
    const timeMin = new Date(now - DAY).toISOString(), timeMax = new Date(now + AHEAD).toISOString()
    const had: Read = cursor ? (JSON.parse(cursor) as Read) : { whole: 0, tokens: {} }, anew = !had.tokens || now - had.whole > ANEW
    const tokens: Record<string, string> = {}, busy = new Map<string, { start: number; end: number } | null>(), readWhole = new Set<string>()
    // A calendar somebody shares with them is full of other people's hours, and one of public holidays keeps nobody busy.
    const theirs = (await client.listCalendars()).filter((one) => one.id !== own.calendarId && (one.primary || !one.accessRole || one.accessRole === 'owner'))
    for (const calendar of theirs) {
      let syncToken = anew ? null : had.tokens[calendar.id] ?? null, pageToken: string | null = null
      if (!syncToken) readWhole.add(calendar.id)
      for (let page = 0; page < 40; page += 1) {
        const got = await client.listEvents(calendar.id, { syncToken, pageToken, timeMin, timeMax })
        if (got.resetSyncToken) {
          if (!syncToken) throw new ConnectError('gcal_reset', ['Google Calendar returned an error. Try again shortly.', 'Google Calendar báo lỗi. Hãy thử lại sau ít phút.'])
          syncToken = pageToken = null
          readWhole.add(calendar.id)
          continue
        }
        for (const event of got.items) {
          // Never one of ours that found its way there: it would block the very hour it stands for. One of another house they work for does count.
          if (event.workspaceDay && box.one('day', rootOf(event.workspaceDay)[0])) continue
          const { startMs, endMs } = event, free = event.status === 'cancelled' || event.transparency === 'transparent' || event.declined
          const at = (ms: number) => (event.allDay ? fromWall(ms, zone) : ms)
          busy.set(fedId(personId, calendar.id, event.id), free || startMs === undefined || endMs === undefined || endMs <= startMs ? null : { start: at(startMs), end: at(endMs) })
        }
        if (got.nextSyncToken) tokens[calendar.id] = got.nextSyncToken
        pageToken = got.nextPageToken
        if (!pageToken) break
      }
    }

    const title = box.one('house', 'house')?.lang === 'vi' ? 'Bận' : 'Busy', still = theirs.filter((one) => !readWhole.has(one.id)).map((one) => fedId(personId, one.id))
    await inTurn(async () => {
      box.together(() => {
        // What was read from the start replaces what was there; what came since is laid over it. A calendar that is gone takes its hours with it.
        for (const one of box.all('day')) if (one.id.startsWith(`${GCAL_FED}${personId}.`) && !busy.has(one.id) && !still.some((from) => one.id.startsWith(from))) box.drop('day', one.id)
        for (const [id, hours] of busy) {
          const was = box.one('day', id)
          if (!hours) { if (was) box.drop('day', id) }
          else if (was?.start !== hours.start || was.end !== hours.end) box.put('day', { id, title, ...hours, people: [personId], tone: 'neutral', by: personId, private: true })
        }
      })
      if ((await box.settled()).state === 'refused') throw new Error('gcal: the workspace refused what was written')
    })
    return JSON.stringify({ whole: anew ? now : had.whole, tokens } satisfies Read)
  }

  /** Our dates into the one calendar that is ours there. Each is noted as it goes out, and has the same id every time, so one that is sent again is no second one. */
  async function sendOurs(personId: string, client: ReturnType<typeof createGoogleCalendarClient>, own: OwnCal): Promise<void> {
    const now = clock(), zone = zoneOf(box), pushed = await readPushed(personId), before = JSON.stringify(pushed)
    const ours = timesOf(box.all('day').filter((one) => one.people.includes(personId) && one.says?.[personId] !== 'no' && !one.id.startsWith(FED)), now - 30 * DAY, now + AHEAD, zone).slice(0, 500)
    const idThere = async (dayId: string) => (await sha256Hex(`${personId}/${dayId}`)).slice(0, 40)
    try {
      for (const one of ours) {
        const says = JSON.stringify([one.title, one.start, one.end, !!one.all, one.place ?? '', one.about ?? ''])
        if (pushed[one.id] === says) continue
        await client.upsertEvent(own.calendarId, {
          id: await idThere(one.id), summary: one.title, startMs: one.start, endMs: one.end, workspaceDay: one.id,
          ...(one.about ? { description: one.about } : {}), ...(one.place ? { location: one.place } : {}),
          ...(one.all ? { days: { from: dayIn(one.start, zone), until: dayAfter(dayIn(Math.max(one.start, one.end - 1), zone)) } } : {}),
        })
        pushed[one.id] = says
      }
      const still = new Set(ours.map((one) => one.id))
      for (const dayId of Object.keys(pushed)) if (!still.has(dayId)) { await client.deleteEvent(own.calendarId, await idThere(dayId)); delete pushed[dayId] }
    } catch (error) {
      // They threw our calendar away. The next round makes a new one and puts everything in it.
      if (error instanceof ConnectError && error.status === 404) { await store.delete(calKey(personId)); for (const id of Object.keys(pushed)) delete pushed[id] }
      throw error
    } finally {
      if (JSON.stringify(pushed) !== before) await store.put(pushedKey(personId), JSON.stringify(pushed))
    }
  }

  const rounds = new Map<string, Promise<GCalStatus>>()

  /** Both ways for one person. Asked twice at the same time it runs once. */
  function syncPerson(personId: string, origin = 'http://127.0.0.1'): Promise<GCalStatus> {
    const running = rounds.get(personId)
    if (running) return running
    const round = (async () => {
      const broker = await brokerFor(origin)
      if (!broker || !(await broker.status(personId)).connected) return status(personId, origin)
      const client = createGoogleCalendarClient({ getToken: () => broker.token(personId), apiBase, fetch: way })
      await sync.run(personId, async (cursor) => {
        const own = await ensureDedicatedCalendar(personId, client), nextCursor = await readBusy(personId, client, own, cursor)
        await sendOurs(personId, client, own)
        return { items: [], nextCursor }
      })
      return status(personId, origin)
    })().finally(() => { rounds.delete(personId) })
    rounds.set(personId, round)
    return round
  }

  async function status(personId: string, origin = 'http://127.0.0.1'): Promise<GCalStatus> {
    const broker = await brokerFor(origin)
    if (!broker) return { available: false, connected: false }
    const st = await broker.status(personId)
    const ownCal = await readOwnCal(personId)
    const syncState = await sync.state(personId)
    return {
      available: true,
      connected: st.connected,
      ...(ownCal ? { calendar: ownCal.summary } : {}),
      ...(syncState.paused ? { paused: true } : {}),
      ...(syncState.lastError ? { error: syncState.lastError } : {}),
      ...(syncState.lastOkAt ? { lastSyncAt: syncState.lastOkAt } : {}),
    }
  }

  return {
    status,

    async begin(personId: string, origin: string): Promise<{ url: string } | null> {
      const broker = await brokerFor(origin)
      if (!broker) return null
      const { url } = await broker.begin({ accountId: personId, meta: { origin } })
      return { url }
    },

    /** `as`: who is signed in where Google's answer came in. */
    async comeBack(code: string, state: string, origin: string, as: string): Promise<{ personId: string }> {
      const broker = await brokerFor(origin)
      if (!broker) throw new Error('Google Calendar is not configured on this server.')
      const { accountId } = await broker.comeBack({ code, state, as })
      const people = await readPeople()
      await writePeople([...people, accountId])
      await sync.resume(accountId, { resetCursor: true })
      // The first round may take a minute. Nobody waits for it at a blank page.
      void syncPerson(accountId, origin).catch((error) => { console.error(error) })
      return { personId: accountId }
    },

    syncPerson,

    async syncAll(origin = 'http://127.0.0.1'): Promise<number> {
      const people = await readPeople()
      let count = 0
      for (const personId of people) {
        if (box.one('person', personId)?.left) continue
        await syncPerson(personId, origin).catch((error) => { console.error(error) })
        count += 1
      }
      return count
    },

    async disconnect(personId: string, origin = 'http://127.0.0.1'): Promise<void> {
      const broker = await brokerFor(origin)
      if (broker) await broker.end(personId)
      await store.delete(calKey(personId))
      await store.delete(pushedKey(personId))
      await sync.clear(personId)
      const people = await readPeople()
      await writePeople(people.filter((id) => id !== personId))
      // Remove all Google Calendar busy blocks for this person.
      const prefix = `${GCAL_FED}${personId}.`
      await inTurn(async () => {
        box.together(() => {
          for (const day of box.all('day')) if (day.id.startsWith(prefix)) box.drop('day', day.id)
        })
        await box.settled()
      })
    },
  }
}

export type GCalDoor = ReturnType<typeof openGCal>
