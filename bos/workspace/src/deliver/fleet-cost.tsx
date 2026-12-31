// origin: siso build. One cost of a vehicle: written down at the pump with a picture of the receipt, and answered by an owner who sees that picture. The answer
// stays with it; whoever wrote it reads why not, and may take it back while nobody has answered.
import { Button, DateField, Field, Input } from '@siso-blocks/bos/ui'
import { ActionFoot, Chips, Paper, PaperHead, Switch } from '@siso-blocks/bos/desk'
import { useHouse, usePeople } from '../base/box.ts'
import { MoneyBox } from '../base/money-box.tsx'
import { NotHere } from '../base/nothing.tsx'
import { Shots } from '../base/shots.tsx'
import { ThingFoot } from '../base/thing-foot.tsx'
import { formatNumber, to } from '../base/words.ts'
import { COST_KINDS } from './fleet.ts'
import { useCostSteps } from './fleet-doing.ts'
import { useCostForm } from './fleet-forms.ts'
import { Stands } from './fleet-lines.tsx'
import { said, toneOf, useF } from './fleet-say.ts'
import { Clock } from './fleet-trip.tsx'
import { useCost, type CostView } from './fleet-use.ts'
import { dateOf, day, fill } from './say.ts'
import { useMoney } from './use.ts'

export function WriteCost({ from, onDone }: { /** The trip or the vehicle somebody came from. */ from?: string; onDone: (id: string) => void }) {
  const t = useF(), { lang } = useHouse(), { is, set, pick, date, amount, vehicle, step, save, cars, car, trips, fuel, currency, today, owner } = useCostForm(from, onDone)
  if (!cars.length) return <NotHere bare title={t.none} onBack={() => history.back()} backLabel={t.back} />
  const badDay = step.wrong('day', 'ahead')
  return (
    <form className="ws-dlv-form" onSubmit={save} noValidate>
      <fieldset><legend>{t.kind}</legend><Chips label={t.kind} value={is.kind} onValueChange={pick('kind')} options={COST_KINDS.map((one) => ({ value: one, label: said(lang, 'cost', one) }))} /></fieldset>
      <fieldset><legend>{t.vehicle}</legend><Chips label={t.vehicle} value={is.vehicle} onValueChange={vehicle} options={cars.map(({ one }) => ({ value: one.id, label: `${one.name} · ${one.plate}` }))} /></fieldset>
      <MoneyBox label={t.amount} currency={currency} value={is.amount} onValueChange={amount} error={step.wrong('sum')} />
      {fuel ? <>
        <div className="ws-dlv-pair"><Field label={t.litres} error={step.wrong('litres')}>{(props) => <Input {...props} inputMode="decimal" autoComplete="off" value={is.litres} onChange={(event) => set('litres')(event.target.value)} />}</Field><Clock label={t.km} value={is.clock} onValueChange={set('clock')} {...(car ? { last: car.km } : {})} error={step.wrong('meter')} /></div>
        <label className="ws-dlv-turn"><span><b>{t.fullTank}</b><small>{t.fullHelp}</small></span><Switch checked={is.full} onCheckedChange={set('full')} label={t.fullTank} /></label>
      </> : null}
      <div><DateField label={t.dayPaid} value={dateOf(is.on)} maxDate={dateOf(today)} onChange={date('on')} />{badDay ? <p className="ws-dlv-soft text-crit" role="alert">{badDay}</p> : null}</div>
      <fieldset><legend>{t.receipt}</legend><Shots shots={is.shots} onChange={set('shots')} label={t.receipt} /><small>{t.receiptHelp}</small></fieldset>
      {trips.length ? <fieldset><legend>{t.forTrip}</legend><Chips label={t.forTrip} value={is.trip} all={t.noTrip} onValueChange={set('trip')} options={trips.map((one) => ({ value: one.id, label: `${one.number} · ${day(one.on)}` }))} />{step.wrong('trip') ? <p className="ws-dlv-soft text-crit" role="alert">{step.wrong('trip')}</p> : null}</fieldset> : null}
      <Field label={t.note} optional>{(props) => <Input {...props} value={is.note} maxLength={200} onChange={(event) => set('note')(event.target.value)} />}</Field>
      <ActionFoot stick note={step.rest('sum', 'litres', 'meter', 'day', 'ahead', 'trip') ?? (owner ? t.ownerNote : t.driverNote)}><Button type="submit" disabled={step.busy}>{step.busy ? t.busy : owner ? t.keep : t.send}</Button></ActionFoot>
    </form>
  )
}

export function CostPage({ id, no, onDone }: { id: string; no?: boolean; onDone: () => void }) {
  const view = useCost(id), t = useF()
  return view ? <Whole view={view} no={!!no} /> : <NotHere bare title={t.gone} onBack={onDone} backLabel={t.back} />
}
function Whole({ view, no }: { view: CostView; no: boolean }) {
  const { one, car, trip, answers, mine, adds, own } = view, t = useF(), { lang } = useHouse(), people = usePeople(), money = useMoney(), { step, asks, ask, close, why, setWhy, more, setMore, back, yes, say, add } = useCostSteps(view, no)
  const papers = one.papers ?? [], writer = people.get(one.by)?.name ?? '', rest = step.rest('why'), litre = one.ml ? fill(t.perLitre, { v: money(Math.round(one.cents / (one.ml / 1000)), one.currency) }) : ''
  return (
    <Paper>
      <PaperHead name={<>{said(lang, 'cost', one.kind)} · {money(one.cents, one.currency)}</>} state={<Stands tone={toneOf('answer', one.state)}>{said(lang, 'answer', one.state)}</Stands>} facts={[day(one.on), writer]} {...(one.note ? { note: one.note } : {})} />
      {one.state === 'declined' && one.decided?.why ? <p className="ws-flt-why">{one.decided.why}</p> : null}
      {papers.length ? <Shots shots={papers.map((paper) => `kept:${paper.id}`)} label={t.receipt} /> : <p className="ws-dlv-soft">{t.noReceipt}</p>}
      {adds ? <div className="ws-dlv-ask"><Shots shots={more} onChange={setMore} label={t.receipt} />{more.length ? <Button size="sm" variant="outline" disabled={step.busy} onClick={add}>{step.busy ? t.busy : t.addReceipt}</Button> : null}</div> : null}
      <dl className="ws-dlv-facts">
        <div><dt>{t.vehicle}</dt><dd>{car ? <a href={to('deliver', 'fleet', 'vehicle', car.id)}>{car.name} · {car.plate}</a> : one.vehicle}</dd></div>
        {trip ? <div><dt>{t.trip}</dt><dd><a href={to('deliver', 'fleet', 'trip', trip.id)}>{trip.number}</a></dd></div> : null}
        {one.ml ? <div><dt>{t.litres}</dt><dd>{formatNumber(one.ml / 1000)}<span>{litre}</span></dd></div> : null}
        {one.km === undefined ? null : <div><dt>{t.clock}</dt><dd>{fill(t.distance, { n: formatNumber(one.km) })}</dd></div>}
        {one.decided ? <div><dt>{t.answeredBy}</dt><dd>{people.get(one.decided.by)?.name}</dd></div> : null}
      </dl>
      {asks ? <form id="ws-flt-no" className="ws-dlv-ask" onSubmit={(event) => { event.preventDefault(); say() }}><Field label={back ? t.takeBackAsk : t.rejectAsk} help={back ? undefined : fill(t.rejectHelp, { n: writer })} optional={back} error={step.wrong('why')}>{(props) => <Input {...props} autoFocus value={why} maxLength={200} onChange={(event) => setWhy(event.target.value)} />}</Field></form> : null}
      {!asks && rest ? <p className="ws-dlv-soft text-crit" role="alert">{rest}</p> : null}
      {asks || answers || mine ? <ThingFoot asks={asks} className="ws-dlv-foot" {...(asks ? (rest ? { note: rest } : {}) : back ? { note: own ? t.ownWaits : t.waitsFor } : {})}>
        {asks ? <><Button variant="ghost" disabled={step.busy} onClick={close}>{t.cancel}</Button><Button type="submit" form="ws-flt-no" disabled={step.busy}>{step.busy ? t.busy : back ? t.takeBack : t.reject}</Button></>
          : back ? <Button variant="outline" onClick={ask}>{t.takeBack}</Button>
          : <><Button variant="outline" disabled={step.busy} onClick={ask}>{t.reject}</Button><Button disabled={step.busy} onClick={yes}>{step.busy ? t.busy : t.approve}</Button></>}
      </ThingFoot> : null}
    </Paper>
  )
}
