// origin: siso build. What is done with the shop's own vehicles, each as one step: a trip planned, driven, called off, a cost written down and answered, a
// vehicle and its papers. Every one asks the rules first and gives back why not, so a page says it beside the field; the server asks the same rules again.
import type { Box } from '../base/box.ts'
import { isOwner } from '../base/line.ts'
import { newId, type Kept, type PaperAt, type Parcel } from '../base/model.ts'
import { mayGo, move } from './acts.ts'
import { dayKey, normPlate, tripPaperIssues, wrongFleetCost, wrongFleetTrip, wrongVehicle, type FleetNo } from './fleet.ts'
import { issueSays, withPapers } from './fleet-no.ts'
import type { FleetCost, FleetCostKind, FleetStop, FleetTrip, Vehicle, VehiclePaper } from './kinds.ts'
import { isGoing } from './parcel.ts'

const langOf = (box: Box) => box.one('house', 'house')?.lang ?? 'en'
const text = <K extends string>(key: K, value: string | undefined): Partial<Record<K, string>> => (value?.trim() ? { [key]: value.trim() } as Record<K, string> : {})

// ---- trips
export interface StopWanted { id: string; parcel?: string; order?: string; name?: string; place: string }
export interface TripWanted { vehicle: string; driver: string; on: string; note?: string; stops: StopWanted[] }

/** The number after the highest one there is. */
export function nextTrip(box: Pick<Box, 'all'>): string {
  const most = box.all('fleetTrip').reduce((n, one) => Math.max(n, Number(/^TR-(\d+)$/.exec(one.number)?.[1] ?? 0)), 0)
  return `TR-${String(most + 1).padStart(4, '0')}`
}
/** Our own parcels that can go along: packed or not, not with a carrier, on no other open trip, and nothing holds their order. */
export function parcelsToGo(box: Box, but?: string): Parcel[] {
  const taken = new Set(box.all('fleetTrip').flatMap((one) => (one.id !== but && (one.state === 'planned' || one.state === 'running') ? one.stops.flatMap((stop) => (stop.parcel && stop.state !== 'failed' ? [stop.parcel] : [])) : [])))
  return box.all('parcel').filter((one) => one.carrier === 'own' && (one.state === 'made' || isGoing(one)) && !taken.has(one.id)).sort((a, z) => a.at - z.at)
}
export const stopFor = (parcel: Parcel): StopWanted => ({ id: newId(), parcel: parcel.id, order: parcel.order, name: parcel.to.name, place: parcel.to.place ?? '' })

const stopsOf = (wanted: StopWanted[], had: readonly FleetStop[] = []): FleetStop[] => wanted.map((one, at) => {
  const was = had.find((each) => each.id === one.id)
  return { ...(was ?? { state: 'waiting' as const }), id: one.id, seq: at + 1, place: one.place.trim(), ...(one.parcel ? { parcel: one.parcel } : {}), ...(one.order ? { order: one.order } : {}), ...text('name', one.name) }
})
const tripOf = (box: Box, { vehicle, driver, on, note, stops }: TripWanted): FleetTrip => ({ id: newId(), number: nextTrip(box), vehicle, driver, on, state: 'planned', stops: stopsOf(stops), ...text('note', note), by: box.me, at: Date.now() })
/** Nobody can use a trip later that says neither where it went nor why. */
const aimless = ({ note, stops }: TripWanted): FleetNo | undefined => (note?.trim() || stops.length ? undefined : { is: 'purpose' })
const wrongTrip = (box: Box, was: FleetTrip | null, now: FleetTrip) => { const no = wrongFleetTrip(box, was, now, box.me); return no && withPapers(box, langOf(box), now, no) }

export function planTrip(box: Box, wanted: TripWanted): FleetTrip | FleetNo {
  const trip = tripOf(box, wanted)
  return aimless(wanted) ?? wrongTrip(box, null, trip) ?? box.put('fleetTrip', trip)
}
/** What is planned can be put right: who, when, where to and what for. The vehicle stays; another vehicle is another trip. */
export function changeTrip(box: Box, id: string, wanted: TripWanted): FleetTrip | FleetNo {
  const was = box.one('fleetTrip', id), { driver, on, note, stops } = wanted
  if (!was) return { is: 'over' }
  const now: FleetTrip = { ...was, driver, on, note: note?.trim() || undefined, stops: stopsOf(stops, was.stops) }
  return aimless(wanted) ?? wrongTrip(box, was, now) ?? box.put('fleetTrip', now)
}
/** What a trip lacks in papers today, in words: nothing where all is well. */
export const lacksPapers = (box: Box, vehicle: string, driver: string): string => { const car = box.one('vehicle', vehicle); return car ? tripPaperIssues(box, car, driver, dayKey(Date.now())).map((one) => issueSays(langOf(box), one)).join(', ') : '' }
/** A trip nobody wrote down before it was driven: planned and ended as one step, with what was missing in papers beside it. */
export function writeDriven(box: Box, wanted: TripWanted, { from, to }: { from: number; to: number }): FleetTrip | FleetNo {
  const at = Date.now(), plan = tripOf(box, wanted)
  plan.stops = plan.stops.map((stop) => ({ ...stop, state: 'delivered', doneAt: at, doneBy: box.me }))
  const done: FleetTrip = { ...plan, state: 'done', kmStart: from, startedAt: at, kmEnd: to, endedAt: at, ...text('warning', lacksPapers(box, wanted.vehicle, wanted.driver)) }
  const no = aimless(wanted) ?? wrongTrip(box, null, plan) ?? wrongTrip(box, plan, done)
  if (no) return no
  box.quietly(() => { for (const step of [plan, done]) box.put('fleetTrip', step) })
  return done
}
/** Out of the gate: the clock is read, and the parcels in the back are out for the door from then. */
export function startTrip(box: Box, id: string, { km, warning }: { km: number; warning?: string }): FleetNo | undefined {
  const was = box.one('fleetTrip', id)
  if (!was) return { is: 'over' }
  const now: FleetTrip = { ...was, state: 'running', kmStart: km, startedAt: Date.now(), ...text('warning', warning) }
  const no = wrongTrip(box, was, now)
  if (no) return no
  const go = was.stops.flatMap((stop) => { const parcel = box.one('parcel', stop.parcel); return parcel?.state === 'made' ? [parcel] : [] })
  for (const parcel of go) { const held = mayGo(box, parcel.id, 'out'); if (held) return { is: 'parcel', of: parcel.number, no: held } }
  box.quietly(() => { box.put('fleetTrip', now); for (const parcel of go) move(box, parcel.id, 'out') })
}
/** What became of one stop. A parcel that was not taken comes back to the shop, and the store says what it found. */
export function answerStop(box: Box, id: string, stop: string, { delivered, why }: { delivered: boolean; why?: string }): FleetNo | undefined {
  const was = box.one('fleetTrip', id), one = was?.stops.find((each) => each.id === stop)
  if (!was || !one || was.state !== 'running') return { is: 'over' }
  if (!delivered && !why?.trim()) return { is: 'why' }
  const parcel = box.one('parcel', one.parcel), to = delivered ? 'over' as const : 'back' as const, goes = !!parcel && (isGoing(parcel) || (parcel.state === 'made' && delivered))
  const held = goes ? mayGo(box, parcel.id, to) : undefined
  if (held) return { is: 'parcel', of: parcel!.number, no: held }
  const now: FleetTrip = { ...was, stops: was.stops.map((each) => (each.id === stop ? { ...each, state: delivered ? 'delivered' : 'failed', note: why?.trim() || undefined, doneAt: Date.now(), doneBy: box.me } : each)) }
  const no = wrongTrip(box, was, now)
  if (no) return no
  box.quietly(() => { box.put('fleetTrip', now); if (goes) move(box, parcel.id, to, why ? { why } : {}) })
}
/** Pressed the wrong one: only where no parcel went by it. */
export function reopenStop(box: Box, id: string, stop: string): FleetNo | undefined {
  const was = box.one('fleetTrip', id)
  if (was?.state !== 'running') return { is: 'over' }
  box.patch('fleetTrip', id, { stops: was.stops.map((each) => (each.id === stop && !each.parcel ? { ...each, state: 'waiting', note: undefined, doneAt: undefined, doneBy: undefined } : each)) })
}
export function finishTrip(box: Box, id: string, km: number): FleetNo | undefined {
  const was = box.one('fleetTrip', id)
  if (!was) return { is: 'over' }
  const now: FleetTrip = { ...was, state: 'done', kmEnd: km, endedAt: Date.now() }, no = wrongTrip(box, was, now)
  if (no) return no
  box.quietly(() => { box.put('fleetTrip', now) })
}
export function callOffTrip(box: Box, id: string, why: string): FleetNo | undefined {
  const was = box.one('fleetTrip', id)
  if (!was) return { is: 'over' }
  const now: FleetTrip = { ...was, state: 'cancelled', cancelWhy: why.trim(), endedAt: Date.now() }, no = wrongTrip(box, was, now)
  if (no) return no
  box.quietly(() => { box.put('fleetTrip', now) })
}

// ---- costs
export interface CostWanted { vehicle: string; trip?: string; kind: FleetCostKind; on: string; cents: number; currency: string; ml?: number; km?: number; fullTank?: boolean; note?: string; /** `kept:<id>`, as the picture field gives them. */ shots: string[] }

/** The pictures of a receipt as files of this cost, so that whoever sees the cost can open them. */
async function receipts(box: Box, cost: string, shots: string[]): Promise<{ files: Kept[]; papers: PaperAt[] }> {
  const at = Date.now()
  const files = await Promise.all(shots.map(async (ref, n): Promise<Kept> => {
    const id = ref.replace(/^kept:/, ''), blob = await box.source.openFile?.(id).catch(() => null)
    return { id, name: `${dayKey(at)}-${n + 1}.jpg`, folder: null, type: blob?.type || 'image/webp', size: blob?.size ?? 0, by: box.me, at, of: `fleetCost/${cost}` }
  }))
  return { files, papers: files.map((one) => ({ id: one.id, how: 'photo', by: box.me, at })) }
}
const asWritten = (box: Box, id: string, { vehicle, trip, kind, on, cents, currency, ml, km, fullTank, note }: CostWanted): FleetCost => {
  const at = Date.now(), mine = isOwner(box.one('person', box.me))
  return {
    id, vehicle, ...(trip ? { trip } : {}), kind, on, cents, currency, ...(kind === 'fuel' ? { ml: ml ?? 0, km: km ?? -1, fullTank: fullTank !== false } : km === undefined ? {} : { km }), ...text('note', note),
    // An owner's own money needs nobody's yes; anybody else's waits for one.
    ...(mine ? { state: 'approved', decided: { by: box.me, at, yes: true } } : { state: 'waiting' }), by: box.me, at,
  }
}
export async function writeCost(box: Box, wanted: CostWanted): Promise<FleetCost | FleetNo> {
  const plain = asWritten(box, newId(), wanted), no = wrongFleetCost(box, null, plain, box.me, isOwner(box.one('person', box.me)))
  if (no) return no
  const { files, papers } = await receipts(box, plain.id, wanted.shots), cost: FleetCost = papers.length ? { ...plain, papers } : plain
  box.quietly(() => { for (const one of files) box.put('file', one); box.put('fleetCost', cost) })
  return cost
}
/** The receipt turned up later. */
export async function addReceipt(box: Box, id: string, shots: string[]): Promise<FleetNo | undefined> {
  const { files, papers } = await receipts(box, id, shots), was = box.one('fleetCost', id)
  if (!was) return { is: 'answered' }
  box.quietly(() => { for (const one of files) box.put('file', one); box.put('fleetCost', { ...was, papers: [...(was.papers ?? []), ...papers] }) })
}
/** Yes or no from an owner, or taken back by whoever wrote it. It is an answer: undo does not take it back. */
export function answerCost(box: Box, id: string, yes: boolean, why = ''): FleetNo | undefined {
  const was = box.one('fleetCost', id)
  if (!was) return { is: 'answered' }
  const now: FleetCost = { ...was, state: yes ? 'approved' : 'declined', decided: { by: box.me, at: Date.now(), yes, ...text('why', why) } }, no = wrongFleetCost(box, was, now, box.me, isOwner(box.one('person', box.me)))
  if (no) return no
  box.quietly(() => { box.put('fleetCost', now) })
}

// ---- vehicles and their papers
export interface VehicleWanted { plate: string; name: string; kind: Vehicle['kind']; driver?: string; startKm: number; note?: string }
export function writeVehicle(box: Box, id: string | undefined, { plate, name, kind, driver, startKm, note }: VehicleWanted): Vehicle | FleetNo {
  const was = box.one('vehicle', id) ?? null, said = { plate: normPlate(plate), name: name.trim(), kind, driver: driver || undefined, note: note?.trim() || undefined }
  const now: Vehicle = was ? { ...was, ...said } : { id: newId(), plate: said.plate, name: said.name, kind, ...(driver ? { driver } : {}), startKm, state: 'active', papers: [], ...text('note', note), by: box.me, at: Date.now() }
  return wrongVehicle(box, was, now, box.me) ?? box.put('vehicle', now)
}
export function turnVehicle(box: Box, id: string, state: Vehicle['state']): FleetNo | undefined {
  const was = box.one('vehicle', id)
  if (!was) return { is: 'vehicle' }
  const now = { ...was, state }, no = wrongVehicle(box, was, now, box.me)
  if (no) return no
  box.put('vehicle', now)
}
export type PaperWanted = Pick<VehiclePaper, 'kind' | 'expires'> & Partial<Pick<VehiclePaper, 'number' | 'issued' | 'driver' | 'note'>>
/** A new one stands beside the old one, and the one that is good the longest counts: what ran out can still be read. */
export function writePaper(box: Box, id: string, { kind, expires, number, issued, driver, note }: PaperWanted): VehiclePaper | FleetNo {
  const was = box.one('vehicle', id)
  if (!was) return { is: 'vehicle' }
  const paper: VehiclePaper = { id: newId(), kind, expires, ...text('number', number), ...text('issued', issued), ...(kind === 'licence' && driver ? { driver } : {}), ...text('note', note), by: box.me, at: Date.now() }
  const now = { ...was, papers: [...was.papers, paper] }, no = wrongVehicle(box, was, now, box.me)
  if (no) return no
  box.put('vehicle', now)
  return paper
}
export function dropPaper(box: Box, id: string, paper: string): FleetNo | undefined {
  const was = box.one('vehicle', id)
  if (!was) return { is: 'vehicle' }
  box.put('vehicle', { ...was, papers: was.papers.filter((one) => one.id !== paper) })
}
