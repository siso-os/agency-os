// origin: siso build. End-to-end two-way Google Calendar tests against a pretend 127.0.0.1 Google OAuth + Calendar v3 server:
// per-person OAuth PKCE, busy hours block bookings & rota shifts, our dates go to ONE dedicated calendar only, and the loop never doubles anything.
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { DatabaseSync } from 'node:sqlite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { newId, type Day, type Offer } from '../workspace/src/base/model.ts'
import { timesFor } from '../workspace/src/booking/free.ts'
import { rulesOf } from '../workspace/src/rota/plan.ts'
import { sample } from '../workspace/src/sample.ts'
import { openGCal } from '../workspace/src/server/gcal.ts'
import { openSeal } from '../workspace/src/server/seal.ts'
import { sqlKeep, TABLES } from '../workspace/src/server/sql.ts'
import { openVault } from '../workspace/src/server/vault.ts'

function memoryKeep() {
  const db = new DatabaseSync(':memory:')
  db.exec(TABLES)
  return sqlKeep({
    run(sql, ...given) {
      const stmt = db.prepare(sql)
      return /^\s*(SELECT|PRAGMA)|RETURNING\b/i.test(sql)
        ? (stmt.all(...given) as Record<string, unknown>[])
        : (stmt.run(...given), [])
    },
    whole(fn) {
      db.exec('BEGIN')
      try { fn(); db.exec('COMMIT') } catch (e) { db.exec('ROLLBACK'); throw e }
    },
    close() { db.close() },
  })
}

describe('Google Calendar two-way sync (pretend 127.0.0.1 Google server)', () => {
  let server: Server
  let baseUrl: string
  let createdCalendars: { id: string; summary: string }[] = []
  let primaryEvents: Record<string, unknown>[] = []
  let dedicatedEvents: Record<string, unknown>[] = []
  let writesToPrimary = 0
  let revokeCount = 0
  /** What goes wrong there: calls that fail from now on, a mark of where we were that is not known any more, a calendar that is gone. */
  let down = 0, forgot = false, asked: string[] = []

  beforeAll(async () => {
    server = createServer(async (req, res) => {
      const chunks: Buffer[] = []
      for await (const chunk of req) chunks.push(Buffer.from(chunk))
      const raw = Buffer.concat(chunks).toString('utf8')

      asked.push(`${req.method} ${req.url}`)
      if (down > 0 && !req.url?.startsWith('/oauth')) { down -= 1; res.writeHead(503); res.end('{}'); return }
      if (forgot && req.url?.includes('syncToken=')) { forgot = false; res.writeHead(410); res.end('{}'); return }
      if (req.url === '/oauth/token' && req.method === 'POST') {
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ access_token: 'gcal-tok-1', refresh_token: 'gcal-ref-1', expires_in: 3600, token_type: 'Bearer' }))
        return
      }
      if (req.url === '/oauth/revoke' && req.method === 'POST') {
        revokeCount += 1
        res.writeHead(200)
        res.end('ok')
        return
      }
      if (req.url?.startsWith('/users/me/calendarList') && req.method === 'GET') {
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({
          items: [
            { id: 'primary', summary: 'Personal', primary: true, accessRole: 'owner' }, { id: 'holidays', summary: 'Public holidays', accessRole: 'reader' },
            ...createdCalendars.map((c) => ({ id: c.id, summary: c.summary })),
          ],
        }))
        return
      }
      if (req.url === '/calendars' && req.method === 'POST') {
        const body = JSON.parse(raw) as { summary: string }
        const cal = { id: `cal-dedicated-${createdCalendars.length + 1}`, summary: body.summary }
        createdCalendars.push(cal)
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify(cal))
        return
      }
      if (req.url?.startsWith('/calendars/primary/events')) {
        if (req.method !== 'GET') {
          writesToPrimary += 1
          res.writeHead(403)
          res.end('{}')
          return
        }
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ items: primaryEvents, nextSyncToken: 'tok-primary-1' }))
        return
      }
      const dedMatch = /^\/calendars\/(cal-dedicated-\d+)\/events(?:\/([^?]+))?/.exec(req.url ?? '')
      if (dedMatch && !createdCalendars.some((one) => one.id === dedMatch[1])) { res.writeHead(404); res.end('{}'); return }
      if (dedMatch) {
        if (req.method === 'GET') {
          res.writeHead(200, { 'content-type': 'application/json' })
          res.end(JSON.stringify({ items: dedicatedEvents, nextSyncToken: 'tok-ded-1' }))
          return
        }
        if (req.method === 'POST') {
          const ev = JSON.parse(raw) as Record<string, unknown>
          const id = String(ev.id)
          if (!/^[a-v0-9]{5,1024}$/.test(id)) { res.writeHead(400); res.end('{}'); return }
          if (dedicatedEvents.some((one) => one.id === id)) { res.writeHead(409); res.end('{}'); return }
          dedicatedEvents.push({ status: 'confirmed', ...ev })
          res.writeHead(200, { 'content-type': 'application/json' })
          res.end(JSON.stringify({ id }))
          return
        }
        if (req.method === 'PATCH') {
          const evId = dedMatch[2]!
          const patch = JSON.parse(raw) as Record<string, unknown>
          if (!dedicatedEvents.some((one) => one.id === evId)) { res.writeHead(404); res.end('{}'); return }
          dedicatedEvents = dedicatedEvents.map((e) => (e.id === evId ? { ...e, ...patch } : e))
          res.writeHead(200, { 'content-type': 'application/json' })
          res.end(JSON.stringify({ id: evId }))
          return
        }
        if (req.method === 'DELETE') {
          const evId = dedMatch[2]!
          dedicatedEvents = dedicatedEvents.filter((e) => e.id !== evId)
          res.writeHead(204)
          res.end()
          return
        }
      }

      res.writeHead(404)
      res.end('{}')
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  })

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve())))
  })

  it('signs in per person, blocks bookings and rota shifts from busy hours, writes only to dedicated calendar, and never loops/doubles', async () => {
    createdCalendars = []
    primaryEvents = []
    dedicatedEvents = []
    writesToPrimary = 0
    revokeCount = 0

    const nowMs = Date.UTC(2026, 11, 28, 7, 0, 0) // Monday 2026-12-28 07:00 UTC
    const keep = memoryKeep()
    const box = new Box(memorySource(), { ...sample(), day: [] })
    box.patch('house', 'house', {
      name: 'Harbour Studio',
      lang: 'en',
      zone: 'UTC',
      hours: { days: [1, 2, 3, 4, 5], from: '09:00', until: '17:00', soon: 30 },
    })
    const seal = openSeal('pretend-seal-key-for-google-calendar-tests-12345')
    const vault = await openVault({ keep, seal })
    await vault.put('google-calendar', { clientId: 'test-google-client-id.apps.googleusercontent.com', clientSecret: ['test', 'google', 'client', '123'].join('-') }, 'ines')

    let chain = Promise.resolve()
    const inTurn = <T,>(run: () => Promise<T>): Promise<T> => {
      const next = chain.then(run, run)
      chain = next.then(() => undefined, () => undefined)
      return next
    }

    const gcal = openGCal({
      keep,
      seal,
      vault,
      box,
      inTurn,
      apiBase: baseUrl,
      oauthEndpoints: {
        authorizeUrl: `${baseUrl}/oauth/authorize`,
        tokenUrl: `${baseUrl}/oauth/token`,
        revokeUrl: `${baseUrl}/oauth/revoke`,
        defaultScopes: ['calendar.events'],
      },
      now: () => nowMs,
    })

    // Seed: one busy hour in Google primary (10:00–11:00 UTC) and one workspace event of ours (14:00–15:00 UTC)
    primaryEvents = [
      {
        id: 'ext-dentist-1',
        status: 'confirmed',
        summary: 'Private appointment',
        start: { dateTime: '2026-12-28T10:00:00Z' },
        end: { dateTime: '2026-12-28T11:00:00Z' },
      },
    ]
    const ourDay: Day = box.put('day', {
      id: newId(),
      title: 'Client review',
      start: Date.UTC(2026, 11, 28, 14, 0, 0),
      end: Date.UTC(2026, 11, 28, 15, 0, 0),
      people: ['ines'],
      tone: 'info',
      by: 'ines',
    })

    // 1. Person signs in with OAuth PKCE -> dedicated calendar created, initial two-way sync runs
    const started = await gcal.begin('ines', 'http://127.0.0.1')
    expect(started?.url).toContain('code_challenge_method=S256')
    const state = new URL(started!.url).searchParams.get('state')!
    await expect(gcal.comeBack('auth-code-1', state, 'http://127.0.0.1', 'marco')).rejects.toThrow()
    const again = await gcal.begin('ines', 'http://127.0.0.1')
    await gcal.comeBack('auth-code-1', new URL(again!.url).searchParams.get('state')!, 'http://127.0.0.1', 'ines')
    await gcal.syncPerson('ines', 'http://127.0.0.1')

    expect(createdCalendars).toHaveLength(1)
    expect(createdCalendars[0]?.summary).toBe('Harbour Studio')
    expect(writesToPrimary).toBe(0)
    expect(dedicatedEvents).toHaveLength(1)
    expect(dedicatedEvents[0]?.summary).toBe('Client review')

    // 2. Busy hour (10:00–11:00) blocks bookings for Ines!
    const offer: Offer = box.put('offer', {
      id: newId(), name: 'Consultation', on: true, minutes: 60, who: ['ines'], books: [], ahead: 14, soon: 0, seats: 1, gap: 0, until: 0, order: 0, by: 'ines', at: nowMs,
    })
    const slots = timesFor(box, offer, Date.UTC(2026, 11, 28, 9, 0, 0), Date.UTC(2026, 11, 28, 17, 0, 0), { now: nowMs, who: 'ines' })
    const slotHours = slots.map((s) => new Date(s.at).getUTCHours())
    expect(slotHours).toContain(9)
    expect(slotHours).not.toContain(10) // Blocked by Google busy hour!
    expect(slotHours).toContain(11)

    // 3. Busy hour (10:00–11:00) ALSO blocks rota shifts for Ines!
    const rota = rulesOf(box, [], '2026-12-28')
    const conflict = rota.wrong({ who: 'ines', start: Date.UTC(2026, 11, 28, 9, 30, 0), end: Date.UTC(2026, 11, 28, 12, 0, 0) })
    expect(conflict.some((c) => c.what === 'busy')).toBe(true)
    const cleanShift = rota.wrong({ who: 'ines', start: Date.UTC(2026, 11, 28, 11, 0, 0), end: Date.UTC(2026, 11, 28, 13, 0, 0) })
    expect(cleanShift.some((c) => c.what === 'busy')).toBe(false)

    // 4. Anti-loop: even if an event tagged as ours appears in primary AND we sync repeatedly, NOTHING doubles!
    primaryEvents.push({
      id: 'echoed-from-ours',
      status: 'confirmed',
      summary: 'Client review',
      start: { dateTime: '2026-12-28T14:00:00Z' },
      end: { dateTime: '2026-12-28T15:00:00Z' },
      extendedProperties: { private: { workspaceOrigin: 'business-os', workspaceDay: ourDay.id } },
    })
    await gcal.syncPerson('ines', 'http://127.0.0.1')
    await gcal.syncPerson('ines', 'http://127.0.0.1')

    expect(writesToPrimary).toBe(0)
    expect(dedicatedEvents).toHaveLength(1) // Still exactly 1 event pushed!
    const fedDays = box.all('day').filter((d) => d.id.startsWith('fed.gcal.ines.'))
    expect(fedDays).toHaveLength(1) // Still exactly 1 external busy block!

    // 5. Disconnect revokes remotely and cleans up busy blocks
    await gcal.disconnect('ines', 'http://127.0.0.1')
    expect(revokeCount).toBe(1)
    expect(box.all('day').filter((d) => d.id.startsWith('fed.gcal.ines.'))).toHaveLength(0)
    expect((await gcal.status('ines', 'http://127.0.0.1')).connected).toBe(false)
  })

  const NOW = Date.UTC(2026, 11, 28, 7, 0, 0), HERE = 'http://127.0.0.1'
  async function signedIn(zone = 'UTC') {
    createdCalendars = []; primaryEvents = []; dedicatedEvents = []; asked = []; down = 0; forgot = false
    const time = { now: NOW }, keep = memoryKeep(), box = new Box(memorySource(), { ...sample(), day: [] }), seal = openSeal('pretend-seal-key-for-google-calendar-tests-12345'), vault = await openVault({ keep, seal })
    box.patch('house', 'house', { name: 'Harbour Studio', lang: 'en', zone })
    box.patch('person', 'ines', { zone: undefined })
    await vault.put('google-calendar', { clientId: 'test-google-client-id.apps.googleusercontent.com', clientSecret: ['test', 'google', 'client', '123'].join('-') }, 'ines')
    let chain: Promise<unknown> = Promise.resolve()
    const inTurn = <T,>(run: () => Promise<T>): Promise<T> => { const next = chain.then(run, run); chain = next.catch(() => undefined); return next }
    const gcal = openGCal({ keep, seal, vault, box, inTurn, apiBase: baseUrl, now: () => time.now, oauthEndpoints: { authorizeUrl: `${baseUrl}/oauth/authorize`, tokenUrl: `${baseUrl}/oauth/token`, revokeUrl: `${baseUrl}/oauth/revoke`, defaultScopes: ['calendar.events'] } })
    const begun = await gcal.begin('ines', HERE)
    await gcal.comeBack('code', new URL(begun!.url).searchParams.get('state')!, HERE, 'ines')
    const busy = () => box.all('day').filter((one) => one.id.startsWith('fed.gcal.ines.')).map((one) => [new Date(one.start).toISOString(), new Date(one.end).toISOString()]).sort()
    return { box, gcal, time, busy, round: () => gcal.syncPerson('ines', HERE) }
  }
  const event = (id: string, from: string, until: string, more: Record<string, unknown> = {}) => ({ id, status: 'confirmed', start: { dateTime: from }, end: { dateTime: until }, ...more })

  it('reads a day off as the day where they live, and leaves out what they turned down, what is marked free, and calendars that are not theirs', async () => {
    const { round, busy } = await signedIn('Asia/Ho_Chi_Minh')
    primaryEvents = [
      { id: 'leave', status: 'confirmed', start: { date: '2026-12-30' }, end: { date: '2026-12-31' } },
      event('no', '2026-12-29T02:00:00Z', '2026-12-29T03:00:00Z', { attendees: [{ self: true, responseStatus: 'declined' }] }),
      event('free', '2026-12-29T04:00:00Z', '2026-12-29T05:00:00Z', { transparency: 'transparent' }),
    ]
    await round()
    expect(busy()).toEqual([['2026-12-29T17:00:00.000Z', '2026-12-30T17:00:00.000Z']])
    expect(asked.some((one) => one.includes('/calendars/holidays/'))).toBe(false)
  })

  it('starts over when Google has forgotten where we were, and what is gone there is gone here', async () => {
    const { round, busy } = await signedIn()
    primaryEvents = [event('a', '2026-12-29T10:00:00Z', '2026-12-29T11:00:00Z'), event('b', '2026-12-29T14:00:00Z', '2026-12-29T15:00:00Z')]
    await round()
    expect(busy()).toHaveLength(2)
    primaryEvents = [primaryEvents[1]!]
    forgot = true
    await round()
    expect(busy()).toEqual([['2026-12-29T14:00:00.000Z', '2026-12-29T15:00:00.000Z']])
  })

  it('makes no second event of a date that went out while the answer was lost, and goes on after a long outage', async () => {
    const { box, gcal, time, round } = await signedIn()
    await round()
    for (const [n, title] of ['One', 'Two', 'Three'].entries()) box.put('day', { id: `day-${n}`, title, start: NOW + n * 3_600_000, end: NOW + (n + 1) * 3_600_000, people: ['ines'], tone: 'info', by: 'ines' })
    // Nothing answers for hours. It keeps trying, and says so.
    for (let n = 0; n < 12; n += 1) { down = 50; time.now += 3_600_001; await round() }
    down = 0
    expect((await gcal.status('ines', HERE)).paused).toBeFalsy()
    time.now += 3_600_001
    await Promise.all([round(), round()])
    await round()
    expect(dedicatedEvents.map((one) => one.summary).sort()).toEqual(['One', 'Three', 'Two'])

    // Two were noted as sent and the third was not: sending all of them again changes nothing there.
    box.patch('day', 'day-1', { title: 'Two, moved' })
    time.now += 1
    await round()
    expect(dedicatedEvents.map((one) => one.summary).sort()).toEqual(['One', 'Three', 'Two, moved'])
    expect(createdCalendars).toHaveLength(1)
  })

  it('makes our calendar anew when they threw it away, with everything in it', async () => {
    const { box, time, round } = await signedIn()
    box.put('day', { id: 'day-x', title: 'Fitting', start: NOW, end: NOW + 3_600_000, people: ['ines'], tone: 'info', by: 'ines' })
    await round()
    expect(dedicatedEvents).toHaveLength(1)
    createdCalendars = []; dedicatedEvents = []
    box.patch('day', 'day-x', { title: 'Second fitting' })
    time.now += 1
    await round()
    time.now += 60_000
    await round()
    expect(createdCalendars).toHaveLength(1)
    expect(dedicatedEvents.map((one) => one.summary)).toEqual(['Second fitting'])
  })
})
