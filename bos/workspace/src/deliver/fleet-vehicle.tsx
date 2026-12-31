// origin: siso build. One vehicle: its clock, what it uses, and its papers with the day each runs out. A new paper stands beside the old one, so what ran out
// can still be read. It goes to the workshop and back, and out of use, never away: its trips and costs belong to it.
import { ReceiptText, Trash2, Wrench } from 'lucide-react'
import { Button, DateField, Field, Input } from '@siso-blocks/bos/ui'
import { ActionFoot, Chips, MoreMenu, Paper, PaperHead } from '@siso-blocks/bos/desk'
import { useHouse, usePeople } from '../base/box.ts'
import { NotHere } from '../base/nothing.tsx'
import { ThingFoot } from '../base/thing-foot.tsx'
import { formatNumber, go } from '../base/words.ts'
import { PAPER_KINDS, VEHICLE_KINDS } from './fleet.ts'
import { useDrop, useTurn } from './fleet-doing.ts'
import { usePaperForm, useVehicleForm } from './fleet-forms.ts'
import { CostLine, Drivers, Stands, TripLine } from './fleet-lines.tsx'
import { paperSays } from './fleet-no.ts'
import { said, toneOf, useF } from './fleet-say.ts'
import { Clock } from './fleet-trip.tsx'
import { useCar, useFleet, type CarView, type PaperRow } from './fleet-use.ts'
import type { PaperKind } from './kinds.ts'
import { dateOf, day, fill } from './say.ts'
import { useMoney } from './use.ts'

export function WriteVehicle({ id, onDone }: { id?: string; onDone: (id: string) => void }) {
  const { lang } = useHouse(), t = useF(), { is, set, pick, was, step, save, wrong } = useVehicleForm(id, onDone), rest = step.rest('plate', 'twin', 'clock')
  if (id && !was) return <NotHere bare title={t.gone} onBack={() => onDone(id)} backLabel={t.back} />
  return (
    <form className="ws-dlv-form" onSubmit={save} noValidate>
      <fieldset><legend>{t.kindOf}</legend><Chips label={t.kindOf} value={is.kind} onValueChange={pick('kind')} options={VEHICLE_KINDS.map((one) => ({ value: one, label: said(lang, 'vehicle', one) }))} /></fieldset>
      <div className="ws-dlv-pair">
        <Field label={t.plate} error={wrong.plate}>{(props) => <Input {...props} value={is.plate} autoComplete="off" autoCapitalize="characters" maxLength={20} onChange={(event) => set('plate')(event.target.value)} />}</Field>
        <Field label={t.name} help={t.nameHelp} error={wrong.name}>{(props) => <Input {...props} value={is.name} autoComplete="off" maxLength={60} onChange={(event) => set('name')(event.target.value)} />}</Field>
      </div>
      {was ? <p className="ws-dlv-soft">{fill(t.distance, { n: formatNumber(was.startKm) })}. {t.kmFixed}</p> : <Clock label={t.kmNow} value={is.km} onValueChange={set('km')} error={step.wrong('clock')} />}
      <Drivers label={t.usual} value={is.driver} none={t.nobody} onPick={set('driver')} />
      <Field label={t.note} optional>{(props) => <Input {...props} value={is.note} maxLength={200} onChange={(event) => set('note')(event.target.value)} />}</Field>
      <ActionFoot stick {...(rest ? { note: rest } : {})}><Button type="submit" disabled={step.busy}>{step.busy ? t.busy : id ? t.save : t.addIt}</Button></ActionFoot>
    </form>
  )
}

export function VehiclePage({ id, onDone }: { id: string; onDone: () => void }) {
  const car = useCar(id), t = useF()
  return car ? <Whole car={car} /> : <NotHere bare title={t.gone} onBack={onDone} backLabel={t.back} />
}
function Whole({ car: { one, km, per100, papers, old, spent, trip, trips, costs } }: { car: CarView }) {
  const t = useF(), { lang, currency } = useHouse(), people = usePeople(), money = useMoney(), { may: { vehicle: may, cost: pays } } = useFleet(), { step, turn } = useTurn(one.id), at = (...more: string[]) => go('deliver', 'fleet', 'vehicle', one.id, ...more)
  return (
    <Paper>
      <PaperHead name={one.name} state={trip ? <Stands tone={toneOf('trip', 'running')}>{said(lang, 'trip', 'running')}</Stands> : <Stands tone={toneOf('use', one.state)}>{said(lang, 'use', one.state)}</Stands>} facts={[one.plate, said(lang, 'vehicle', one.kind), one.driver ? people.get(one.driver)?.name : null]} {...(one.note ? { note: one.note } : {})} />
      <dl className="ws-dlv-facts">
        <div><dt>{t.clock}</dt><dd><b>{fill(t.distance, { n: formatNumber(km) })}</b></dd></div>
        {per100 === null ? null : <div><dt>{t.uses}</dt><dd>{fill(t.usesValue, { n: formatNumber(per100) })}</dd></div>}
        {spent ? <div><dt>{t.spent}</dt><dd>{money(spent, currency)}</dd></div> : null}
      </dl>
      <section className="ws-flt-part" aria-label={t.papers}>
        <header><h3 className="ws-dlv-h">{t.papers}</h3>{may ? <Button size="sm" variant="outline" onClick={() => at('paper')}>{t.addPaper}</Button> : null}</header>
        <ul className="ws-flt-papers">{papers.map((row) => <OnePaper key={row.paper?.id ?? `${row.kind} ${row.driver ?? ''}`} vehicle={one.id} row={row} may={may} />)}</ul>
        {old.length ? <details className="ws-flt-old"><summary>{t.older}</summary><ul className="ws-flt-papers">{old.map((row) => <OnePaper key={row.paper?.id} vehicle={one.id} row={row} may={may} past />)}</ul></details> : null}
      </section>
      {trips.length ? <section aria-label={t.trips}><h3 className="ws-dlv-h">{t.trips}</h3><ul className="ws-dlv-files">{trips.map((each) => <TripLine key={each.id} one={each} />)}</ul></section> : null}
      {costs.length ? <section aria-label={t.costs}><h3 className="ws-dlv-h">{t.costs}</h3><ul className="ws-dlv-files">{costs.map((each) => <CostLine key={each.id} one={each} />)}</ul></section> : null}
      {step.stop ? <p className="ws-dlv-soft text-crit" role="alert">{step.stop.says}</p> : null}
      {may ? <ThingFoot className="ws-dlv-foot">
        <MoreMenu label={t.more} items={[pays && { id: 'cost', label: t.newCost, icon: <ReceiptText aria-hidden="true" />, onSelect: () => go('deliver', 'fleet', 'pay', one.id) }, one.state === 'active' && { id: 'service', label: t.toWorkshop, icon: <Wrench aria-hidden="true" />, onSelect: () => turn('service') }, one.state !== 'active' && { id: 'use', label: t.use, onSelect: () => turn('active') }, one.state !== 'retired' && { id: 'retire', label: t.retire, separated: true, onSelect: () => turn('retired') }]} />
        <Button disabled={step.busy} onClick={() => at('change')}>{step.busy ? t.busy : t.change}</Button>
      </ThingFoot> : null}
    </Paper>
  )
}
/** One paper: until when, and what to do about it when it runs out. */
function OnePaper({ vehicle, row: { kind, driver, paper, state }, may, past }: { vehicle: string; row: PaperRow; may: boolean; past?: boolean }) {
  const t = useF(), { lang } = useHouse(), people = usePeople(), { step, asks, setAsks, drop } = useDrop(vehicle, paper?.id), whose = driver ? people.get(driver)?.name : undefined, name = [paperSays(lang, kind), whose].filter(Boolean).join(' · ')
  const about = paper ? [fill(state === 'expired' ? t.ranOut : t.until, { d: day(paper.expires) }), paper.number, paper.note].filter(Boolean).join(' · ') : ''
  return (
    <li>
      <span className="ws-duo"><span>{name}</span>{about ? <span>{about}</span> : null}</span>
      <span className="ws-dlv-do">
        {past || state === 'valid' ? null : <Stands tone={toneOf('paper', state)}>{said(lang, 'paper', state)}</Stands>}
        {may && !past && state !== 'valid' ? <Button size="sm" variant="outline" aria-label={`${paper ? t.renew : t.write}: ${name}`} onClick={() => go('deliver', 'fleet', 'vehicle', vehicle, 'paper', kind, driver)}>{paper ? t.renew : t.write}</Button> : null}
        {may && paper && !asks ? <Button size="icon-sm" variant="ghost" aria-label={`${t.dropPaper}: ${name}`} onClick={() => setAsks(true)}><Trash2 aria-hidden="true" /></Button> : null}
      </span>
      {asks ? <div className="ws-flt-answer"><p className="ws-dlv-soft">{t.dropSure}</p><span className="ws-dlv-two"><Button size="sm" variant="outline" disabled={step.busy} onClick={drop}>{step.busy ? t.busy : t.dropPaper}</Button><Button size="sm" variant="ghost" disabled={step.busy} onClick={() => setAsks(false)}>{t.keepIt}</Button></span>{step.stop ? <p className="ws-dlv-soft text-crit" role="alert">{step.stop.says}</p> : null}</div> : null}
    </li>
  )
}

export function WritePaper({ id, kind: first, driver: whose, onDone }: { id: string; kind?: PaperKind; driver?: string; onDone: () => void }) {
  const { lang } = useHouse(), t = useF(), { is, set, pick, date, one, step, save, over } = usePaperForm(id, first, whose, onDone), late = step.wrong('until', 'issued'), rest = step.rest('until', 'issued', 'holder')
  if (!one) return <NotHere bare title={t.gone} onBack={onDone} backLabel={t.back} />
  return (
    <form className="ws-dlv-form" onSubmit={save} noValidate>
      <p className="ws-dlv-soft">{one.name} · {one.plate}</p>
      <fieldset><legend>{t.paper}</legend><Chips label={t.paper} value={is.kind} onValueChange={pick('kind')} options={PAPER_KINDS.map((each) => ({ value: each, label: paperSays(lang, each) }))} /></fieldset>
      {is.kind === 'licence' ? <Drivers label={t.whose} value={is.driver} onPick={pick('driver')} error={step.wrong('holder')} /> : null}
      <div><DateField label={t.validUntil} {...(is.until ? { value: dateOf(is.until) } : {})} onChange={date('until', true)} />{late ? <p className="ws-dlv-soft text-crit" role="alert">{late}</p> : over ? <p className="ws-dlv-soft" role="status">{t.overAlready}</p> : null}</div>
      <div className="ws-dlv-pair"><Field label={t.paperNumber} optional>{(props) => <Input {...props} value={is.number} autoComplete="off" maxLength={60} onChange={(event) => set('number')(event.target.value)} />}</Field><DateField label={t.issued} {...(is.issued ? { value: dateOf(is.issued) } : {})} onChange={date('issued', true)} /></div>
      <Field label={t.note} optional>{(props) => <Input {...props} value={is.note} maxLength={200} onChange={(event) => set('note')(event.target.value)} />}</Field>
      <ActionFoot stick {...(rest ? { note: rest } : {})}><Button type="submit" disabled={step.busy}>{step.busy ? t.busy : t.save}</Button></ActionFoot>
    </form>
  )
}
