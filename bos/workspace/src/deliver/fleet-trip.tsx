// origin: siso build. One trip: written down before it is driven or after, and then followed. A driver sees where to go next with one press to call and one to
// the map; what stands in the way (a paper, photos of a place) is said before the gate, with the way to put it right.
import type { ReactNode } from 'react'
import { ArrowUp, Ban, MapPin, Pencil, Phone, Plus, ReceiptText, X } from 'lucide-react'
import { Button, DateField, Field, Input } from '@siso-blocks/bos/ui'
import { ActionFoot, Chips, MoreMenu, Notice, Paper, PaperHead } from '@siso-blocks/bos/desk'
import { useHouse, usePeople } from '../base/box.ts'
import { Two } from '../base/list.tsx'
import type { Parcel } from '../base/model.ts'
import { NotHere } from '../base/nothing.tsx'
import { ThingFoot } from '../base/thing-foot.tsx'
import { formatNumber, go, to } from '../base/words.ts'
import type { StopWanted } from './fleet-acts.ts'
import { useStopSteps, useTripSteps, type Doing } from './fleet-doing.ts'
import { useStops, useTripForm } from './fleet-forms.ts'
import { said, toneOf, useF } from './fleet-say.ts'
import { useTrip, type TripView } from './fleet-use.ts'
import { CostLine, Drivers, Stands } from './fleet-lines.tsx'
import type { FleetStop, FleetTrip } from './kinds.ts'
import { dateOf, day, fill } from './say.ts'

/** The clock of a vehicle, with what it said last under the box. */
export function Clock({ label, value, onValueChange, last, error, autoFocus }: { label: string; value: string; onValueChange: (to: string) => void; last?: number; error?: string; autoFocus?: boolean }) {
  const t = useF()
  return <Field label={label} help={last === undefined ? undefined : fill(t.kmHelp, { n: formatNumber(last) })} error={error}>{(props) => <Input {...props} inputMode="numeric" autoComplete="off" value={value} autoFocus={autoFocus} onChange={(event) => onValueChange(event.target.value)} />}</Field>
}

export function WriteTrip({ id, onDone }: { id?: string; onDone: (id: string) => void }) {
  const t = useF(), { is, set, pick, date, vehicle, stops, step, save, cars, car, today, parcels, lacks, when, closed } = useTripForm(id, onDone), rest = step.rest('purpose', 'start', 'low', 'end', 'back', 'far')
  if (id && closed) return <NotHere bare title={t.gone} onBack={() => onDone(id)} backLabel={t.trip} />
  return (
    <form className="ws-dlv-form" onSubmit={save} noValidate>
      {id ? null : <Chips label={t.when} value={is.driven ? 'driven' : 'ahead'} onValueChange={when} options={[{ value: 'ahead', label: t.ahead }, { value: 'driven', label: t.driven }]} />}
      {id ? null : <fieldset><legend>{t.vehicle}</legend><Chips label={t.vehicle} value={is.vehicle} onValueChange={vehicle} options={cars.map(({ one }) => ({ value: one.id, label: `${one.name} · ${one.plate}` }))} /></fieldset>}
      <Drivers label={t.driver} value={is.driver} onPick={pick('driver')} />
      {lacks ? <Notice tone="warn">{fill(t.lacks, { w: lacks })}</Notice> : null}
      <DateField label={t.dayOut} value={dateOf(is.on)} {...(is.driven ? { maxDate: dateOf(today) } : {})} onChange={date('on')} />
      <Field label={t.purpose} help={t.purposeHelp} error={step.wrong('purpose')}>{(props) => <Input {...props} value={is.note} maxLength={200} onChange={(event) => set('note')(event.target.value)} />}</Field>
      {is.driven ? <div className="ws-dlv-pair"><Clock label={t.kmFrom} value={is.from} onValueChange={set('from')} {...(car ? { last: car.km } : {})} error={step.wrong('start', 'low')} /><Clock label={t.kmTo} value={is.end} onValueChange={set('end')} error={step.wrong('end', 'back', 'far')} /></div> : null}
      <Stops stops={stops} parcels={parcels} onChange={set('stops')} asks={!is.driven} />
      <Papers stop={step.stop?.is} vehicle={is.vehicle} />
      <ActionFoot stick {...(rest ? { note: rest } : {})}><Button type="submit" disabled={step.busy}>{step.busy ? t.busy : t.plan}</Button></ActionFoot>
    </form>
  )
}
/** A trip that was refused for a paper has the way to that paper right there. */
function Papers({ stop, vehicle }: { stop: string | undefined; vehicle: string }) {
  const t = useF()
  return stop === 'papers' || stop === 'warn' ? <div><Button type="button" variant="outline" size="sm" onClick={() => go('deliver', 'fleet', 'vehicle', vehicle)}>{t.putRight}</Button></div> : null
}
/** Where it goes, in the order it is driven: our own parcels with one press, and any other address by hand. */
function Stops({ stops, parcels, asks, onChange }: { stops: StopWanted[]; parcels: Parcel[]; asks: boolean; onChange: (stops: StopWanted[]) => void }) {
  const t = useF(), { place, setPlace, left, take, up, drop, add } = useStops(stops, parcels, onChange), nameOf = (stop: StopWanted) => stop.name || stop.place
  return (
    <>
      <section className="ws-dlv-in" aria-label={t.stopsTitle}><h3>{t.stopsTitle}</h3>
        {stops.length ? <><p className="ws-dlv-soft">{t.stopsHelp}</p><ol className="ws-flt-stops">{stops.map((stop, at) => (
          <li key={stop.id}><Two mark={<b>{at + 1}</b>} top={nameOf(stop)} under={stop.name ? stop.place : undefined} />
            <span className="ws-dlv-do">{at ? <Button type="button" size="icon-sm" variant="ghost" aria-label={fill(t.up, { n: nameOf(stop) })} onClick={() => up(at)}><ArrowUp aria-hidden="true" /></Button> : null}<Button type="button" size="icon-sm" variant="ghost" aria-label={fill(t.drop, { n: nameOf(stop) })} onClick={() => drop(stop.id)}><X aria-hidden="true" /></Button></span></li>
        ))}</ol></> : <p className="ws-dlv-soft">{t.noStops}</p>}
      </section>
      {asks ? <section className="ws-dlv-in" aria-label={t.parcels}><h3>{t.parcels}</h3>
        {left.length ? <ul>{left.map((one) => <li key={one.id}><Two top={one.to.name} under={[one.number, one.to.place].filter(Boolean).join(' · ')} /><Button type="button" size="sm" variant="outline" aria-label={`${t.add}: ${one.to.name}`} onClick={() => take(one)}><Plus aria-hidden="true" />{t.add}</Button></li>)}</ul> : <p className="ws-dlv-soft">{t.noParcels}</p>}
      </section> : null}
      <div className="ws-flt-add"><Field label={t.otherPlace} help={t.otherHelp}>{(props) => <Input {...props} value={place} maxLength={200} onChange={(event) => setPlace(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); add() } }} />}</Field><Button type="button" variant="outline" disabled={!place.trim()} onClick={add}>{t.add}</Button></div>
    </>
  )
}

export function TripPage({ id, onDone }: { id: string; onDone: () => void }) {
  const view = useTrip(id), t = useF()
  return view ? <Whole view={view} /> : <NotHere bare title={t.gone} onBack={onDone} backLabel={t.back} />
}
function Whole({ view }: { view: TripView }) {
  const { one, car, km, waits, may, issues, block, held, costs } = view, t = useF(), { lang } = useHouse(), people = usePeople(), { step, doing, open, act, papers, stuck, clock, setClock, why, setWhy, knows, setKnows } = useTripSteps(view)
  const asks: Record<Doing, { button: string; body: ReactNode }> = {
    start: { button: t.start, body: <><Clock autoFocus label={t.startAsk} value={clock} onValueChange={setClock} last={km} error={step.wrong('start', 'low')} />{issues.length ? <label className="ws-flt-know"><input type="checkbox" checked={knows} onChange={(event) => setKnows(event.target.checked)} />{t.know}</label> : null}</> },
    finish: { button: t.finish, body: <Clock autoFocus label={t.finishAsk} value={clock} onValueChange={setClock} last={one.kmStart ?? km} error={step.wrong('end', 'back', 'far')} /> },
    off: { button: t.callOff, body: <Field label={t.callOffAsk} error={step.wrong('called')}>{(props) => <Input {...props} autoFocus value={why} maxLength={200} onChange={(event) => setWhy(event.target.value)} />}</Field> },
  }
  const ask = doing && asks[doing], rest = step.rest('start', 'low', 'end', 'back', 'far', 'called'), main = one.state === 'planned' ? 'start' as const : one.state === 'running' ? 'finish' as const : undefined, note = one.state === 'running' && waits ? fill(t.leftStops, { n: waits }) : undefined
  return (
    <Paper>
      <PaperHead name={one.note ?? one.number} state={<Stands tone={toneOf('trip', one.state)}>{said(lang, 'trip', one.state)}</Stands>} facts={[one.note ? one.number : null, day(one.on), people.get(one.driver)?.name]} />
      {one.state === 'planned' && issues.length ? <Notice tone={block ? 'crit' : 'warn'} action={car ? <Button size="sm" variant="outline" onClick={() => go('deliver', 'fleet', 'vehicle', car.id)}>{t.putRight}</Button> : undefined}>{block ? t.papersStop : t.papersWarn}: {papers}</Notice> : null}
      {held ? <Notice tone="crit" {...(held.order ? { action: <Button size="sm" variant="outline" onClick={() => go('orders', held.order!)}>{t.openOrder}</Button> } : {})}>{fill(t.siteStop, { n: held.name || held.place })}</Notice> : null}
      <dl className="ws-dlv-facts">
        <div><dt>{t.vehicle}</dt><dd>{car ? <a href={to('deliver', 'fleet', 'vehicle', car.id)}>{car.name} · {car.plate}</a> : one.vehicle}</dd></div>
        {one.kmStart === undefined ? null : <div><dt>{t.clock}</dt><dd>{formatNumber(one.kmStart)}{one.kmEnd === undefined ? null : <> → {formatNumber(one.kmEnd)} <b>{fill(t.distance, { n: formatNumber(one.kmEnd - one.kmStart) })}</b></>}</dd></div>}
        {one.cancelWhy ? <div><dt>{t.calledOff}</dt><dd>{one.cancelWhy}</dd></div> : null}
        {one.warning ? <div><dt>{t.papers}</dt><dd>{fill(one.startedAt === one.endedAt ? t.lacked : t.knew, { w: one.warning })}</dd></div> : null}
        <div><dt>{t.by}</dt><dd>{people.get(one.by)?.name}</dd></div>
      </dl>
      {one.stops.length ? <section className="ws-dlv-in" aria-label={t.stopsTitle}><h3>{t.stopsTitle}</h3><ol className="ws-flt-stops">{one.stops.map((stop, at) => <Stop key={stop.id} trip={one} stop={stop} n={at + 1} may={may && one.state === 'running'} />)}</ol></section> : null}
      {costs.length ? <section aria-label={t.tripCosts}><h3 className="ws-dlv-h">{t.tripCosts}</h3><ul className="ws-dlv-files">{costs.map((cost) => <CostLine key={cost.id} one={cost} />)}</ul></section> : null}
      {ask ? <form id="ws-flt-ask" className="ws-dlv-ask" onSubmit={(event) => { event.preventDefault(); act() }}>{ask.body}</form> : null}
      {!ask && rest ? <p className="ws-dlv-soft text-crit" role="alert">{rest}</p> : null}
      {may || ask ? <ThingFoot asks={!!ask} className="ws-dlv-foot" {...((ask ? rest : note) ? { note: ask ? rest : note } : {})}>
        {ask ? <Button variant="ghost" disabled={step.busy} onClick={() => open()}>{t.cancel}</Button> : <MoreMenu label={t.more} items={[{ id: 'cost', label: t.newCost, icon: <ReceiptText aria-hidden="true" />, onSelect: () => go('deliver', 'fleet', 'pay', one.id) }, one.state === 'planned' && { id: 'change', label: t.change, icon: <Pencil aria-hidden="true" />, onSelect: () => go('deliver', 'fleet', 'trip', one.id, 'change') }, { id: 'off', label: t.callOff, icon: <Ban aria-hidden="true" />, separated: true, onSelect: () => open('off') }]} />}
        {ask ? <Button type="submit" form="ws-flt-ask" disabled={step.busy}>{step.busy ? t.busy : ask.button}</Button> : main ? <Button disabled={main === 'start' ? stuck : waits > 0} onClick={() => open(main)}>{asks[main].button}</Button> : null}
      </ThingFoot> : null}
    </Paper>
  )
}
/** One stop: who and where, one press to call or to the map, and while it is driven what became of it. */
function Stop({ trip, stop, n, may }: { trip: FleetTrip; stop: FleetStop; n: number; may: boolean }) {
  const t = useF(), { lang } = useHouse(), { step, asks, ask, close, why, setWhy, phone, answer, reopen } = useStopSteps(trip, stop), waits = stop.state === 'waiting'
  return (
    <li data-state={stop.state}>
      <Two mark={<b>{n}</b>} top={stop.name || stop.place} under={<>{[stop.name ? stop.place : '', stop.note].filter(Boolean).join(' · ')}</>} />
      <span className="ws-dlv-do">
        {phone && waits ? <a className="ws-quiet" href={`tel:${phone.replace(/[^\d+]/g, '')}`} aria-label={fill(t.call, { n: stop.name ?? phone })}><Phone aria-hidden="true" /></a> : null}
        {waits ? <a className="ws-quiet" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(stop.place)}`} target="_blank" rel="noreferrer" aria-label={`${t.map}: ${stop.name || stop.place}`}><MapPin aria-hidden="true" /></a> : null}
        {waits ? null : <Stands tone={toneOf('stop', stop.state)}>{said(lang, 'stop', stop.state)}</Stands>}
        {!waits && may && !stop.parcel ? <Button size="sm" variant="ghost" disabled={step.busy} aria-label={`${t.undoStop}: ${stop.name || stop.place}`} onClick={reopen}>{t.undoStop}</Button> : null}
      </span>
      {(waits || step.busy) && may ? <div className="ws-flt-answer">
        {asks ? <Field label={t.notWhy} help={stop.parcel ? t.notHelp : undefined} error={step.wrong('why')}>{(props) => <Input {...props} autoFocus value={why} maxLength={200} onChange={(event) => setWhy(event.target.value)} />}</Field> : null}
        <span className="ws-dlv-two">{asks ? <><Button size="sm" disabled={step.busy} onClick={() => answer(false)}>{t.notDelivered}</Button><Button size="sm" variant="ghost" disabled={step.busy} onClick={close}>{t.cancel}</Button></> : <><Button size="sm" disabled={step.busy} onClick={() => answer(true)}>{t.delivered}</Button><Button size="sm" variant="outline" disabled={step.busy} onClick={ask}>{t.notDelivered}</Button></>}</span>
      </div> : null}
      {step.rest('why') ? <p className="ws-dlv-soft text-crit" role="alert">{step.rest('why')}</p> : null}
    </li>
  )
}
