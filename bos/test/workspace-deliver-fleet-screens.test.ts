// @vitest-environment jsdom
// The fleet as somebody uses it: a driver writes down a trip and a cost, an owner answers it, a vehicle gets its papers. Every edit is asked of the server's own rules.
import { setLocale } from '@siso-blocks/ui'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Held } from '../workspace/src/base/model.ts'
import { Away } from '../workspace/src/base/model-source.ts'
import Deliver from '../workspace/src/deliver/deliver.tsx'
import type { FleetCost, FleetTrip, Vehicle } from '../workspace/src/deliver/kinds.ts'
import { PEOPLE, cost, fleetShop, inDays, today, trip, van, type Shop } from './workspace-deliver-fleet-kit.ts'
import { closeAll, screen } from './workspace-screen-kit.ts'

beforeEach(() => { setLocale('en'); window.matchMedia ??= ((query: string) => ({ matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {} })) as never })
afterEach(() => { closeAll(); location.hash = '' })
const only = <T,>(shop: Shop, of: string): T => { expect(shop.kept[of]).toHaveLength(1); return shop.kept[of]![0] as unknown as T }
const fleet = (shop: Shop, me: string, ...at: string[]) => screen(shop.as(me), Deliver, 'deliver', 'fleet', ...at)

describe('a cost', () => {
  it('is written down by a driver, says "sent" only after the server took it, and waits for an owner', async () => {
    const shop = fleetShop(), page = await fleet(shop, 'bob', 'pay')
    await page.type(/Amount/, '62.40'); await page.type('Litres', '41.5'); await page.type('Km on the clock', '45,120'); await page.press('Send for a yes')
    expect(only<FleetCost>(shop, 'fleetCost')).toMatchObject({ kind: 'fuel', vehicle: 'van', cents: 6240, ml: 41_500, km: 45_120, fullTank: true, on: today, state: 'waiting', by: 'bob' })
    await page.told('Sent. An owner says yes or no.')
    expect(page.at()).toBe(`#/deliver/fleet/cost/${only<FleetCost>(shop, 'fleetCost').id}`)
    expect(page.has('Approve')).toBe(false)
  })
  it('says beside the field what is missing, and sends nothing', async () => {
    const shop = fleetShop(), page = await fleet(shop, 'bob', 'pay')
    await page.press('Send for a yes'); expect(page.text()).toContain('Write the amount that was paid.')
    await page.type(/Amount/, '62'); await page.press('Send for a yes'); expect(page.text()).toContain('Write how many litres went in.')
    await page.type('Litres', '40'); await page.type('Km on the clock', '44000'); await page.press('Send for a yes'); expect(page.text()).toContain('Write what the clock said at the pump: 45,000 km or more.')
    expect(shop.sent).toHaveLength(0)
  })
  it('asks twice about a clock that jumps, since it would stand in the way of every trip after it', async () => {
    const shop = fleetShop(), page = await fleet(shop, 'bob', 'pay')
    await page.type(/Amount/, '62'); await page.type('Litres', '40'); await page.type('Km on the clock', '451200'); await page.press('Send for a yes')
    expect(page.text()).toContain('That is 406,200 km more than the last reading.'); expect(shop.sent).toHaveLength(0)
    await page.press('Send for a yes'); expect(only<FleetCost>(shop, 'fleetCost').km).toBe(451_200)
  })
  it('keeps what was typed when the server says no, and does not say it was saved', async () => {
    const shop = fleetShop(), page = await fleet(shop, 'bob', 'pay')
    await page.press('Toll'); await page.type(/Amount/, '4.50'); shop.away = new Error('The books are closed for this day.'); await page.press('Send for a yes')
    expect(page.alerts().join(' ')).toContain('The books are closed for this day.'); expect(document.body.textContent).not.toContain('Sent. An owner')
    expect(page.field(/Amount/).value).toBe('4.50'); expect(shop.kept.fleetCost).toHaveLength(0)
  })
  it('says it is kept here when there is no connection', async () => {
    const shop = fleetShop(), page = await fleet(shop, 'bob', 'pay')
    await page.press('Toll'); await page.type(/Amount/, '4.50'); shop.away = new Away('no signal'); await page.press('Send for a yes')
    await page.told('Kept on this device.'); expect(document.body.textContent).not.toContain('Sent. An owner')
  })
  it('is approved by an owner from the list', async () => {
    const shop = fleetShop({ fleetCost: [cost({ note: 'Bridge' })] } as Held), page = await fleet(shop, 'ann')
    expect(page.text()).toContain('Waiting for your yes'); await page.press('Approve')
    expect(only<FleetCost>(shop, 'fleetCost')).toMatchObject({ state: 'approved', decided: { by: 'ann', yes: true } })
    expect(page.text()).not.toContain('Waiting for your yes')
  })
  it('asks why not also when that cost is open already, and forgets the question on the way back', async () => {
    const page = await fleet(fleetShop({ fleetCost: [cost()] } as Held), 'ann', 'cost', 'cost'); expect(page.text()).not.toContain('Why not?')
    await page.open('deliver', 'fleet', 'cost', 'cost', 'no'); expect(page.text()).toContain('Why not?'); await page.press('Cancel'); expect(page.at()).toBe('#/deliver/fleet/cost/cost'); expect(page.text()).not.toContain('Why not?')
  })
  it('is turned down with a reason its writer reads, never without one', async () => {
    const shop = fleetShop({ fleetCost: [cost()] } as Held), page = await fleet(shop, 'ann')
    await page.press('Say no'); expect(page.at()).toBe('#/deliver/fleet/cost/cost/no'); await page.press('Say no', 1)
    expect(page.text()).toContain('Say why, so that whoever paid it knows what to do.'); expect(shop.sent).toHaveLength(0)
    await page.type('Why not?', 'This was the private car'); await page.press('Say no', 1)
    expect(only<FleetCost>(shop, 'fleetCost')).toMatchObject({ state: 'declined', decided: { by: 'ann', yes: false, why: 'This was the private car' } })
    page.close(); const bobs = await fleet(shop, 'bob', 'cost', 'cost'); expect(bobs.text()).toContain('This was the private car')
  })
  it('is taken back by whoever wrote it, who cannot say yes to it', async () => {
    const shop = fleetShop({ fleetCost: [cost()] } as Held), page = await fleet(shop, 'bob', 'cost', 'cost')
    expect(page.has('Approve')).toBe(false); await page.press('Take back'); await page.press('Take back')
    expect(only<FleetCost>(shop, 'fleetCost')).toMatchObject({ state: 'declined', decided: { by: 'bob', yes: false } })
  })
  it('shows its receipt', async () => {
    const shop = fleetShop({ fleetCost: [cost({ papers: [{ id: 'slip', how: 'photo', by: 'bob', at: 1 }] })], file: [{ id: 'slip', name: 'slip.jpg', folder: null, type: 'image/jpeg', size: 1, by: 'bob', at: 1, of: 'fleetCost/cost' }] } as Held), page = await fleet(shop, 'ann', 'cost', 'cost')
    expect(page.host.querySelector('[role="group"][aria-label="Picture of the receipt"]')).toBeTruthy(); expect(page.text()).not.toContain('No picture of the receipt.')
  })
})

describe('a trip', () => {
  it('takes our own parcels along with one press each, in the order they are driven', async () => {
    const parcel = (id: string, name: string, at: number) => ({ id, order: `o-${id}`, number: `SO-${at}`, carrier: 'own', state: 'made', steps: [{ id: 'a', to: 'made', on: today, from: 'hand', by: 'ann', at }], to: { name, place: `${at} Mill Lane` }, currency: 'GBP', by: 'ann', at })
    const shop = fleetShop({ parcel: [parcel('p1', 'Ada Moss', 1), parcel('p2', 'Ben Lund', 2)], order: ['o-p1', 'o-p2'].map((id) => ({ id, number: id, who: id, lines: [], currency: 'GBP', state: 'ready', steps: [], by: 'ann', at: 1 })) } as unknown as Held), page = await fleet(shop, 'bob', 'plan')
    await page.press('Add: Ada Moss'); await page.press('Add: Ben Lund'); expect(page.text()).toContain('No parcels of our own wait for a ride.'); await page.press('Move Ben Lund up'); await page.press('Save the trip'); expect(page.alerts()).toEqual([])
    expect(only<FleetTrip>(shop, 'fleetTrip').stops).toMatchObject([{ seq: 1, parcel: 'p2', name: 'Ben Lund', place: '2 Mill Lane' }, { seq: 2, parcel: 'p1', name: 'Ada Moss' }])
    page.close(); const next = await fleet(shop, 'bob', 'plan'); expect(next.has('Add: Ada Moss')).toBe(false)
  })
  it('is planned, started, answered stop by stop and ended, with the clock read twice', async () => {
    const shop = fleetShop(), page = await fleet(shop, 'bob', 'plan')
    await page.press('Save the trip'); expect(page.text()).toContain('Say what the trip is for, or add a stop.')
    await page.type('What is the trip for?', 'Collect tiles'); await page.type('Another place', '4 Mill Lane'); await page.press('Add'); await page.press('Save the trip')
    const made = only<FleetTrip>(shop, 'fleetTrip'); expect(made).toMatchObject({ number: 'TR-0001', vehicle: 'van', driver: 'bob', on: today, state: 'planned', note: 'Collect tiles', stops: [{ seq: 1, place: '4 Mill Lane', state: 'waiting' }] })
    await page.press('Start the trip'); await page.type('What does the clock say?', '44000'); await page.press('Start the trip')
    expect(page.text()).toContain('The clock of this vehicle stood at 45,000 km already.')
    await page.type('What does the clock say?', '45010'); await page.press('Start the trip'); expect(only<FleetTrip>(shop, 'fleetTrip')).toMatchObject({ state: 'running', kmStart: 45_010 })
    expect(page.text()).toContain('Answer every stop first. Still open: 1.')
    await page.press('Not delivered'); await page.press('Not delivered'); expect(page.text()).toContain('Say why, so that')
    await page.press('Cancel'); await page.press('Delivered'); expect(only<FleetTrip>(shop, 'fleetTrip').stops[0]).toMatchObject({ state: 'delivered', doneBy: 'bob' })
    await page.press('End the trip'); await page.type('What does the clock say now?', '45060'); await page.press('End the trip')
    expect(only<FleetTrip>(shop, 'fleetTrip')).toMatchObject({ state: 'done', kmEnd: 45_060 }); await page.told('Trip ended: 50 km')
  })
  it('that was driven already is written down with both readings at once', async () => {
    const shop = fleetShop(), page = await fleet(shop, 'bob', 'plan')
    await page.press('Driven already'); await page.type('What is the trip for?', 'Service'); await page.type('Clock before', '45010'); await page.type('Clock after', '45000'); await page.press('Save the trip')
    expect(page.text()).toContain('The clock said 45,010 km when you left, so it cannot say less now.'); expect(shop.sent).toHaveLength(0)
    await page.type('Clock after', '45044'); await page.press('Save the trip')
    expect(only<FleetTrip>(shop, 'fleetTrip')).toMatchObject({ state: 'done', kmStart: 45_010, kmEnd: 45_044, note: 'Service' }); expect(shop.sent).toHaveLength(1)
  })
  it('that was driven without its papers is written down with that, and says so before and after', async () => {
    const shop = fleetShop({ vehicle: [van({ papers: [] })] } as Held), page = await fleet(shop, 'bob', 'plan')
    expect(page.text()).not.toContain('The papers are not in order'); await page.press('Driven already'); await page.press('Driven already'); expect(page.text()).toContain('The papers are not in order: Registration (not written down yet)')
    await page.type('What is the trip for?', 'Service'); await page.type('Clock before', '45010'); await page.type('Clock after', '45044'); await page.press('Save the trip')
    const made = only<FleetTrip>(shop, 'fleetTrip'); expect(made).toMatchObject({ state: 'done', kmEnd: 45_044, warning: expect.stringContaining('Registration') })
    const after = await fleet(shop, 'bob', 'trip', made.id); expect(after.text()).toContain('Missing on the day this was written down: Registration'); expect(after.text()).not.toContain('The driver knew')
  })
  it('says before the gate which paper is missing, and does not start', async () => {
    const shop = fleetShop({ vehicle: [van({ papers: [] })], fleetTrip: [trip()] } as Held), page = await fleet(shop, 'bob', 'trip', 'trip')
    expect(page.text()).toContain('This trip cannot start yet: Registration (not written down yet)'); await expect(page.press('Start the trip')).rejects.toThrow('cannot be pressed')
  })
  it('starts where the house only warns, once the driver said to know', async () => {
    const shop = fleetShop({ house: [{ fleet: { paperMode: 'warn' } }], vehicle: [van({ papers: [] })], fleetTrip: [trip()] } as unknown as Held), page = await fleet(shop, 'bob', 'trip', 'trip')
    await page.press('Start the trip'); await page.type('What does the clock say?', '45001'); await page.press('Start the trip'); expect(page.text()).toContain('Say that you know before you start.')
    await page.press(/I know/).catch(async () => { page.host.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click(); await page.settle() }); await page.press('Start the trip')
    expect(only<FleetTrip>(shop, 'fleetTrip')).toMatchObject({ state: 'running', warning: expect.stringContaining('Registration') })
  })
  it('is called off with a reason', async () => {
    const shop = fleetShop({ fleetTrip: [trip()] } as Held), page = await fleet(shop, 'bob', 'trip', 'trip')
    await page.press('More'); await page.press('Call off'); await page.press('Call off'); expect(page.text()).toContain('Say why the trip is called off.')
    await page.type('Why is it called off?', 'Rain'); await page.press('Call off'); expect(only<FleetTrip>(shop, 'fleetTrip')).toMatchObject({ state: 'cancelled', cancelWhy: 'Rain' })
  })
})

describe('a vehicle', () => {
  it('is added with its kind, and a plate that is there already is said', async () => {
    const shop = fleetShop(), page = await fleet(shop, 'ann', 'add')
    await page.press('Truck'); await page.type('Plate number', '29h-123.45'); await page.type('Name', 'Big one'); await page.type('Km on the clock today', '120000'); await page.press('Add the vehicle')
    expect(page.text()).toContain('There is a vehicle with the plate 29H-123.45 already.'); expect(shop.kept.vehicle).toHaveLength(1)
    await page.type('Plate number', '30a-555.00'); await page.press('Add the vehicle')
    expect(shop.kept.vehicle![1]).toMatchObject({ kind: 'truck', plate: '30A-555.00', name: 'Big one', startKm: 120_000, state: 'active' })
  })
  it('says a no where it can be seen: the box it is about is ready to be typed in', async () => {
    const page = await fleet(fleetShop(), 'ann', 'add'); await page.press('Add the vehicle'); await page.settle(); expect(document.activeElement).toBe(page.field('Plate number'))
  })
  it('offers the ones who drive first, and everybody else behind one press', async () => {
    const more = Array.from({ length: 9 }, (_, n) => ({ ...PEOPLE[2]!, id: `p${n}`, name: `Person ${n}` })), page = await fleet(fleetShop({ person: [...PEOPLE, ...more] } as unknown as Held), 'ann', 'plan')
    expect(page.has('Person 4')).toBe(false); await page.press('Show everybody'); await page.press('Person 4'); await page.press('Show fewer'); expect(page.has('Person 4')).toBe(true); expect(page.has('Person 5')).toBe(false)
  })
  it('gets a paper with the day it runs out, and is told when that day is missing', async () => {
    const shop = fleetShop({ vehicle: [van({ papers: [] })] } as Held), page = await fleet(shop, 'ann', 'vehicle', 'van')
    await page.press('Write down: Insurance'); expect(page.at()).toBe('#/deliver/fleet/vehicle/van/paper/insurance')
    await page.press('Save'); expect(page.text()).toContain('Say until what day the paper is good.'); expect(shop.sent).toHaveLength(0)
    const next = new Date(); next.setDate(1); next.setMonth(next.getMonth() + 1); next.setDate(15); const good = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-15`
    await page.type(/^Good until/, good); await page.press('Save')
    const paper = only<Vehicle>(shop, 'vehicle').papers[0]!; expect(paper).toMatchObject({ kind: 'insurance', by: 'ann' }); expect(paper.expires).toBe(good); expect(page.at()).toBe('#/deliver/fleet/vehicle/van')
  })
  it('keeps the old paper beside the new one, and drops one only after asking', async () => {
    const shop = fleetShop({ vehicle: [van({ papers: [{ id: 'old', kind: 'insurance', expires: inDays(-3), by: 'ann', at: 1 }] })] } as Held), page = await fleet(shop, 'ann', 'vehicle', 'van')
    expect(page.text()).toContain('ran out on'); expect(page.has('Renew: Insurance')).toBe(true)
    await page.press('Take out: Insurance'); expect(only<Vehicle>(shop, 'vehicle').papers).toHaveLength(1)
    await page.press('Take out'); expect(only<Vehicle>(shop, 'vehicle').papers).toHaveLength(0)
  })
  it('goes to the workshop and back', async () => {
    const shop = fleetShop(), page = await fleet(shop, 'ann', 'vehicle', 'van')
    await page.press('More'); await page.press('It is in the workshop'); expect(only<Vehicle>(shop, 'vehicle').state).toBe('service')
    await page.press('More'); await page.press('Use it again'); expect(only<Vehicle>(shop, 'vehicle').state).toBe('active')
  })
})

describe('the rules', () => {
  it('are set by an owner, within sense', async () => {
    const shop = fleetShop(), page = await fleet(shop, 'ann', 'rules'), house = () => shop.kept.house![0] as unknown as { fleet?: object }
    await page.press('Inspection'); await page.press('Warn, and let it drive'); await page.type('Say so this many days ahead', '900'); await page.press('Save'); expect(page.text()).toContain('Write 1 to 365.'); expect(house().fleet).toBeUndefined()
    await page.type('Say so this many days ahead', '14'); await page.press('Save'); expect(house().fleet).toEqual({ requiredPapers: ['registration', 'insurance'], paperMode: 'warn', warnDays: 14, maxTripKm: 1000 })
  })
  it('are not for a driver', async () => { const page = await fleet(fleetShop(), 'bob', 'rules'); expect(page.text()).toContain('Only an owner changes the rules'); expect(page.has('Save')).toBe(false) })
})
