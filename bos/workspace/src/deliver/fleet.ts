// origin: siso build. Pure rules for the shop's own vehicles: expiring papers, multi-stop trips tied to parcels,
// odometer monotonicity, full-to-full fuel consumption, and owner approval on fuel & repair costs.
import { siteCheckBlocks } from '../after/site-check.ts'
import type { World } from '../base/line.ts'
import { same } from '../base/merge.ts'
import { isDay } from '../fields/comes.ts'
import { dayKey } from '../fields/values.ts'
import type { FleetCost, FleetCostKind, FleetStop, FleetTrip, PaperKind, Vehicle, VehiclePaper } from './kinds.ts'
import type { No } from './parcel.ts'

export { dayKey, siteCheckBlocks }

type Here = Pick<World, 'all' | 'one'>

const DAY_MS = 86_400_000
export const DEFAULT_WARN_DAYS = 30
export const DEFAULT_MAX_TRIP_KM = 1000
export const DEFAULT_REQUIRED_PAPERS: readonly PaperKind[] = ['registration', 'inspection', 'insurance']

/** Normalize vehicle plate: uppercase without spaces ("29h-123.45 " -> "29H-123.45"). */
export const normPlate = (raw: string): string => raw.toUpperCase().replace(/\s+/g, '')

const dayNum = (day: string): number => Date.parse(`${day}T00:00:00Z`) / DAY_MS
export const daysLeft = (expires: string, today: string): number => Math.round(dayNum(expires) - dayNum(today))

export type PaperState = 'valid' | 'expiring' | 'expired'
export function paperStatus(expires: string, today: string, warnDays = DEFAULT_WARN_DAYS): PaperState {
  const left = daysLeft(expires, today)
  return left < 0 ? 'expired' : left <= warnDays ? 'expiring' : 'valid'
}

/** Active papers in force: newest `expires` per (kind, driver). Renewing appends a newer paper row. */
export function activePapers(papers: readonly VehiclePaper[]): VehiclePaper[] {
  const map = new Map<string, VehiclePaper>()
  for (const p of papers) {
    const key = `${p.kind}:${p.driver ?? ''}`
    const prev = map.get(key)
    if (!prev || p.expires > prev.expires || (p.expires === prev.expires && p.at >= prev.at)) map.set(key, p)
  }
  return [...map.values()].sort((a, z) => a.expires.localeCompare(z.expires))
}

export interface PaperIssue {
  kind: PaperKind
  status: 'missing' | 'expired'
  expires?: string
  subject: 'vehicle' | 'driver'
}

/** FL1: required vehicle papers + driver's licence that are missing or expired on `today`. */
export function tripPaperIssues(here: Here, vehicle: Vehicle, driver: string, today: string): PaperIssue[] {
  const cfg = here.one('house', 'house')?.fleet
  const required = cfg?.requiredPapers ?? DEFAULT_REQUIRED_PAPERS
  const active = activePapers(vehicle.papers)
  const out: PaperIssue[] = []
  for (const kind of required) {
    if (kind === 'licence') continue
    const found = active.find((p) => p.kind === kind && !p.driver)
    if (!found) out.push({ kind, status: 'missing', subject: 'vehicle' })
    else if (daysLeft(found.expires, today) < 0) out.push({ kind, status: 'expired', expires: found.expires, subject: 'vehicle' })
  }
  // Driver's licence may be recorded on this vehicle or on any active vehicle in the fleet
  const licences = here.all('vehicle')
    .flatMap((v) => v.papers)
    .filter((p) => p.kind === 'licence' && p.driver === driver)
    .sort((a, z) => z.expires.localeCompare(a.expires) || z.at - a.at)
  const licence = licences[0]
  if (!licence) out.push({ kind: 'licence', status: 'missing', subject: 'driver' })
  else if (daysLeft(licence.expires, today) < 0) out.push({ kind: 'licence', status: 'expired', expires: licence.expires, subject: 'driver' })
  return out
}

/** FL2: highest odometer reading ever recorded on this vehicle (initial km, trips, and non-declined fuel/service logs). */
export function vehicleOdometer(here: Here, vehicleId: string, excludeTripId?: string): number {
  const vehicle = here.one('vehicle', vehicleId)
  let max = vehicle?.startKm ?? 0
  for (const trip of here.all('fleetTrip')) {
    if (trip.vehicle !== vehicleId || trip.id === excludeTripId) continue
    if (trip.state !== 'running' && trip.state !== 'done') continue
    if (typeof trip.kmStart === 'number') max = Math.max(max, trip.kmStart)
    if (typeof trip.kmEnd === 'number') max = Math.max(max, trip.kmEnd)
  }
  for (const cost of here.all('fleetCost')) {
    if (cost.vehicle !== vehicleId || cost.state === 'declined') continue
    if (typeof cost.km === 'number') max = Math.max(max, cost.km)
  }
  return max
}

export interface FuelSegment { fromKm: number; toKm: number; ml: number; lPer100km: number }
/** FL3: full-to-full fuel consumption (partials count into the next full tank). */
export function fuelConsumption(costs: readonly Pick<FleetCost, 'kind' | 'state' | 'km' | 'ml' | 'fullTank'>[]): { segments: FuelSegment[]; lPer100km: number | null } {
  const fills = costs
    .filter((c) => c.kind === 'fuel' && c.state !== 'declined' && typeof c.km === 'number' && typeof c.ml === 'number' && c.ml > 0)
    .sort((a, z) => a.km! - z.km!)
  const segments: FuelSegment[] = []
  let startKm: number | null = null
  let sumMl = 0
  for (const fill of fills) {
    const isFull = fill.fullTank !== false
    if (startKm === null) {
      if (isFull) startKm = fill.km!
      continue
    }
    sumMl += fill.ml!
    if (isFull) {
      const km = fill.km! - startKm
      if (km > 0) segments.push({ fromKm: startKm, toKm: fill.km!, ml: sumMl, lPer100km: Math.round(sumMl / km) / 10 })
      startKm = fill.km!
      sumMl = 0
    }
  }
  const totalKm = segments.reduce((s, d) => s + d.toKm - d.fromKm, 0)
  const totalMl = segments.reduce((s, d) => s + d.ml, 0)
  return { segments, lPer100km: totalKm > 0 ? Math.round(totalMl / totalKm) / 10 : null }
}

/** Why the rules will not have it. Finer than the few words all modules share: `fleet-no.ts` says each of them, on the page and from the server alike.
 *  `n`: a number that belongs in the sentence, `of`: what it is about, `no`: why a parcel stays where it is. */
export type FleetWhy =
  | 'stays' | 'name' | 'agent'
  | 'plate' | 'twin' | 'clock' | 'until' | 'issued' | 'holder' | 'road'
  | 'who' | 'place' | 'vehicle' | 'off' | 'elsewhere' | 'twice' | 'resting' | 'over' | 'start' | 'low' | 'busy' | 'driving' | 'papers' | 'warn' | 'site' | 'end' | 'back' | 'far' | 'open' | 'called' | 'parcel' | 'purpose'
  | 'day' | 'ahead' | 'sum' | 'trip' | 'litres' | 'meter' | 'owner' | 'own' | 'answered' | 'why' | 'picture'
export interface FleetNo { is: FleetWhy; n?: number; of?: string; no?: No }
const no = (is: FleetWhy, more: Omit<FleetNo, 'is'> = {}): FleetNo => ({ is, ...more })

export const VEHICLE_KINDS = ['van', 'truck', 'bike', 'other'] as const satisfies readonly Vehicle['kind'][]
export const VEHICLE_STATES = ['active', 'service', 'retired'] as const satisfies readonly Vehicle['state'][]
export const PAPER_KINDS = ['registration', 'inspection', 'insurance', 'licence', 'other'] as const satisfies readonly PaperKind[]
export const COST_KINDS = ['fuel', 'repair', 'toll', 'parking', 'insurance', 'inspection', 'other'] as const satisfies readonly FleetCostKind[]
const among = (all: readonly string[], one: unknown) => typeof one === 'string' && all.includes(one)
const whole = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0

export function wrongVehicle(here: Here, was: Vehicle | null, now: Vehicle | null, me: string): FleetNo | undefined {
  if (!now) return no('stays')
  const plate = normPlate(now.plate ?? '')
  if (!plate || !now.name?.trim() || !among(VEHICLE_KINDS, now.kind) || !among(VEHICLE_STATES, now.state)) return no('plate')
  if (now.plate !== plate || !Array.isArray(now.papers)) return no('stays')
  if (!whole(now.startKm)) return no('clock')
  for (const p of now.papers) {
    if (!p || !p.id || !among(PAPER_KINDS, p.kind) || !isDay(p.expires)) return no('until')
    if (p.issued && (!isDay(p.issued) || p.issued > p.expires)) return no('issued')
    if (p.kind === 'licence' && !p.driver?.trim()) return no('holder')
    // A paper that is new here is written down by whoever writes it down.
    if (p.by !== me && !was?.papers.some((had) => had.id === p.id && had.by === p.by)) return no('name')
  }
  if (here.all('vehicle').some((v) => v.id !== now.id && normPlate(v.plate) === plate)) return no('twin', { of: plate })
  if (!was) return now.by !== me ? no('name') : undefined
  if (was.by !== now.by || was.at !== now.at || was.startKm !== now.startKm) return no('stays')
  if (now.state !== 'active' && here.all('fleetTrip').some((t) => t.vehicle === now.id && t.state === 'running')) return no('road')
  return undefined
}

const wrongStops = (stops: readonly FleetStop[]): boolean =>
  !Array.isArray(stops) || !stops.every((s) =>
    s && typeof s.id === 'string' && s.id.trim().length > 0 &&
    Number.isSafeInteger(s.seq) && s.seq >= 1 &&
    typeof s.place === 'string' && s.place.trim().length > 0 &&
    ['waiting', 'delivered', 'failed'].includes(s.state))

const goesOn = (trip: Pick<FleetTrip, 'state'>) => trip.state === 'planned' || trip.state === 'running'
/** The order a stop brings something for, whichever way it is written down. */
export const orderOfStop = (here: Here, stop: Pick<FleetStop, 'order' | 'parcel'>): string | undefined => stop.order ?? (stop.parcel ? here.one('parcel', stop.parcel)?.order : undefined)
/** A stop that may not be driven to yet: the photos of the place are not in, or nobody has said yes to them. */
export function heldStop(here: Here, stops: readonly FleetStop[]): FleetStop | undefined {
  return stops.find((stop) => { const order = stop.state === 'failed' ? undefined : orderOfStop(here, stop); return !!order && siteCheckBlocks(here, order) })
}
const stopName = (here: Here, stop: FleetStop) => stop.name || here.one('order', orderOfStop(here, stop) ?? '')?.number || stop.place

export function wrongFleetTrip(here: Here, was: FleetTrip | null, now: FleetTrip | null, me: string, today = dayKey(Date.now())): FleetNo | undefined {
  if (!now) return no('stays')
  if (!now.number?.trim() || !now.vehicle?.trim() || !now.driver?.trim() || !isDay(now.on)) return no('who')
  if (wrongStops(now.stops)) return no('place')
  const vehicle = here.one('vehicle', now.vehicle)
  if (!vehicle) return no('vehicle')

  // Validate stop links (parcels & orders) and ensure no parcel/order sits on two open trips, or twice on this one
  const activeStops = now.stops.filter((s) => s.state !== 'failed')
  const openTrips = here.all('fleetTrip').filter((t) => t.id !== now.id && goesOn(t))
  const seen = new Set<string>()
  for (const stop of activeStops) {
    if (stop.parcel) {
      const parcel = here.one('parcel', stop.parcel)
      if (!parcel || parcel.state === 'off') return no('off', { of: parcel?.number ?? stopName(here, stop) })
      if (openTrips.some((t) => t.stops.some((o) => o.parcel === stop.parcel && o.state !== 'failed'))) return no('elsewhere', { of: parcel.number })
      if (seen.has(stop.parcel)) return no('twice', { of: parcel.number })
      seen.add(stop.parcel)
    }
    if (stop.order) {
      const order = here.one('order', stop.order)
      if (!order || order.state === 'cancelled') return no('off', { of: order?.number ?? stopName(here, stop) })
      if (openTrips.some((t) => t.stops.some((o) => o.order === stop.order && o.state !== 'failed'))) return no('elsewhere', { of: order.number })
    }
  }

  if (!was) {
    if (now.by !== me) return no('name')
    if (vehicle.state !== 'active') return no('resting', { of: vehicle.plate })
    if (now.state !== 'planned' || now.kmStart !== undefined || now.kmEnd !== undefined) return no('stays')
    return undefined
  }

  if (!goesOn(was)) return no('over')
  if (was.by !== now.by || was.at !== now.at || was.number !== now.number || was.vehicle !== now.vehicle) return no('stays')

  const cfg = here.one('house', 'house')?.fleet
  if (was.state === 'planned' && now.state === 'planned') return undefined

  // What the clock says at the end, and that every stop has its answer.
  const wrongEnd = (from: number): FleetNo | undefined => {
    if (!whole(now.kmEnd)) return no('end')
    if (now.kmEnd < from) return no('back', { n: from })
    const most = cfg?.maxTripKm ?? DEFAULT_MAX_TRIP_KM
    if (now.kmEnd - from > most) return no('far', { n: most })
    const waits = now.stops.filter((s) => s.state === 'waiting').length
    return waits ? no('open', { n: waits }) : undefined
  }

  // Starting a trip: planned -> running. One that was driven already goes from planned to done: no rule can stop it any more, so it is
  // written down with what was missing, also where the house lets nothing leave without its papers.
  const driven = now.state === 'done'
  if (was.state === 'planned' && (now.state === 'running' || driven)) {
    if (vehicle.state !== 'active') return no('resting', { of: vehicle.plate })
    if (!whole(now.kmStart)) return no('start')
    const stood = vehicleOdometer(here, vehicle.id, now.id)
    if (now.kmStart < stood) return no('low', { n: stood })
    const away = openTrips.filter((t) => t.state === 'running')
    if (away.some((t) => t.vehicle === now.vehicle)) return no('busy', { of: vehicle.plate })
    if (!driven && away.some((t) => t.driver === now.driver)) return no('driving')
    if (tripPaperIssues(here, vehicle, now.driver, today).length) {
      if (!driven && (cfg?.paperMode ?? 'block') === 'block') return no('papers')
      if (!now.warning?.trim()) return no('warn')
    }
    // Check site-readiness gate for every stop linked to an order or parcel
    const held = heldStop(here, now.stops)
    return held ? no('site', { of: stopName(here, held) }) : driven ? wrongEnd(now.kmStart) : undefined
  }

  // Updating stops while running
  if (was.state === 'running' && now.state === 'running') {
    if (now.kmStart !== was.kmStart) return no('stays')
    // Any newly added stop to an already-running trip must also pass the site-readiness gate
    const hadIds = new Set(was.stops.map((s) => s.id))
    const held = heldStop(here, now.stops.filter((stop) => !hadIds.has(stop.id)))
    return held ? no('site', { of: stopName(here, held) }) : undefined
  }

  // Completing a trip: running -> done
  if (was.state === 'running' && now.state === 'done') {
    if (now.kmStart !== was.kmStart || typeof now.kmStart !== 'number') return no('stays')
    return wrongEnd(now.kmStart)
  }

  // Cancelling a trip: planned|running -> cancelled
  if (goesOn(was) && now.state === 'cancelled') return now.cancelWhy?.trim() ? undefined : no('called')

  return no('stays')
}

const COST_FIXED = ['vehicle', 'trip', 'kind', 'on', 'cents', 'currency', 'ml', 'km', 'fullTank', 'note', 'by', 'at'] as const
/** So many pictures go with one cost. */
export const MOST_PICTURES = 6

export function wrongFleetCost(here: Here, was: FleetCost | null, now: FleetCost | null, me: string, owner: boolean, today = dayKey(Date.now())): FleetNo | undefined {
  if (!now) return no('stays')
  const vehicle = here.one('vehicle', now.vehicle)
  if (!vehicle) return no('vehicle')
  if (!among(COST_KINDS, now.kind)) return no('stays')
  if (!isDay(now.on)) return no('day')
  if (now.on > today) return no('ahead')
  if (!Number.isSafeInteger(now.cents) || now.cents <= 0 || !now.currency?.trim()) return no('sum')
  if (now.trip && here.one('fleetTrip', now.trip)?.vehicle !== now.vehicle) return no('trip')
  if (now.kind === 'fuel') {
    if (!whole(now.ml) || now.ml === 0) return no('litres')
    if (!whole(now.km) || now.km < vehicle.startKm) return no('meter', { n: vehicle.startKm })
  }
  // The receipt is a picture that was sent for this cost, by whoever puts it there. One that is there stays: it may have been looked at.
  const had = was?.papers ?? [], papers = now.papers ?? [], fresh = papers.slice(had.length)
  if (!Array.isArray(papers) || papers.length > MOST_PICTURES || !same(papers.slice(0, had.length), had)) return no('picture')
  if (fresh.some((one) => one.by !== me || here.one('file', one.id)?.of !== `fleetCost/${now.id}`)) return no('picture')

  if (!was) {
    if (now.by !== me) return no('name')
    if (now.state === 'waiting') return now.decided === undefined ? undefined : no('stays')
    if (now.state !== 'approved') return no('stays')
    if (!owner) return no('owner')
    return !now.decided || now.decided.by !== me || now.decided.yes !== true || !Number.isFinite(now.decided.at) ? no('stays') : undefined
  }

  // What was written down stays, whoever asks and whatever is said about it.
  if (COST_FIXED.some((k) => !same(was[k], now[k]))) return no('stays')
  // A receipt that turns up later goes with it, from whoever wrote it down or an owner.
  if (fresh.length && was.state === now.state && same(was.decided, now.decided)) return was.state === 'declined' ? no('answered') : was.by === me || owner ? undefined : no('owner')
  if (was.state !== 'waiting') return no('answered')
  if (now.state !== 'approved' && now.state !== 'declined') return no('stays')
  const said = now.decided, back = was.by === me && now.state === 'declined'
  // Whoever wrote it down may take it back while nobody has answered: that asks for no money. They never say yes to it.
  if (!back) {
    if (!owner) return no('owner')
    if (was.by === me) return no('own')
  }
  if (!said || said.by !== me || !Number.isFinite(said.at)) return no('name')
  if (said.yes !== (now.state === 'approved')) return no('stays')
  return now.state === 'declined' && !said.why?.trim() ? no('why') : undefined
}
