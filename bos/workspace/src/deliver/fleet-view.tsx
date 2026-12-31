// origin: siso build. The shop's own vehicles inside Deliveries: what waits for a yes, the trips, what they cost, and each vehicle with its clock and papers.
// The address says what is open: deliver/fleet/plan, /trip/<id>, /pay, /cost/<id>, /add, /vehicle/<id>, /rules.
import { useState, type ReactNode } from 'react'
import { Bus, Car as CarIcon, Motorbike, ReceiptText, Truck } from 'lucide-react'
import { Button } from '@siso-blocks/bos/ui'
import { MoreMenu } from '@siso-blocks/bos/desk'
import { Top, Two } from '../base/list.tsx'
import { Nothing } from '../base/nothing.tsx'
import { Opened } from '../base/opened.tsx'
import { useBox, useHouse, usePeople } from '../base/box.ts'
import { formatNumber, go, to } from '../base/words.ts'
import { answerCost } from './fleet-acts.ts'
import { CostPage, WriteCost } from './fleet-cost.tsx'
import { CostLine, Stands, TripLine } from './fleet-lines.tsx'
import { SetRules } from './fleet-rules.tsx'
import { said, toneOf, useF } from './fleet-say.ts'
import { useStep } from './fleet-step.ts'
import { TripPage, WriteTrip } from './fleet-trip.tsx'
import { useFleet, type Car, type Fleet } from './fleet-use.ts'
import { VehiclePage, WritePaper, WriteVehicle } from './fleet-vehicle.tsx'
import type { FleetCost, PaperKind, Vehicle } from './kinds.ts'
import { day, fill } from './say.ts'
import { useMoney } from './use.ts'

const KINDS: Record<Vehicle['kind'], ReactNode> = { van: <Bus />, truck: <Truck />, bike: <Motorbike />, other: <CarIcon /> }
const home = () => go('deliver', 'fleet')

export function FleetPage({ path }: { path: string[] }) {
  const fleet = useFleet(), t = useF()
  return (
    <>
      {fleet.cars.length ? <Board fleet={fleet} /> : (
        <Nothing under scene="out-for-delivery" title={t.none} line={fleet.may.vehicle ? t.noneLine : t.noneMember}>{fleet.may.vehicle ? <Button onClick={() => go('deliver', 'fleet', 'add')}>{t.addVehicle}</Button> : null}</Nothing>
      )}
      <OpenedHere path={path} />
    </>
  )
}
/** The two things a driver comes for, and under the dots what an owner sets once. It stands beside the name of the page. */
export function FleetDo() {
  const { cars, may } = useFleet(), t = useF()
  return cars.length ? (
    <>
      {may.trip ? <Button onClick={() => go('deliver', 'fleet', 'plan')}>{t.newTrip}</Button> : null}
      <MoreMenu label={t.more} items={[may.cost && { id: 'cost', label: t.newCost, onSelect: () => go('deliver', 'fleet', 'pay') }, may.vehicle && { id: 'add', label: t.addVehicle, onSelect: () => go('deliver', 'fleet', 'add') }, may.rules && { id: 'rules', label: t.rules, onSelect: () => go('deliver', 'fleet', 'rules') }]} />
    </>
  ) : null
}

function Board({ fleet }: { fleet: Fleet }) {
  const t = useF(), road = fleet.open.filter((one) => one.state === 'running').length
  return (
    <div className="ws-dlv-part ws-flt">
      <Top figure={String(fleet.open.length)} says={fill(t.tripsOpen, { n: fleet.open.length })} apart parts={[
        { id: 'road', sum: road, shown: String(road), says: t.partRoad, tone: 'info' },
        { id: 'asks', sum: fleet.asks.length, shown: String(fleet.asks.length), says: t.partAsks, tone: 'warn' },
        { id: 'due', sum: fleet.due, shown: String(fleet.due), says: t.partPapers, tone: 'crit' },
      ]} />
      {fleet.asks.length ? <Asks list={fleet.asks} /> : null}
      <Some title={t.trips} none={t.noTrips} all={fleet.trips} row={(one) => <TripLine key={one.id} one={one} />} />
      <Some title={t.costs} none={t.noCosts} all={fleet.costs} row={(one) => <CostLine key={one.id} one={one} />} does={fleet.may.cost ? <Button size="sm" variant="outline" onClick={() => go('deliver', 'fleet', 'pay')}>{t.newCost}</Button> : null} />
      <Some title={t.vehicles} none={t.none} all={fleet.cars} row={(car) => <CarLine key={car.one.id} car={car} />} />
    </div>
  )
}
const FIRST = 8
/** A list that begins short: the newest ones, and all of them when somebody asks. */
function Some<T>({ title, none, all, row, does }: { title: string; none: string; all: T[]; row: (one: T) => ReactNode; does?: ReactNode }) {
  const t = useF(), [open, setOpen] = useState(false), shown = open ? all : all.slice(0, FIRST)
  return (
    <section className="ws-flt-part" aria-label={title}>
      <header><h2 className="ws-dlv-h">{title}</h2>{does}</header>
      {shown.length ? <ul className="ws-dlv-files">{shown.map(row)}</ul> : <p className="ws-dlv-soft">{none}</p>}
      {shown.length < all.length ? <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>{fill(t.showAll, { n: formatNumber(all.length) })}</Button> : null}
    </section>
  )
}

function Asks({ list }: { list: FleetCost[] }) {
  const t = useF()
  return <section className="ws-dlv-back ws-flt-asks" aria-label={t.asks}><h2>{t.asks}</h2><ul>{list.map((one) => <Ask key={one.id} one={one} />)}</ul></section>
}
/** One cost with its answer beside it. A no asks why, on the page of the cost. */
function Ask({ one }: { one: FleetCost }) {
  const box = useBox(), t = useF(), { lang } = useHouse(), money = useMoney(), people = usePeople(), step = useStep(), car = box.one('vehicle', one.vehicle)
  const yes = () => void step.run({ act: () => answerCost(box, one.id, true), stands: () => box.one('fleetCost', one.id)?.state === 'approved', says: t.approved })
  return (
    <li>
      <a href={to('deliver', 'fleet', 'cost', one.id)}><Two mark={<ReceiptText />} top={<>{said(lang, 'cost', one.kind)} · {money(one.cents, one.currency)}</>} under={[people.get(one.by)?.name, car?.name, day(one.on), one.papers?.length ? t.withPicture : t.noReceipt.replace(/\.$/, ''), one.note].filter(Boolean).join(' · ')} /></a>
      <span className="ws-dlv-do">
        <Button size="sm" disabled={step.busy} onClick={yes}>{t.approve}</Button>
        <Button size="sm" variant="outline" disabled={step.busy} onClick={() => go('deliver', 'fleet', 'cost', one.id, 'no')}>{t.reject}</Button>
      </span>
      {step.stop ? <p className="ws-dlv-soft text-crit" role="alert">{step.stop.says}</p> : null}
    </li>
  )
}

function CarLine({ car: { one, km, per100, due, trip } }: { car: Car }) {
  const t = useF(), { lang } = useHouse(), use = trip ? { tone: toneOf('trip', 'running'), says: said(lang, 'trip', 'running') } : { tone: toneOf('use', one.state), says: said(lang, 'use', one.state) }
  return (
    <li><a href={to('deliver', 'fleet', 'vehicle', one.id)}>
      <Two mark={KINDS[one.kind]} top={one.name} under={[one.plate, fill(t.distance, { n: formatNumber(km) }), per100 === null ? '' : fill(t.usesValue, { n: formatNumber(per100) })].filter(Boolean).join(' · ')} />
      <span className="ws-dlv-end"><Stands tone={use.tone}>{use.says}</Stands>{due.length ? <small className="text-crit">{due.length} {t.partPapers}</small> : null}</span>
    </a></li>
  )
}

function OpenedHere({ path: [at, id = '', more, kind, driver] }: { path: string[] }) {
  const box = useBox(), t = useF()
  if (!at) return null
  const trip = () => go('deliver', 'fleet', 'trip', id), vehicle = () => go('deliver', 'fleet', 'vehicle', id), up = more && at === 'vehicle' ? vehicle : more === 'change' ? trip : home
  const pages: Record<string, () => { title: string; page: ReactNode }> = {
    plan: () => ({ title: t.newTrip, page: <WriteTrip onDone={(made) => go('deliver', 'fleet', 'trip', made)} /> }),
    trip: () => ({ title: box.one('fleetTrip', id)?.number ?? t.trip, page: more === 'change' ? <WriteTrip key={id} id={id} onDone={trip} /> : <TripPage key={id} id={id} onDone={home} /> }),
    pay: () => ({ title: t.newCost, page: <WriteCost key={id} from={id} onDone={(made) => go('deliver', 'fleet', 'cost', made)} /> }),
    cost: () => ({ title: t.cost, page: <CostPage key={id} id={id} no={more === 'no'} onDone={home} /> }),
    add: () => ({ title: t.addVehicle, page: <WriteVehicle onDone={(made) => go('deliver', 'fleet', 'vehicle', made)} /> }),
    vehicle: () => ({ title: more === 'paper' ? t.addPaper : more === 'change' ? box.one('vehicle', id)?.name ?? t.vehicle : t.vehicle, page: more === 'change' ? <WriteVehicle key={id} id={id} onDone={vehicle} /> : more === 'paper' ? <WritePaper key={`${id} ${kind} ${driver}`} id={id} onDone={vehicle} {...(kind ? { kind: kind as PaperKind } : {})} {...(driver ? { driver } : {})} /> : <VehiclePage key={id} id={id} onDone={home} /> }),
    rules: () => ({ title: t.rules, page: <SetRules onDone={home} /> }),
  }
  const shown = pages[at]?.()
  return shown ? <Opened open onClose={up} title={shown.title}>{shown.page}</Opened> : null
}
