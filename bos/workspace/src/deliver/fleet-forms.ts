// origin: siso build. What somebody writes down about the fleet, before it is saved: where each form starts, what it leaves out, and what is sent. A change to
// any field takes the last no away. The pages only draw these.
import { useState, type FormEvent } from 'react'
import { toDateKey } from '@siso-blocks/bos/ui'
import { useBox, useHouse } from '../base/box.ts'
import { newId, type Parcel } from '../base/model.ts'
import { formatNumber } from '../base/words.ts'
import { changeTrip, lacksPapers, parcelsToGo, planTrip, stopFor, writeCost, writeDriven, writePaper, writeVehicle, type StopWanted } from './fleet-acts.ts'
import { DEFAULT_MAX_TRIP_KM, DEFAULT_REQUIRED_PAPERS, DEFAULT_WARN_DAYS, PAPER_KINDS } from './fleet.ts'
import { useF } from './fleet-say.ts'
import { kmOf, mlOf, useStep } from './fleet-step.ts'
import { useDrivers, useFleet } from './fleet-use.ts'
import type { FleetCost, FleetCostKind, FleetTrip, PaperKind, Vehicle, VehiclePaper } from './kinds.ts'
import { fill, typedCents } from './say.ts'

/** What is written so far, and the ways to change one part of it: `set` anything, `tidy` the same thing written better, `pick` one of a few (never none), `date` a day. */
function useDraft<T extends object>(first: () => T, changed: () => void) {
  const [is, setIs] = useState(first)
  const tidy = <K extends keyof T>(key: K) => (to: T[K]) => setIs((was) => ({ ...was, [key]: to })), set = <K extends keyof T>(key: K) => (to: T[K]) => { tidy(key)(to); changed() }
  return {
    is, set, tidy,
    pick: (key: keyof T) => (to: string) => { if (to) set(key)(to as T[keyof T]) },
    date: (key: keyof T, empty = false) => (to: Date | undefined) => { if (to || empty) set(key)((to ? toDateKey(to) : '') as T[keyof T]) },
  }
}
/** A no is no use below the fold: the first thing it is about comes into view, and a box is ready to be typed in. */
const toWrong = (form: HTMLElement) => {
  const box = form.querySelector<HTMLElement>('[aria-invalid="true"]'), said = box ?? form.querySelector<HTMLElement>('[role="alert"]')
  said?.scrollIntoView?.({ block: 'center' }); box?.focus({ preventScroll: true })
}
const sent = (save: () => Promise<boolean> | false) => (event: FormEvent<HTMLFormElement>) => {
  event.preventDefault(); const form = event.currentTarget
  void Promise.resolve(save()).then((went) => { if (!went) setTimeout(() => toWrong(form), 0) })
}

/** A cost, from the trip or the vehicle somebody came from, or from the one they drive now. */
export function useCostForm(from: string | undefined, onDone: (id: string) => void) {
  const box = useBox(), house = useHouse(), { currency } = house, t = useF(), fleet = useFleet(), step = useStep(), given = box.one('fleetTrip', from), came = given?.vehicle ?? box.one('vehicle', from)?.id
  const cars = fleet.cars.filter((car) => car.one.state !== 'retired'), usual = cars.find((car) => car.trip?.driver === box.me) ?? cars.find((car) => car.one.driver === box.me) ?? cars[0], [sure, setSure] = useState(false)
  const draft = useDraft(() => ({ kind: 'fuel' as FleetCostKind, vehicle: came ?? usual?.one.id ?? '', trip: given?.id ?? (came ? undefined : usual?.trip?.id) ?? '', amount: '', litres: '', clock: '', full: true, on: fleet.today, note: '', shots: [] as string[] }), () => { setSure(false); step.clear() }), { is } = draft
  const car = cars.find((one) => one.one.id === is.vehicle), trips = fleet.trips.filter((one) => one.vehicle === is.vehicle && one.state !== 'cancelled').slice(0, 6), fuel = is.kind === 'fuel'
  const save = sent(() => {
    // A slip of one figure would stand in the way of every trip after it, so it is asked for twice.
    const km = kmOf(is.clock), far = fuel && car ? km - car.km : 0
    if (far > (house.fleet?.maxTripKm ?? DEFAULT_MAX_TRIP_KM) && !sure) { setSure(true); step.say(fill(t.farKm, { n: formatNumber(far) }), 'meter'); return false }
    return step.run<FleetCost>({
      act: () => writeCost(box, { vehicle: is.vehicle, ...(is.trip ? { trip: is.trip } : {}), kind: is.kind, on: is.on, cents: typedCents(is.amount, currency) ?? 0, currency, ...(fuel ? { ml: mlOf(is.litres), km: Number.isNaN(km) ? -1 : km, fullTank: is.full } : {}), note: is.note, shots: is.shots }),
      stands: (made) => !!box.one('fleetCost', made.id), says: (made) => (made.state === 'waiting' ? t.sent : t.kept), then: (made) => onDone(made.id),
    })
  })
  /** The box writes "62" as "62.00" when it is left. That is no change, so what was said about another box stays. */
  const amount = (to: string) => (typedCents(to, currency) === typedCents(is.amount, currency) ? draft.tidy : draft.set)('amount')(to)
  /** Another vehicle: a trip of the last one cannot be meant any more. */
  const vehicle = (to: string) => { if (to) { draft.set('trip')(''); draft.set('vehicle')(to) } }
  return { ...draft, amount, vehicle, step, save, cars, car, trips, fuel, currency, today: fleet.today, owner: fleet.may.owner }
}

/** A trip that is planned, changed, or written down after it was driven. */
export function useTripForm(id: string | undefined, onDone: (id: string) => void) {
  const box = useBox(), was = box.one('fleetTrip', id), t = useF(), fleet = useFleet(), drivers = useDrivers(), step = useStep()
  const cars = fleet.cars.filter((car) => car.one.state === 'active' || car.one.id === was?.vehicle), usual = cars.find((car) => car.one.driver === box.me) ?? cars[0]
  const draft = useDraft(() => ({ driven: false, vehicle: was?.vehicle ?? usual?.one.id ?? '', driver: was?.driver ?? usual?.one.driver ?? (drivers.all.some((one) => one.id === box.me) ? box.me : ''), on: was?.on ?? fleet.today, note: was?.note ?? '', stops: (was?.stops ?? []) as StopWanted[], from: '', end: '' }), step.clear), { is } = draft
  // A parcel is answered at the door, so a trip that is over already takes no parcels.
  const stops = is.driven ? is.stops.filter((stop) => !stop.parcel) : is.stops
  const save = sent(() => {
    const wanted = { vehicle: is.vehicle, driver: is.driver, on: is.on, note: is.note, stops }
    return step.run<FleetTrip>({
      act: () => (id ? changeTrip(box, id, wanted) : is.driven ? writeDriven(box, wanted, { from: is.from.trim() ? kmOf(is.from) : NaN, to: kmOf(is.end) }) : planTrip(box, wanted)),
      stands: (made) => box.one('fleetTrip', made.id)?.state === made.state, says: id ? t.changed : is.driven ? (made) => fill(t.finished, { n: formatNumber(made.kmEnd! - made.kmStart!) }) : t.planned, then: (made) => onDone(made.id),
    })
  })
  /** Another vehicle comes with whoever usually drives it. */
  const vehicle = (to: string) => { const driver = cars.find((one) => one.one.id === to)?.one.driver; draft.pick('vehicle')(to); if (driver) draft.set('driver')(driver) }
  /** Pressing the one that is chosen already leaves it chosen. */
  const when = (to: string) => { if (to) draft.set('driven')(to === 'driven') }
  return { ...draft, vehicle, when, stops, step, save, cars, car: cars.find((one) => one.one.id === is.vehicle), today: fleet.today, /** It was driven without them: the form says so before it is saved. */ lacks: is.driven && is.driver ? lacksPapers(box, is.vehicle, is.driver) : '', parcels: is.driven ? [] : parcelsToGo(box, id), closed: !!id && was?.state !== 'planned' }
}
/** The places of a trip in the order they are driven, and the parcels that are not on it yet. */
export function useStops(stops: StopWanted[], parcels: Parcel[], onChange: (stops: StopWanted[]) => void) {
  const [place, setPlace] = useState('')
  return {
    place, setPlace, left: parcels.filter((one) => !stops.some((stop) => stop.parcel === one.id)),
    take: (parcel: Parcel) => onChange([...stops, stopFor(parcel)]),
    up: (at: number) => { const next = [...stops]; [next[at - 1], next[at]] = [next[at]!, next[at - 1]!]; onChange(next) },
    drop: (id: string) => onChange(stops.filter((one) => one.id !== id)),
    add: () => { if (place.trim()) { onChange([...stops, { id: newId(), place: place.trim() }]); setPlace('') } },
  }
}

export function useVehicleForm(id: string | undefined, onDone: (id: string) => void) {
  const box = useBox(), was = box.one('vehicle', id), t = useF(), step = useStep()
  const draft = useDraft(() => ({ kind: (was?.kind ?? 'van') as Vehicle['kind'], plate: was?.plate ?? '', name: was?.name ?? '', driver: was?.driver ?? '', km: '', note: was?.note ?? '' }), step.clear), { is } = draft
  const save = sent(() => step.run<Vehicle>({ act: () => writeVehicle(box, id, { plate: is.plate, name: is.name, kind: is.kind, driver: is.driver, startKm: kmOf(is.km), note: is.note }), stands: (made) => box.one('vehicle', made.id)?.plate === made.plate, says: id ? t.saved : t.added, then: (made) => onDone(made.id) }))
  // One rule covers the plate and the name: it is said under the one that is empty.
  const empty = step.wrong('plate'), noPlate = !is.plate.trim()
  return { ...draft, was, step, save, wrong: { plate: step.wrong('twin') ?? (noPlate ? empty : undefined), name: !noPlate && !is.name.trim() ? empty : undefined } }
}

export function usePaperForm(id: string, first: PaperKind | undefined, whose: string | undefined, onDone: () => void) {
  const box = useBox(), one = box.one('vehicle', id), t = useF(), { today } = useFleet(), step = useStep()
  const draft = useDraft(() => ({ kind: first ?? ((whose ? 'licence' : 'registration') as PaperKind), driver: whose ?? one?.driver ?? '', until: '', issued: '', number: '', note: '' }), step.clear), { is } = draft
  const save = sent(() => step.run<VehiclePaper>({ act: () => writePaper(box, id, { kind: is.kind, expires: is.until, number: is.number, issued: is.issued, driver: is.driver, note: is.note }), stands: (made) => !!box.one('vehicle', id)?.papers.some((paper) => paper.id === made.id), says: t.paperSaved, then: onDone }))
  return { ...draft, one, step, save, /** It may be written down, but it helps nobody any more. */ over: !!is.until && is.until < today }
}

export const NEEDED = PAPER_KINDS.filter((one) => one !== 'licence' && one !== 'other')
const between = (n: number, most: number) => Number.isSafeInteger(n) && n >= 1 && n <= most
/** What an owner sets once for the fleet. */
export function useRulesForm(onDone: () => void) {
  const box = useBox(), { fleet: had } = useHouse(), t = useF(), { may } = useFleet(), step = useStep(), [seen, setSeen] = useState(false)
  const draft = useDraft(() => ({ need: [...(had?.requiredPapers ?? DEFAULT_REQUIRED_PAPERS)] as string[], mode: (had?.paperMode ?? 'block') as 'block' | 'warn', warn: String(had?.warnDays ?? DEFAULT_WARN_DAYS), most: String(had?.maxTripKm ?? DEFAULT_MAX_TRIP_KM) }), step.clear), { is } = draft
  const days = kmOf(is.warn), km = kmOf(is.most), good = { days: between(days, 365), km: between(km, 10_000) }
  const save = sent(() => {
    setSeen(true)
    if (!good.days || !good.km) return false
    const fleet = { ...had, requiredPapers: NEEDED.filter((one) => is.need.includes(one)) as PaperKind[], paperMode: is.mode, warnDays: days, maxTripKm: km }
    return step.run({ act: () => { box.patch('house', 'house', { fleet }) }, stands: () => JSON.stringify(box.one('house', 'house')?.fleet) === JSON.stringify(fleet), says: t.rulesSaved, then: onDone })
  })
  return { ...draft, may: may.rules, step, save, wrong: { days: seen && !good.days ? t.badDays : undefined, km: seen && !good.km ? t.badKm : undefined } }
}
