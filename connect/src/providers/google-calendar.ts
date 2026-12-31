// origin: siso build. Google Calendar provider: OAuth 2 PKCE endpoints and two-way Calendar v3 API helpers.
import { classifyHttpStatus, httpConnectError, malformedBodyError, networkTimeoutError, readSafeJsonResponse } from '../http.ts'
import { ConnectError, type OAuthEndpoints, type ProviderSpec } from '../provider.ts'

export const GOOGLE_CALENDAR_API = 'https://www.googleapis.com/calendar/v3'

export const googleCalendarOAuth: OAuthEndpoints = {
  authorizeUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
  tokenUrl: 'https://oauth2.googleapis.com/token',
  revokeUrl: 'https://oauth2.googleapis.com/revoke',
  defaultScopes: [
    'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
    'https://www.googleapis.com/auth/calendar.calendars',
    'https://www.googleapis.com/auth/calendar.events',
  ],
  extraAuthorizeParams: {
    access_type: 'offline',
    prompt: 'consent',
  },
}

export const googleCalendarProvider: ProviderSpec = {
  id: 'google-calendar',
  name: 'Google Calendar',
  auth: 'oauth2',
  capabilities: ['calendar-read', 'calendar-write', 'sync'],
  oauth: googleCalendarOAuth,
  docsUrl: 'https://console.cloud.google.com/apis/credentials',
}

export interface GCalCalendar {
  readonly id: string
  readonly summary: string
  readonly primary?: boolean
  readonly accessRole?: string
}

export interface GCalEvent {
  readonly id: string
  readonly status: 'confirmed' | 'tentative' | 'cancelled'
  readonly summary?: string
  readonly startMs?: number
  readonly endMs?: number
  readonly allDay?: boolean
  readonly transparency?: 'opaque' | 'transparent'
  /** They said no to this invitation. */
  readonly declined?: true
  readonly workspaceOrigin?: string
  readonly workspaceDay?: string
}

export interface GCalListEventsResult {
  readonly items: readonly GCalEvent[]
  readonly nextSyncToken: string | null
  readonly nextPageToken: string | null
  readonly resetSyncToken?: boolean
}

export interface GCalWriteEvent {
  /** Ours to choose (Google takes a-v and 0-9), and always the same for the same date: writing it twice makes one event, not two. */
  readonly id: string
  readonly summary: string
  readonly description?: string
  readonly location?: string
  readonly startMs: number
  readonly endMs: number
  /** Whole days, as dates where they are lived: from the first to the day after the last. */
  readonly days?: { readonly from: string; readonly until: string }
  readonly workspaceDay: string
}

export interface GoogleCalendarClientOptions {
  readonly getToken: () => Promise<string>
  readonly apiBase?: string
  readonly fetch?: typeof fetch
}

function parseGCalTime(part: unknown): { ms?: number; allDay?: boolean } {
  if (!part || typeof part !== 'object') return {}
  const p = part as { dateTime?: unknown; date?: unknown }
  if (typeof p.dateTime === 'string') {
    const ms = Date.parse(p.dateTime)
    return Number.isFinite(ms) ? { ms, allDay: false } : {}
  }
  if (typeof p.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.date)) {
    const ms = Date.parse(`${p.date}T00:00:00Z`)
    return Number.isFinite(ms) ? { ms, allDay: true } : {}
  }
  return {}
}

/** Lightweight Web-Standard Google Calendar v3 client (`fetch` only, Node + Workers). */
export function createGoogleCalendarClient(options: GoogleCalendarClientOptions) {
  const base = (options.apiBase ?? GOOGLE_CALENDAR_API).replace(/\/$/, '')
  const way = options.fetch ?? fetch

  async function call(method: 'GET' | 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown, /** Answers that are no fault to whoever asks. */ fine: readonly number[] = []): Promise<{ status: number; data: Record<string, unknown> }> {
    const token = await options.getToken()
    let response: Response
    try {
      response = await way(`${base}${path}`, {
        method,
        headers: {
          authorization: `Bearer ${token}`,
          accept: 'application/json',
          ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
        redirect: 'manual',
        signal: AbortSignal.timeout(15_000),
      })
    } catch {
      throw networkTimeoutError('gcal_network', ['Could not reach Google Calendar right now.', 'Không kết nối được Google Calendar lúc này.'])
    }
    if (response.status === 204) return { status: 204, data: {} }
    const jsonRes = await readSafeJsonResponse(response, { maxBytes: 1_000_000, allowEmpty: method === 'DELETE' })
    if (!response.ok && response.status !== 410 && !fine.includes(response.status)) {
      const info = classifyHttpStatus(response.status, { retryAfterHeader: response.headers.get('retry-after') })
      const code = response.status === 401 ? 'gcal_auth' : response.status === 429 ? 'gcal_rate_limit' : `gcal_${info.errorClass}`
      const plain = response.status === 401
        ? (['Google Calendar needs you to sign in again.', 'Google Calendar cần bạn đăng nhập lại.'] as const)
        : response.status === 429
          ? (['Google Calendar asked us to slow down. We will retry automatically.', 'Google Calendar yêu cầu chậm lại. Hệ thống sẽ tự thử lại.'] as const)
          : info.plain
      throw httpConnectError('gcal', response.status, {
        code,
        plain,
        retryAfterHeader: response.headers.get('retry-after'),
      })
    }
    if (response.ok && !jsonRes.ok) {
      throw malformedBodyError('gcal', response.status)
    }
    return { status: response.status, data: jsonRes.ok ? jsonRes.data : {} }
  }

  return {
    async listCalendars(): Promise<GCalCalendar[]> {
      const { data } = await call('GET', '/users/me/calendarList?maxResults=250')
      const items = Array.isArray(data.items) ? data.items : []
      return items.flatMap((one): GCalCalendar[] => {
        if (!one || typeof one !== 'object') return []
        const c = one as Record<string, unknown>
        if (typeof c.id !== 'string') return []
        return [{
          id: c.id,
          summary: String(c.summary ?? c.id),
          ...(c.primary === true ? { primary: true } : {}),
          ...(typeof c.accessRole === 'string' ? { accessRole: c.accessRole } : {}),
        }]
      })
    },

    /** Creates one dedicated calendar for our workspace's events so we never touch the person's other calendars. */
    async createCalendar(summary: string, timeZone: string): Promise<GCalCalendar> {
      const { data } = await call('POST', '/calendars', { summary, timeZone })
      if (typeof data.id !== 'string') {
        throw new ConnectError('gcal_create_failed', ['Could not create your workspace calendar on Google.', 'Không tạo được lịch riêng cho không gian làm việc trên Google.'])
      }
      return { id: data.id, summary: String(data.summary ?? summary) }
    },

    /** Lists events incrementally via `syncToken`, or bounded by `timeMin`/`timeMax` on initial sync. */
    async listEvents(calendarId: string, params: { syncToken?: string | null; pageToken?: string | null; timeMin?: string; timeMax?: string }): Promise<GCalListEventsResult> {
      const qs = new URLSearchParams({ singleEvents: 'true', showDeleted: 'true', maxResults: '250' })
      if (params.syncToken) {
        qs.set('syncToken', params.syncToken)
      } else {
        if (params.timeMin) qs.set('timeMin', params.timeMin)
        if (params.timeMax) qs.set('timeMax', params.timeMax)
      }
      if (params.pageToken) qs.set('pageToken', params.pageToken)
      const { status, data } = await call('GET', `/calendars/${encodeURIComponent(calendarId)}/events?${qs.toString()}`)
      if (status === 410) {
        return { items: [], nextSyncToken: null, nextPageToken: null, resetSyncToken: true }
      }
      const rawItems = Array.isArray(data.items) ? data.items : []
      const items: GCalEvent[] = rawItems.flatMap((one): GCalEvent[] => {
        if (!one || typeof one !== 'object') return []
        const ev = one as Record<string, unknown>
        if (typeof ev.id !== 'string') return []
        const start = parseGCalTime(ev.start)
        const end = parseGCalTime(ev.end)
        const ext = ev.extendedProperties && typeof ev.extendedProperties === 'object'
          ? ((ev.extendedProperties as Record<string, unknown>).private as Record<string, unknown> | undefined)
          : undefined
        const evStatus = ev.status === 'cancelled' ? 'cancelled' : ev.status === 'tentative' ? 'tentative' : 'confirmed'
        return [{
          id: ev.id,
          status: evStatus,
          ...(typeof ev.summary === 'string' ? { summary: ev.summary } : {}),
          ...(start.ms !== undefined ? { startMs: start.ms } : {}),
          ...(end.ms !== undefined ? { endMs: end.ms } : {}),
          ...(start.allDay ? { allDay: true } : {}),
          transparency: ev.transparency === 'transparent' ? 'transparent' : 'opaque',
          ...(Array.isArray(ev.attendees) && (ev.attendees as Record<string, unknown>[]).some((who) => who?.self === true && who.responseStatus === 'declined') ? { declined: true as const } : {}),
          ...(typeof ext?.workspaceOrigin === 'string' ? { workspaceOrigin: ext.workspaceOrigin } : {}),
          ...(typeof ext?.workspaceDay === 'string' ? { workspaceDay: ext.workspaceDay } : {}),
        }]
      })
      return {
        items,
        nextSyncToken: typeof data.nextSyncToken === 'string' ? data.nextSyncToken : null,
        nextPageToken: typeof data.nextPageToken === 'string' ? data.nextPageToken : null,
      }
    },

    /** Writes or updates one of our events into our dedicated calendar, tagging it so inbound sync never loops it back. */
    async upsertEvent(calendarId: string, event: GCalWriteEvent): Promise<void> {
      const payload = {
        status: 'confirmed',
        summary: event.summary,
        // What was taken away here has to be said, or it stays there.
        description: event.description ?? '',
        location: event.location ?? '',
        start: event.days ? { date: event.days.from, dateTime: null } : { dateTime: new Date(event.startMs).toISOString(), date: null },
        end: event.days ? { date: event.days.until, dateTime: null } : { dateTime: new Date(event.endMs).toISOString(), date: null },
        extendedProperties: {
          private: { workspaceOrigin: 'business-os', workspaceDay: event.workspaceDay },
        },
      }
      const all = `/calendars/${encodeURIComponent(calendarId)}/events`, one = `${all}/${encodeURIComponent(event.id)}`
      // One that was thrown away there keeps its id: it is not made anew, it is brought back.
      if ((await call('PATCH', one, payload, [404])).status === 200) return
      if ((await call('POST', all, { id: event.id, ...payload }, [409])).status === 409) await call('PATCH', one, payload)
    },

    async deleteEvent(calendarId: string, eventId: string): Promise<void> {
      await call('DELETE', `/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`, undefined, [404])
    },
  }
}
