// origin: siso build. What the pages about the fleet read: the trips that are open, the costs that wait for a yes, each vehicle with its clock and its papers,
// and what this person may do here. All of it anew when something in it changes. The pages only draw.
import { useMemo } from 'react'
import { useNow } from '@siso-blocks/bos'
import { useAll, useBox, useHouse, useOne } from '../base/box.ts'
import type { Box } from '../base/box.ts'
import { isOwner } from '../base/line.ts'
import type { Kind, Kinds } from '../base/model.ts'
import { limitsOf, stopped } from '../roles/api.ts'
import { activePapers, DEFAULT_REQUIRED_PAPERS, DEFAULT_WARN_DAYS, dayKey, daysLeft, fuelConsumption, heldStop, paperStatus, tripPaperIssues, vehicleOdometer, wrongFleetCost, type PaperIssue, type PaperState } from './fleet.ts'
import type { FleetCost, FleetStop, FleetTrip, PaperKind, Vehicle, VehiclePaper } from './kinds.ts'

/** May they, by their role? The rules of the thing itself are asked when it is done. */
function may<K extends Kind>(box: Box, of: K, was: Kinds[K] | null, now: Kinds[K]): boolean {
  const me = box.one('person', box.me)
  return !!me && !me.left && me.access !== 'guest' && !stopped(box, me, limitsOf(box, me), of, was, now, () => true)
}
const blank = (box: Box) => ({ id: 'new', by: box.me, at: 0 })

export interface PaperRow { kind: PaperKind; /** Whose driving licence. */ driver?: string; paper?: VehiclePaper; state: PaperState | 'missing'; /** Days it is still good; less than none when it ran out. */ left?: number }
export interface Car { one: Vehicle; km: number; per100: number | null; papers: PaperRow[]; /** The ones that ask for something. */ due: PaperRow[]; trip?: FleetTrip; spent: number }

const rowOf = (paper: VehiclePaper, today: string, warn: number): PaperRow => ({ kind: paper.kind, ...(paper.driver ? { driver: paper.driver } : {}), paper, state: paperStatus(paper.expires, today, warn), left: daysLeft(paper.expires, today) })
/** The papers a vehicle needs, the ones it has besides, and the driving licences written down with it. Missing ones first, then the ones that run out soonest. */
export function papersOf(box: Box, one: Vehicle, today: string): PaperRow[] {
  const cfg = box.one('house', 'house')?.fleet, warn = cfg?.warnDays ?? DEFAULT_WARN_DAYS, had = activePapers(one.papers)
  const rows = had.map((paper) => rowOf(paper, today, warn))
  const missing = (cfg?.requiredPapers ?? DEFAULT_REQUIRED_PAPERS).filter((kind) => kind !== 'licence' && !had.some((paper) => paper.kind === kind && !paper.driver)).map((kind): PaperRow => ({ kind, state: 'missing' }))
  const licence = one.driver && tripPaperIssues(box, one, one.driver, today).some((issue) => issue.kind === 'licence' && issue.status === 'missing') ? [{ kind: 'licence', driver: one.driver, state: 'missing' } as PaperRow] : []
  return [...missing, ...licence, ...rows]
}
export function carOf(box: Box, one: Vehicle, today: string): Car {
  const costs = box.all('fleetCost').filter((cost) => cost.vehicle === one.id), papers = papersOf(box, one, today), trip = box.all('fleetTrip').find((each) => each.vehicle === one.id && each.state === 'running'), month = today.slice(0, 7)
  return { one, km: vehicleOdometer(box, one.id), per100: fuelConsumption(costs).lPer100km, papers, due: one.state === 'retired' ? [] : papers.filter((row) => row.state !== 'valid'), ...(trip ? { trip } : {}), spent: costs.filter((cost) => cost.state === 'approved' && cost.on.startsWith(month)).reduce((n, cost) => n + cost.cents, 0) }
}
/** Mine to answer: I may, it waits, and I did not write it. */
export const mayAnswer = (box: Box, cost: FleetCost): boolean => {
  if (cost.state !== 'waiting' || !isOwner(box.one('person', box.me))) return false
  const now: FleetCost = { ...cost, state: 'approved', decided: { by: box.me, at: 1, yes: true } }
  return !wrongFleetCost(box, cost, now, box.me, true) && may(box, 'fleetCost', cost, now)
}

const ORDER: Record<FleetTrip['state'], number> = { running: 0, planned: 1, done: 2, cancelled: 2 }
const isOpen = (one: FleetTrip) => one.state === 'running' || one.state === 'planned'
export interface Fleet {
  today: string; cars: Car[]; trips: FleetTrip[]; open: FleetTrip[]; costs: FleetCost[]
  /** Costs I can say yes or no to, and the ones of mine that wait. */ asks: FleetCost[]; mine: FleetCost[]; due: number
  may: { trip: boolean; cost: boolean; vehicle: boolean; rules: boolean; /** Whatever they write is good at once. */ owner: boolean }
}
export function fleetOf(box: Box, today: string): Fleet {
  const me = box.one('person', box.me), costs = [...box.all('fleetCost')].sort((a, z) => z.on.localeCompare(a.on) || z.at - a.at)
  const trips = [...box.all('fleetTrip')].sort((a, z) => ORDER[a.state] - ORDER[z.state] || (isOpen(a) ? a.on.localeCompare(z.on) : z.on.localeCompare(a.on)) || z.at - a.at)
  const cars = [...box.all('vehicle')].sort((a, z) => Number(a.state === 'retired') - Number(z.state === 'retired') || a.name.localeCompare(z.name)).map((one) => carOf(box, one, today)), owner = isOwner(me)
  return {
    today, cars, trips, open: trips.filter(isOpen), costs, asks: costs.filter((one) => mayAnswer(box, one)).reverse(), mine: costs.filter((one) => one.state === 'waiting' && one.by === box.me), due: cars.reduce((n, car) => n + car.due.length, 0),
    may: {
      owner, rules: owner,
      trip: may(box, 'fleetTrip', null, { ...blank(box), number: '', vehicle: '', driver: box.me, on: today, state: 'planned', stops: [] }),
      cost: may(box, 'fleetCost', null, { ...blank(box), vehicle: '', kind: 'other', on: today, cents: 1, currency: box.one('house', 'house')?.currency ?? 'USD', state: 'waiting' }),
      vehicle: may(box, 'vehicle', null, { ...blank(box), plate: '', name: '', kind: 'van', startKm: 0, state: 'active', papers: [] }),
    },
  }
}
export function useFleet(): Fleet {
  const box = useBox(), house = useHouse(), today = dayKey(useNow(60_000)), vehicles = useAll('vehicle'), trips = useAll('fleetTrip'), costs = useAll('fleetCost'), roles = useAll('role'), people = useAll('person')
  return useMemo(() => fleetOf(box, today), [box, today, house, vehicles, trips, costs, roles, people])
}

/** How many costs wait for this person, for the number on the tab. */
export function useAsks(): number { const box = useBox(), costs = useAll('fleetCost'), roles = useAll('role'), people = useAll('person'); return useMemo(() => costs.filter((one) => mayAnswer(box, one)).length, [box, costs, roles, people]) }

/** One trip with what stands in its way: papers and photos of a place are said before somebody presses, not after. */
export interface TripView { one: FleetTrip; car?: Vehicle; km: number; issues: PaperIssue[]; block: boolean; held?: FleetStop; waits: number; may: boolean; costs: FleetCost[] }
export function useTrip(id: string): TripView | undefined {
  const box = useBox(), fleet = useFleet(), one = useOne('fleetTrip', id), checks = useAll('siteCheck'), orders = useAll('order')
  return useMemo(() => {
    if (!one) return undefined
    const car = box.one('vehicle', one.vehicle), planned = one.state === 'planned', held = planned ? heldStop(box, one.stops) : undefined
    return { one, ...(car ? { car } : {}), km: vehicleOdometer(box, one.vehicle, one.id), issues: planned && car ? tripPaperIssues(box, car, one.driver, fleet.today) : [], block: (box.one('house', 'house')?.fleet?.paperMode ?? 'block') === 'block', ...(held ? { held } : {}), waits: one.stops.filter((stop) => stop.state === 'waiting').length, may: isOpen(one) && may(box, 'fleetTrip', one, { ...one, note: '-' }), costs: fleet.costs.filter((cost) => cost.trip === one.id) }
  }, [box, fleet, one, checks, orders])
}
export interface CostView { one: FleetCost; car?: Vehicle; trip?: FleetTrip; answers: boolean; /** I wrote it and nobody has answered. */ mine: boolean; adds: boolean; /** An owner's own: another owner answers it. */ own: boolean }
export function useCost(id: string): CostView | undefined {
  const box = useBox(), fleet = useFleet(), one = useOne('fleetCost', id)
  return useMemo(() => {
    if (!one) return undefined
    const car = box.one('vehicle', one.vehicle), trip = box.one('fleetTrip', one.trip)
    return { one, ...(car ? { car } : {}), ...(trip ? { trip } : {}), answers: mayAnswer(box, one), mine: one.state === 'waiting' && one.by === box.me, adds: one.state !== 'declined' && (one.by === box.me || fleet.may.owner), own: fleet.may.owner }
  }, [box, fleet, one])
}
export interface CarView extends Car { /** Papers that a newer one took the place of. */ old: PaperRow[]; /** The last few. */ trips: FleetTrip[]; costs: FleetCost[] }
export function useCar(id: string): CarView | undefined {
  const fleet = useFleet()
  return useMemo(() => {
    const car = fleet.cars.find((each) => each.one.id === id), of = <T extends { vehicle: string }>(all: T[]) => all.filter((each) => each.vehicle === id).slice(0, 6)
    return car && { ...car, old: car.one.papers.filter((paper) => !car.papers.some((row) => row.paper?.id === paper.id)).map((paper) => rowOf(paper, fleet.today, 0)), trips: of(fleet.trips), costs: of(fleet.costs) }
  }, [fleet, id])
}
/** Whoever can sit behind the wheel, and `near`: the ones who do, and me. In a house of fifty the driver is one of three. */
export function useDrivers() {
  const box = useBox(), people = useAll('person'), fleet = useFleet()
  return useMemo(() => {
    const all = people.filter((one) => !one.agent && !one.left && one.access !== 'guest').sort((a, z) => a.name.localeCompare(z.name)), drove = new Set([box.me, ...fleet.cars.map((car) => car.one.driver), ...fleet.trips.map((trip) => trip.driver)])
    return { all, near: all.filter((one) => drove.has(one.id)) }
  }, [box, people, fleet])
}
