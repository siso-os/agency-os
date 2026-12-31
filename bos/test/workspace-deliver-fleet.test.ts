// Real-server tests for the shop's own vehicles (deliver/): expiring papers & trip gate, multi-stop trips tied to parcels,
// odometer monotonicity & typo guard, full-to-full fuel consumption, and owner-approved fuel & repair costs.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import type { Carrier, Held, Order, Parcel, Person } from '../workspace/src/base/model.ts'
import type { FleetCost, FleetTrip, Vehicle } from '../workspace/src/deliver/kinds.ts'
import { activePapers, fuelConsumption, normPlate, paperStatus, vehicleOdometer } from '../workspace/src/deliver/fleet.ts'
import { dayKey } from '../workspace/src/fields/values.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'

const AT = 'http://shop.test'
const folders: string[] = []
const opened: Served[] = []
afterEach(async () => {
  for (const os of opened.splice(0)) await os.close().catch(() => {})
  for (const dir of folders.splice(0)) rmSync(dir, { recursive: true, force: true })
})

const person = (id: string, part: Partial<Person> = {}): Person => ({
  id, name: id, role: '', team: '', email: `${id}@shop.test`, access: 'member', ...part,
})

const today = dayKey(Date.now())
const offsetDay = (days: number) => dayKey(Date.now() + days * 86_400_000)

class Client {
  cookie = ''
  readonly os: Served
  constructor(os: Served) { this.os = os }
  async ask(method: string, path: string, body?: unknown): Promise<Response> {
    const res = await this.os.fetch(new Request(AT + path, {
      method,
      headers: {
        ...(method === 'GET' ? {} : { origin: AT }),
        ...(this.cookie ? { cookie: this.cookie } : {}),
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    }), '10.0.0.1')
    const set = res.headers.get('set-cookie')
    if (set) this.cookie = set.split(';')[0]!
    return res
  }
  async login(who: string) {
    const link = (await this.os.link(who)).split('/').at(-1)
    expect((await this.ask('POST', '/api/door', { link })).status).toBe(200)
  }
  async change(of: string, item: string, was: unknown, now: unknown) {
    return this.ask('POST', '/api/changes', {
      changes: [{ id: `chg-${Math.random().toString(36).slice(2)}`, of, item, was, now, by: 'whoever', at: Date.now() }],
    })
  }
}

async function startServer(seed: Partial<Held> = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'os-fleet-'))
  folders.push(dir)
  const base = bare({ name: 'Harbour Supply', currency: 'VND', lang: 'en' }, { id: 'ann', name: 'Ann' })
  const carriers: Carrier[] = [{ id: 'own', name: 'Shop Van', by: 'own', days: 1 }]
  const first = (): Held => ({
    ...base,
    house: base.house!.map((h) => ({
      ...h,
      payto: 'cash' as const,
      places: ['home', 'orders', 'deliver'],
      carriers,
    })),
    person: [
      ...base.person!,
      person('olga', { access: 'owner' }),
      person('bob'),
      person('dan'),
    ],
    ...seed,
  })
  const os = await serve({ keep: sqliteKeep(dir), first })
  opened.push(os)
  return os
}

const ORDERS: Order[] = [
  {
    id: 'ord-1', number: 'SO-7001', who: 'Customer One', place: '10 River St',
    lines: [{ id: 'l1', words: 'Dishwasher', count: 1, price: 4_000_000, tax: '0' }],
    currency: 'VND', state: 'confirmed', steps: [{ id: 's1', to: 'confirmed', by: 'ann', at: 1000 }], by: 'ann', at: 1000,
  },
  {
    id: 'ord-2', number: 'SO-7002', who: 'Customer Two', place: '22 Hill Rd',
    lines: [{ id: 'l2', words: 'Range Hood', count: 1, price: 3_000_000, tax: '0' }],
    currency: 'VND', state: 'confirmed', steps: [{ id: 's2', to: 'confirmed', by: 'ann', at: 1000 }], by: 'ann', at: 1000,
  },
]

const PARCELS: Parcel[] = [
  {
    id: 'prc-1', order: 'ord-1', number: 'SO-7001-1', carrier: 'own', driver: 'bob', state: 'made',
    steps: [{ id: 'st1', to: 'made', on: today, from: 'hand', by: 'ann', at: 1000 }],
    to: { name: 'Customer One', place: '10 River St' }, cod: 4_000_000, currency: 'VND', by: 'ann', at: 1000,
  },
  {
    id: 'prc-2', order: 'ord-2', number: 'SO-7002-1', carrier: 'own', driver: 'bob', state: 'made',
    steps: [{ id: 'st2', to: 'made', on: today, from: 'hand', by: 'ann', at: 1000 }],
    to: { name: 'Customer Two', place: '22 Hill Rd' }, cod: 3_000_000, currency: 'VND', by: 'ann', at: 1000,
  },
]

describe('own fleet (deliver/): expiring papers, multi-stop parcel trips, and approved fuel/repair costs', () => {
  it('enforces expiring papers on trip start (block vs warn), multi-stop parcel links, odometer monotonicity, and typo guard', async () => {
    const os = await startServer({ order: ORDERS, parcel: PARCELS })
    const ann = new Client(os), bob = new Client(os)
    await ann.login('ann')
    await bob.login('bob')

    // 1. Create vehicle with normalized plate; duplicate plate refused
    const van: Vehicle = {
      id: 'vh-1', plate: normPlate('29h-123.45 '), name: 'Delivery Van 1', kind: 'van', driver: 'bob', startKm: 45_000, state: 'active',
      papers: [
        { id: 'p-reg', kind: 'registration', expires: offsetDay(365), by: 'ann', at: 1000 },
        { id: 'p-ins', kind: 'inspection', expires: offsetDay(10), by: 'ann', at: 1000 }, // expiring soon
        // Missing insurance & missing driver licence!
      ],
      by: 'ann', at: 1000,
    }
    expect((await ann.change('vehicle', van.id, null, van)).status).toBe(200)
    expect((await ann.change('vehicle', 'vh-dup', null, { ...van, id: 'vh-dup' })).status).toBeGreaterThanOrEqual(400)

    expect(paperStatus(offsetDay(10), today)).toBe('expiring')
    expect(paperStatus(offsetDay(-1), today)).toBe('expired')
    expect(paperStatus(offsetDay(90), today)).toBe('valid')

    // 2. Plan multi-stop trip tied to both parcels; duplicate parcel on a second open trip is refused
    const trip: FleetTrip = {
      id: 'tr-1', number: 'TR-0001', vehicle: van.id, driver: 'bob', on: today, state: 'planned',
      stops: [
        { id: 'stop-1', seq: 1, parcel: 'prc-1', order: 'ord-1', name: 'Customer One', place: '10 River St', state: 'waiting' },
        { id: 'stop-2', seq: 2, parcel: 'prc-2', order: 'ord-2', name: 'Customer Two', place: '22 Hill Rd', state: 'waiting' },
      ],
      by: 'ann', at: 1000,
    }
    expect((await ann.change('fleetTrip', trip.id, null, trip)).status).toBe(200)

    const dupTrip: FleetTrip = {
      id: 'tr-dup', number: 'TR-0002', vehicle: van.id, driver: 'bob', on: today, state: 'planned',
      stops: [{ id: 'stop-d', seq: 1, parcel: 'prc-1', place: '10 River St', state: 'waiting' }],
      by: 'ann', at: 1000,
    }
    expect((await ann.change('fleetTrip', dupTrip.id, null, dupTrip)).status).toBeGreaterThanOrEqual(400)

    // 3. Starting trip is REFUSED while insurance & driver licence are missing (default block mode)
    const startAttempt: FleetTrip = { ...trip, state: 'running', kmStart: 45_000, startedAt: Date.now() }
    expect((await bob.change('fleetTrip', trip.id, trip, startAttempt)).status).toBeGreaterThanOrEqual(400)

    // 4. Add expired insurance + valid driver licence -> still refused in block mode
    const vanExpiredIns: Vehicle = {
      ...van,
      papers: [
        ...van.papers,
        { id: 'p-tnds-old', kind: 'insurance', expires: offsetDay(-2), by: 'ann', at: 2000 },
        { id: 'p-lic', kind: 'licence', driver: 'bob', expires: offsetDay(500), by: 'ann', at: 2000 },
      ],
    }
    expect((await ann.change('vehicle', van.id, van, vanExpiredIns)).status).toBe(200)
    expect((await bob.change('fleetTrip', trip.id, trip, startAttempt)).status).toBeGreaterThanOrEqual(400)

    // 5. Switch to 'warn' mode -> starts ONLY when warning is recorded
    const snap1 = (await (await ann.ask('GET', '/api/all')).json()) as { held: Held }
    const house1 = snap1.held.house![0]!
    expect((await ann.change('house', 'house', house1, { ...house1, fleet: { paperMode: 'warn' } })).status).toBe(200)
    // Without warning text -> refused
    expect((await bob.change('fleetTrip', trip.id, trip, startAttempt)).status).toBeGreaterThanOrEqual(400)
    // Renew insurance (append newer row) and restore block mode -> starts cleanly!
    const vanRenewed: Vehicle = {
      ...vanExpiredIns,
      papers: [...vanExpiredIns.papers, { id: 'p-tnds-new', kind: 'insurance', expires: offsetDay(200), by: 'ann', at: 3000 }],
    }
    expect(activePapers(vanRenewed.papers).find((p) => p.kind === 'insurance')?.id).toBe('p-tnds-new')
    expect((await ann.change('vehicle', van.id, vanExpiredIns, vanRenewed)).status).toBe(200)
    expect((await ann.change('house', 'house', { ...house1, fleet: { paperMode: 'warn' } }, { ...house1, fleet: { paperMode: 'block' } })).status).toBe(200)

    // 6. Odometer below startKm (44,999 < 45,000) is REFUSED
    expect((await bob.change('fleetTrip', trip.id, trip, { ...startAttempt, kmStart: 44_999 })).status).toBeGreaterThanOrEqual(400)
    // Valid start succeeds
    expect((await bob.change('fleetTrip', trip.id, trip, startAttempt)).status).toBe(200)

    // 7. Cannot put vehicle into service while a trip is running
    expect((await ann.change('vehicle', van.id, vanRenewed, { ...vanRenewed, state: 'service' })).status).toBeGreaterThanOrEqual(400)

    // 8. Cannot finish trip while stops are still waiting
    expect((await bob.change('fleetTrip', trip.id, startAttempt, { ...startAttempt, state: 'done', kmEnd: 45_180, endedAt: Date.now() })).status).toBeGreaterThanOrEqual(400)

    // 9. Mark both stops (1 delivered, 1 failed), test kmEnd guards, then finish cleanly
    const marked: FleetTrip = {
      ...startAttempt,
      stops: [
        { ...startAttempt.stops[0]!, state: 'delivered', doneAt: Date.now(), doneBy: 'bob' },
        { ...startAttempt.stops[1]!, state: 'failed', note: 'Customer away', doneAt: Date.now(), doneBy: 'bob' },
      ],
    }
    expect((await bob.change('fleetTrip', trip.id, startAttempt, marked)).status).toBe(200)
    // Backwards odometer refused; > 1000 km typo guard refused
    expect((await bob.change('fleetTrip', trip.id, marked, { ...marked, state: 'done', kmEnd: 44_900, endedAt: Date.now() })).status).toBeGreaterThanOrEqual(400)
    expect((await bob.change('fleetTrip', trip.id, marked, { ...marked, state: 'done', kmEnd: 46_001, endedAt: Date.now() })).status).toBeGreaterThanOrEqual(400)
    // Valid close succeeds and updates odometer
    const doneTrip: FleetTrip = { ...marked, state: 'done', kmEnd: 45_180, endedAt: Date.now() }
    expect((await bob.change('fleetTrip', trip.id, marked, doneTrip)).status).toBe(200)

    const snapFinal = (await (await ann.ask('GET', '/api/all')).json()) as { held: Held }
    expect(vehicleOdometer({
      one: (of, id) => (snapFinal.held[of] as { id: string }[] | undefined)?.find((x) => x.id === id) as never,
      all: (of) => (snapFinal.held[of] ?? []) as never,
    }, van.id)).toBe(45_180)
  })

  it('requires owner approval (never self-approval) on fuel and repair costs and calculates full-to-full L/100km', async () => {
    const os = await startServer()
    const ann = new Client(os), olga = new Client(os), bob = new Client(os), dan = new Client(os)
    await ann.login('ann')
    await olga.login('olga')
    await bob.login('bob')
    await dan.login('dan')

    const van: Vehicle = {
      id: 'vh-2', plate: '30A-555.00', name: 'Delivery Truck', kind: 'truck', driver: 'bob', startKm: 45_000, state: 'active', papers: [], by: 'ann', at: 1000,
    }
    expect((await ann.change('vehicle', van.id, null, van)).status).toBe(200)

    // Fuel without ml/km is refused
    const badFuel: FleetCost = { id: 'fc-bad', vehicle: van.id, kind: 'fuel', on: today, cents: 450_000, currency: 'VND', state: 'waiting', by: 'bob', at: Date.now() }
    expect((await bob.change('fleetCost', badFuel.id, null, badFuel)).status).toBeGreaterThanOrEqual(400)

    // Owner logs baseline full tank (owner may log directly as approved)
    const fill1: FleetCost = {
      id: 'fc-1', vehicle: van.id, kind: 'fuel', on: offsetDay(-1), cents: 1_000_000, currency: 'VND',
      ml: 45_000, km: 45_000, fullTank: true, state: 'approved', decided: { by: 'ann', at: Date.now(), yes: true }, by: 'ann', at: Date.now(),
    }
    expect((await ann.change('fleetCost', fill1.id, null, fill1)).status).toBe(200)

    // Driver CANNOT create an already-approved fuel cost
    const bobSelfApproved: FleetCost = {
      id: 'fc-2', vehicle: van.id, kind: 'fuel', on: today, cents: 450_000, currency: 'VND',
      ml: 20_000, km: 45_180, fullTank: true, state: 'approved', decided: { by: 'bob', at: Date.now(), yes: true }, by: 'bob', at: Date.now(),
    }
    expect((await bob.change('fleetCost', bobSelfApproved.id, null, bobSelfApproved)).status).toBeGreaterThanOrEqual(400)

    // Driver logs fuel cost in 'waiting' state
    const fill2: FleetCost = {
      id: 'fc-2', vehicle: van.id, kind: 'fuel', on: today, cents: 450_000, currency: 'VND',
      ml: 20_000, km: 45_180, fullTank: true, state: 'waiting', by: 'bob', at: Date.now(),
    }
    expect((await bob.change('fleetCost', fill2.id, null, fill2)).status).toBe(200)

    // Neither driver (creator) nor another non-owner staff can approve
    const approveByBob: FleetCost = { ...fill2, state: 'approved', decided: { by: 'bob', at: Date.now(), yes: true } }
    const approveByDan: FleetCost = { ...fill2, state: 'approved', decided: { by: 'dan', at: Date.now(), yes: true } }
    expect((await bob.change('fleetCost', fill2.id, fill2, approveByBob)).status).toBeGreaterThanOrEqual(400)
    expect((await dan.change('fleetCost', fill2.id, fill2, approveByDan)).status).toBeGreaterThanOrEqual(400)

    // Owner approves -> succeeds; once approved, immutable
    const approved2: FleetCost = { ...fill2, state: 'approved', decided: { by: 'ann', at: Date.now(), yes: true } }
    expect((await ann.change('fleetCost', fill2.id, fill2, approved2)).status).toBe(200)
    expect((await ann.change('fleetCost', fill2.id, approved2, { ...approved2, cents: 999_000 })).status).toBeGreaterThanOrEqual(400)

    // Repair cost logged by owner in 'waiting' cannot be self-approved; second owner declines with reason
    const repair: FleetCost = { id: 'fc-rep', vehicle: van.id, kind: 'repair', on: today, cents: 1_200_000, currency: 'VND', note: 'Brake pads', state: 'waiting', by: 'ann', at: Date.now() }
    expect((await ann.change('fleetCost', repair.id, null, repair)).status).toBe(200)
    expect((await ann.change('fleetCost', repair.id, repair, { ...repair, state: 'approved', decided: { by: 'ann', at: Date.now(), yes: true } })).status).toBeGreaterThanOrEqual(400)
    // Declining without reason refused; with reason succeeds
    expect((await olga.change('fleetCost', repair.id, repair, { ...repair, state: 'declined', decided: { by: 'olga', at: Date.now(), yes: false } })).status).toBeGreaterThanOrEqual(400)
    expect((await olga.change('fleetCost', repair.id, repair, { ...repair, state: 'declined', decided: { by: 'olga', at: Date.now(), yes: false, why: 'Duplicate quote' } })).status).toBe(200)

    // Full-to-full fuel consumption: 20 L over 180 km = 11.1 L/100km
    expect(fuelConsumption([fill1, approved2]).lPer100km).toBe(11.1)
    // Partials fold into next full tank: 35 L / 500 km = 7.0, 30 L / 400 km = 7.5, overall 65 L / 900 km = 7.2
    const partialCheck = fuelConsumption([
      { kind: 'fuel', state: 'approved', km: 1000, ml: 40_000, fullTank: true },
      { kind: 'fuel', state: 'approved', km: 1250, ml: 15_000, fullTank: false },
      { kind: 'fuel', state: 'approved', km: 1500, ml: 20_000, fullTank: true },
      { kind: 'fuel', state: 'approved', km: 1900, ml: 30_000, fullTank: true },
    ])
    expect(partialCheck.segments.map((s) => s.lPer100km)).toEqual([7, 7.5])
    expect(partialCheck.lPer100km).toBe(7.2)
  })
})
