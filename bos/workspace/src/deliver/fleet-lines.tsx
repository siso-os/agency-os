// origin: siso build. A trip and a cost of the shop's own vehicles as one line of a list, the same wherever they stand: on the page of the fleet, of a trip, of a vehicle.
import { useState, type ReactNode } from 'react'
import { ReceiptText, Route } from 'lucide-react'
import { Button } from '@siso-blocks/bos/ui'
import { Chips } from '@siso-blocks/bos/desk'
import { TONE } from '../base/glyph.tsx'
import { Two } from '../base/list.tsx'
import { useBox, useHouse, usePeople } from '../base/box.ts'
import type { Tone } from '../base/model.ts'
import { formatNumber, to } from '../base/words.ts'
import { said, toneOf, useF } from './fleet-say.ts'
import { useDrivers } from './fleet-use.ts'
import type { FleetCost, FleetTrip } from './kinds.ts'
import { day, fill } from './say.ts'
import { useMoney } from './use.ts'

/** How it stands: a dot in its colour and the word. */
export const Stands = ({ tone, children }: { tone: Tone; children: ReactNode }) => <span className="ws-dlv-state" style={TONE[tone]}>{children}</span>
/** Who drives. A few people: all of them. More: the ones who drive, and everybody else behind one press. */
export function Drivers({ label, value, none, error, onPick }: { label: string; value: string; /** The words for nobody, where nobody will do. */ none?: string; error?: string; onPick: (id: string) => void }) {
  const t = useF(), { all, near } = useDrivers(), [open, setOpen] = useState(false), many = all.length > 8, list = !many || open ? all : all.filter((one) => near.includes(one) || one.id === value)
  return (
    <fieldset><legend>{label}</legend>
      <Chips label={label} value={value} {...(none ? { all: none } : {})} onValueChange={onPick} options={list.map((one) => ({ value: one.id, label: one.name }))} />
      {many ? <span><Button type="button" size="sm" variant="ghost" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? t.fewer : t.everybody}</Button></span> : null}
      {error ? <p className="ws-dlv-soft text-crit" role="alert">{error}</p> : null}
    </fieldset>
  )
}
export function TripLine({ one }: { one: FleetTrip }) {
  const box = useBox(), t = useF(), { lang } = useHouse(), people = usePeople(), car = box.one('vehicle', one.vehicle), told = one.stops.filter((stop) => stop.state !== 'waiting').length
  const stops = !one.stops.length ? '' : one.state === 'running' ? fill(t.stopsDone, { a: told, n: one.stops.length }) : fill(t.stops, { n: one.stops.length })
  return (
    <li><a href={to('deliver', 'fleet', 'trip', one.id)}>
      <Two mark={<Route />} top={one.note ?? one.stops.map((stop) => stop.name || stop.place).join(', ')} under={[one.number, day(one.on), people.get(one.driver)?.name, car?.name, stops].filter(Boolean).join(' · ')} />
      <span className="ws-dlv-end">{one.kmEnd !== undefined && one.kmStart !== undefined ? <b>{fill(t.distance, { n: formatNumber(one.kmEnd - one.kmStart) })}</b> : null}<Stands tone={toneOf('trip', one.state)}>{said(lang, 'trip', one.state)}</Stands></span>
    </a></li>
  )
}
export function CostLine({ one }: { one: FleetCost }) {
  const box = useBox(), { lang } = useHouse(), money = useMoney(), people = usePeople(), car = box.one('vehicle', one.vehicle)
  return (
    <li><a href={to('deliver', 'fleet', 'cost', one.id)}>
      <Two mark={<ReceiptText />} top={said(lang, 'cost', one.kind)} under={[day(one.on), car?.name, people.get(one.by)?.name, one.note].filter(Boolean).join(' · ')} />
      <span className="ws-dlv-end"><b>{money(one.cents, one.currency)}</b><Stands tone={toneOf('answer', one.state)}>{said(lang, 'answer', one.state)}</Stands></span>
    </a></li>
  )
}
