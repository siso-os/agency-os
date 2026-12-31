// The shop's own vehicles against the real server: what a no says, who opens a receipt, a trip that was driven already, and what a writer may take back.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import type { Change, Held, Kept, Kind } from '../workspace/src/base/model.ts'
import type { FleetCost, FleetTrip, Vehicle } from '../workspace/src/deliver/kinds.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { PEOPLE, cost, inDays, today, trip, van } from './workspace-deliver-fleet-kit.ts'

const AT = 'http://shop.test', folders: string[] = [], opened: Served[] = []
afterEach(async () => { for (const os of opened.splice(0)) await os.close().catch(() => {}); for (const dir of folders.splice(0)) rmSync(dir, { recursive: true, force: true }) })

class Client {
  cookie = ''; readonly os: Served
  constructor(os: Served) { this.os = os }
  async ask(method: string, path: string, body?: BodyInit, type = 'application/json'): Promise<Response> {
    const res = await this.os.fetch(new Request(AT + path, { method, headers: { ...(method === 'GET' ? {} : { origin: AT }), ...(this.cookie ? { cookie: this.cookie } : {}), ...(body === undefined ? {} : { 'content-type': type }) }, ...(body === undefined ? {} : { body }) }), '10.0.0.1')
    const set = res.headers.get('set-cookie'); if (set) this.cookie = set.split(';')[0]!
    return res
  }
  async login(who: string) { const link = (await this.os.link(who)).split('/').at(-1); expect((await this.ask('POST', '/api/door', JSON.stringify({ link }))).status).toBe(200); return this }
  /** One step of several edits. Gives what the server said of it, or nothing when it took it. */
  async step(...edits: [of: Kind, id: string, was: unknown, now: unknown][]): Promise<string | undefined> {
    const changes = edits.map(([of, item, was, now]) => ({ id: `c-${Math.random().toString(36).slice(2)}`, of, item, was, now, by: 'whoever', at: Date.now() }) as unknown as Change)
    const res = await this.ask('POST', '/api/changes', JSON.stringify({ changes })), body = await res.json().catch(() => ({})) as Record<string, unknown>
    return res.status === 200 ? undefined : String(body.error ?? body.why ?? body.message ?? JSON.stringify(body))
  }
  async held() { return ((await (await this.ask('GET', '/api/all')).json()) as { held: Held }).held }
}
async function shop(seed: Partial<Held> = {}, lang: 'en' | 'vi' = 'en') {
  const dir = mkdtempSync(join(tmpdir(), 'os-fleet-')); folders.push(dir)
  const base = bare({ name: 'Harbour Supply', currency: 'GBP', lang }, { id: 'ann', name: 'Ann Reed' })
  const os = await serve({ keep: sqliteKeep(dir), first: () => ({ ...base, house: base.house!.map((one) => ({ ...one, places: ['home', 'orders', 'deliver'] })), person: PEOPLE, vehicle: [van()], ...seed }) as Held })
  opened.push(os)
  const as = (who: string) => new Client(os).login(who)
  return { ann: await as('ann'), olga: await as('olga'), bob: await as('bob'), dan: await as('dan') }
}

describe('the fleet: what the server says and takes', () => {
  it('says in plain words what is wrong and what to do', async () => {
    const { ann, bob } = await shop({ vehicle: [van(), van({ id: 'bare', plate: '30A-1', name: 'Old truck', kind: 'truck', driver: 'dan', papers: [] })] })
    // a cost
    expect(await bob.step(['fleetCost', 'c1', null, cost({ id: 'c1', kind: 'fuel', km: 45_100 })])).toBe('Write how many litres went in.')
    expect(await bob.step(['fleetCost', 'c1', null, cost({ id: 'c1', kind: 'fuel', ml: 20_000, km: 100 })])).toBe('Write what the clock said at the pump: 45,000 km or more.')
    expect(await bob.step(['fleetCost', 'c1', null, cost({ id: 'c1', cents: 0 })])).toBe('Write the amount that was paid.')
    expect(await bob.step(['fleetCost', 'c1', null, cost({ id: 'c1', on: inDays(2) })])).toBe('That day is still to come. Choose the day it was paid.')
    // a vehicle
    expect(await ann.step(['vehicle', 'v2', null, van({ id: 'v2', papers: [], at: 2 })])).toBe('There is a vehicle with the plate 29H-123.45 already. Open that one instead.')
    // a trip
    const old = trip({ id: 't0', vehicle: 'bare', driver: 'dan', by: 'ann' })
    expect(await ann.step(['fleetTrip', 't0', null, old])).toBeUndefined()
    expect(await ann.step(['fleetTrip', 't0', old, { ...old, state: 'running', kmStart: 45_000 }])).toBe('This trip cannot start yet. Papers to put right: Registration (not written down yet), Inspection (not written down yet), Insurance (not written down yet), Driving licence (not written down yet).')
    const plan = trip({ stops: [{ id: 's1', seq: 1, place: '4 Mill Lane', state: 'waiting' }] })
    expect(await bob.step(['fleetTrip', 'trip', null, plan])).toBeUndefined()
    expect(await bob.step(['fleetTrip', 'trip', plan, { ...plan, state: 'running', kmStart: 44_000 }])).toBe('The clock of this vehicle stood at 45,000 km already. Look at it again.')
    const road: FleetTrip = { ...plan, state: 'running', kmStart: 45_010, startedAt: 2 }
    expect(await bob.step(['fleetTrip', 'trip', plan, road])).toBeUndefined()
    expect(await bob.step(['fleetTrip', 'trip', road, { ...road, state: 'done', kmEnd: 45_050 }])).toBe('Stops with no answer yet: 1. Say of each whether it was delivered.')
    const told: FleetTrip = { ...road, stops: [{ ...road.stops[0]!, state: 'delivered' }] }
    expect(await bob.step(['fleetTrip', 'trip', road, told])).toBeUndefined()
    expect(await bob.step(['fleetTrip', 'trip', told, { ...told, state: 'done', kmEnd: 45_000 }])).toBe('The clock said 45,010 km when you left, so it cannot say less now.')
    expect(await bob.step(['fleetTrip', 'trip', told, { ...told, state: 'done', kmEnd: 47_000 }])).toBe('That is more than 1,000 km in one trip. Look at the clock again. An owner can raise the limit in the fleet rules.')
  })
  it('says it in Vietnamese in a Vietnamese house', async () => {
    const { bob } = await shop({}, 'vi')
    expect(await bob.step(['fleetCost', 'c1', null, cost({ id: 'c1', kind: 'fuel', km: 45_100 })])).toBe('Hãy ghi số lít đã đổ.')
  })
  it('takes a trip that was driven already as one step, and none of it when one part is wrong', async () => {
    const { ann, bob } = await shop(), plan = trip(), road: FleetTrip = { ...plan, state: 'running', kmStart: 45_010, startedAt: 2 }, done: FleetTrip = { ...road, state: 'done', kmEnd: 45_060, endedAt: 3 }
    expect(await bob.step(['fleetTrip', 'trip', null, plan], ['fleetTrip', 'trip', plan, road], ['fleetTrip', 'trip', road, { ...done, kmEnd: 45_000 }])).toMatch(/^The clock said 45,010 km/)
    expect((await ann.held()).fleetTrip ?? []).toHaveLength(0)
    expect(await bob.step(['fleetTrip', 'trip', null, plan], ['fleetTrip', 'trip', plan, road], ['fleetTrip', 'trip', road, done])).toBeUndefined()
    expect((await ann.held()).fleetTrip).toMatchObject([{ state: 'done', kmStart: 45_010, kmEnd: 45_060 }])
  })
  it('takes a trip that was driven without its papers, with what was missing in it, and still lets none leave without them', async () => {
    const { ann, bob } = await shop({ vehicle: [van({ papers: [] })] }), plan = trip(), done: FleetTrip = { ...plan, state: 'done', kmStart: 45_010, kmEnd: 45_060, startedAt: 2, endedAt: 2 }
    expect(await bob.step(['fleetTrip', 'trip', null, plan], ['fleetTrip', 'trip', plan, { ...plan, state: 'running', kmStart: 45_010, startedAt: 2, warning: 'I know' }])).toMatch(/^This trip cannot start yet\. Papers to put right: Registration/)
    expect(await bob.step(['fleetTrip', 'trip', null, plan], ['fleetTrip', 'trip', plan, done])).toMatch(/^Papers to put right: Registration/)
    expect(await bob.step(['fleetTrip', 'trip', null, plan], ['fleetTrip', 'trip', plan, { ...done, warning: 'Registration', kmEnd: 45_000 }])).toMatch(/^The clock said 45,010 km/)
    expect((await ann.held()).fleetTrip ?? []).toHaveLength(0)
    expect(await bob.step(['fleetTrip', 'trip', null, plan], ['fleetTrip', 'trip', plan, { ...done, warning: 'Registration' }])).toBeUndefined()
    expect((await ann.held()).fleetTrip).toMatchObject([{ state: 'done', kmEnd: 45_060, warning: 'Registration' }])
  })
  it('takes a trip that was driven while its driver is out with another vehicle, and still sends nobody out twice', async () => {
    const out = trip({ id: 'out', number: 'TR-0009', vehicle: 'truck', state: 'running', kmStart: 88_000, startedAt: 1 }), licence = van().papers.filter((one) => one.kind === 'licence')
    const { ann, bob } = await shop({ vehicle: [van(), van({ id: 'truck', plate: '51C-777.10', kind: 'truck', startKm: 88_000, papers: licence })], fleetTrip: [out] }), plan = trip()
    expect(await bob.step(['fleetTrip', 'trip', null, plan], ['fleetTrip', 'trip', plan, { ...plan, state: 'running', kmStart: 45_010, startedAt: 2 }])).toMatch(/^This driver is on another trip now/)
    expect(await bob.step(['fleetTrip', 'trip', null, plan], ['fleetTrip', 'trip', plan, { ...plan, state: 'done', kmStart: 45_010, kmEnd: 45_060, startedAt: 2, endedAt: 2 }])).toBeUndefined()
    expect((await ann.held()).fleetTrip).toHaveLength(2)
  })
  it('never carries one parcel twice in a trip', async () => {
    const parcel = { id: 'par', order: 'ord', number: 'SO-1-1', carrier: 'own', state: 'made', steps: [{ id: 'a', to: 'made', on: today, from: 'hand', by: 'ann', at: 1 }], to: { name: 'Ada', place: '4 Mill Lane' }, cod: 0, currency: 'GBP', by: 'ann', at: 1 }
    const order = { id: 'ord', number: 'SO-1', who: 'Ada', place: '4 Mill Lane', lines: [{ id: 'l1', words: 'Mug', count: 1, price: 1200, tax: '0' }], currency: 'GBP', state: 'confirmed', steps: [{ id: 's1', to: 'confirmed', by: 'ann', at: 1 }], by: 'ann', at: 1 }
    const { bob } = await shop({ parcel: [parcel], order: [order] } as unknown as Partial<Held>), stop = (id: string, seq: number) => ({ id, seq, parcel: 'par', place: '4 Mill Lane', state: 'waiting' as const })
    expect(await bob.step(['fleetTrip', 'trip', null, trip({ stops: [stop('a', 1), stop('b', 2)] })])).toBe('SO-1-1 is in this trip twice. Take one out.')
  })
  it('opens a receipt for whoever answers the cost, and for nobody it is no business of', async () => {
    const { ann, bob, dan } = await shop(), png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3, 4])
    expect((await bob.ask('PUT', '/api/files/slip1', png, 'image/png')).status).toBeLessThan(300)
    const file = { id: 'slip1', name: 'receipt.png', folder: null, type: 'image/png', size: png.length, by: 'bob', at: 2, of: 'fleetCost/c1' } as Kept, one = cost({ id: 'c1', papers: [{ id: 'slip1', how: 'photo', by: 'bob', at: 2 }] })
    // A picture that never came through is not a receipt.
    expect(await bob.step(['fleetCost', 'c1', null, one])).toBe('The picture did not come through. Add it again.')
    expect(await bob.step(['file', 'slip1', null, file], ['fleetCost', 'c1', null, one])).toBeUndefined()
    expect((await ann.held()).fleetCost).toMatchObject([{ id: 'c1', papers: [{ id: 'slip1' }] }])
    const open = await ann.ask('GET', '/api/files/slip1')
    expect(open.status).toBe(200); expect(new Uint8Array(await open.arrayBuffer())).toEqual(png)
    expect((await dan.held()).fleetCost ?? []).toHaveLength(0)
    expect((await dan.ask('GET', '/api/files/slip1')).status).toBe(404)
    // Nobody takes the receipt away from under the cost, whoever sees it.
    for (const each of [bob, ann]) expect(await each.step(['file', 'slip1', file, null])).toBeDefined()
    expect((await ann.ask('GET', '/api/files/slip1')).status).toBe(200)
    // It stays: whoever looked at it looked at this one.
    expect(await ann.step(['fleetCost', 'c1', one, { ...one, papers: [], state: 'approved', decided: { by: 'ann', at: 3, yes: true } }])).toBe('The picture did not come through. Add it again.')
  })
  it('lets the writer take a cost back while nobody has answered, and never say yes to it', async () => {
    const { ann, bob, dan } = await shop(), one = cost(), decided = (by: string, yes: boolean, why?: string) => ({ ...one, state: yes ? 'approved' : 'declined', decided: { by, at: 5, yes, ...(why ? { why } : {}) } }) as FleetCost
    expect(await bob.step(['fleetCost', 'cost', null, one])).toBeUndefined()
    expect(await bob.step(['fleetCost', 'cost', one, decided('bob', true)])).toBe('Only an owner can answer this.')
    expect(await dan.step(['fleetCost', 'cost', one, decided('dan', false, 'No')])).toBeTruthy()
    expect(await ann.step(['fleetCost', 'cost', one, decided('ann', false)])).toBe('Say why, so that whoever paid it knows what to do.')
    expect(await bob.step(['fleetCost', 'cost', one, decided('bob', false, 'Wrong vehicle')])).toBeUndefined()
    expect(await ann.step(['fleetCost', 'cost', decided('bob', false, 'Wrong vehicle'), decided('ann', true)])).toBe('This cost has its answer already.')
  })
  it('has a new paper signed by whoever writes it down, and keeps what others wrote', async () => {
    const { bob } = await shop(), one: Vehicle = van(), more = (by: string) => ({ ...one, papers: [...one.papers, { id: 'new', kind: 'insurance' as const, expires: inDays(300), by, at: 9 }] })
    expect(await bob.step(['vehicle', 'van', one, more('ann')])).toBe('Only you can sign with your own name. Load the page again and try once more.')
    expect(await bob.step(['vehicle', 'van', one, more('bob')])).toBeUndefined()
  })
  it('says why a parcel stays when the photos of the place are not approved', async () => {
    const base = bare({ name: 'Harbour Supply', currency: 'GBP' }, { id: 'ann', name: 'Ann Reed' }).house![0]!
    const order = { id: 'ord', number: 'SO-1', who: 'Ada', place: '4 Mill Lane', lines: [{ id: 'l1', words: 'Oven', count: 1, price: 1200, tax: '0' }], currency: 'GBP', state: 'confirmed', steps: [{ id: 's1', to: 'confirmed', by: 'ann', at: 1 }], by: 'ann', at: 1 }
    const check = { id: 'chk', order: 'ord', items: [{ id: 'i1', label: 'Oven', slots: [{ id: 'cut', label: 'Cut-out' }] }], gen: 1, linkUntil: Date.now() + 1e9, by: 'ann', at: 1 }
    const parcel = { id: 'par', order: 'ord', number: 'SO-1-1', carrier: 'own', state: 'made', steps: [{ id: 'a', to: 'made', on: today, from: 'hand', by: 'bob', at: 2 }], to: { name: 'Ada', place: '4 Mill Lane' }, cod: 1200, currency: 'GBP', by: 'bob', at: 2 }
    const { bob } = await shop({ order: [order], siteCheck: [check], house: [{ ...base, places: ['home', 'orders', 'deliver'], siteCheck: { on: true } }] } as unknown as Partial<Held>)
    expect(await bob.step(['parcel', 'par', null, parcel])).toBe('Site readiness photos must be approved before sending this order.')
    // and the same of a no without a reason, and a yes before the photos are in
    expect(await bob.step(['siteCheck', 'chk', check, { ...check, approved: { by: 'bob', at: 5, until: 6 } }])).toBe('Not all the photos are in yet. Wait for them, or send the customer the link again.')
    expect(await bob.step(['siteCheck', 'chk', check, { ...check, rejected: { by: 'bob', at: 5, why: ' ' } }])).toBe('Say what is wrong with the photos. The customer reads it when they open the link.')
  })
})
