// origin: a partner's form, drawn in our own hand. A parcel is made: who takes it, where to, and what is collected at the door. What the order knows is filled in;
// the number of the carrier can come later. The rest is folded away.
import { useState } from 'react'
import { Button, Field, Input, useToast } from '@siso-blocks/bos/ui'
import { ActionFoot, Chips, Fold, Line, Lines, Switch } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { called } from '../base/called.ts'
import type { Carrier } from '../base/model.ts'
import { NotHere } from '../base/nothing.tsx'
import { typedOf } from '../base/money-box.tsx'
import { tillOf } from '../order-rules/pay.ts'
import { collection, deliverySuggestion } from './collection.ts'
import { make, mayMake, parcelsOf } from './acts.ts'
import { placeOf } from './day.ts'
import type { CarrierQuoteOffer } from './kinds.ts'
import { carriersOf, ownName, type No } from './parcel.ts'
import { compareCarriers } from './quote.ts'
import { day, fill, noSays, typedCents, useReview, useT } from './say.ts'
import { useMoney } from './use.ts'
import { Today } from '../where/today.tsx'

export function MakeForm({ id, onDone }: { id: string; onDone: (parcel?: string) => void }) {
  const box = useBox(), r = useReview(), t = useT(), house = useHouse(), { lang } = house, { toast } = useToast(), money = useMoney(), order = box.one('order', id), people = useAll('person'), pack = box.pack
  const packCarriers = pack && (box.source.pack?.carriers || box.localPack?.carriers) ? pack.carrierStatus?.filter(one => pack.carriers.includes(one.id)) ?? [] : []
  const baseCarriers = carriersOf(house).filter((one) => !one.off), carriers: Carrier[] = [...baseCarriers, ...packCarriers.filter((pc) => !baseCarriers.some((c) => c.id === pc.id)).map((pc): Carrier => ({ id: pc.id, name: pc.name, by: 'hand', days: pc.days }))], last = order && parcelsOf(box, id).at(-1), owes = order ? tillOf(box).order(order).owes : 0
  const suggestion = order ? deliverySuggestion(box, order) : undefined
  const [carrier, setCarrier] = useState(last?.carrier ?? box.all('parcel').at(-1)?.carrier ?? carriers[0]!.id), [name, setName] = useState(last?.to.name ?? order?.who ?? ''), [phone, setPhone] = useState(last?.to.phone ?? order?.placed?.phone ?? ''), [place, setPlace] = useState(last?.to.place ?? (order ? placeOf(order) : '')), [cod, setCod] = useState(owes ? typedOf(owes, order!.currency) : ''), [code, setCode] = useState(''), [driver, setDriver] = useState(''), [fee, setFee] = useState(''), [grams, setGrams] = useState(''), [note, setNote] = useState(order?.note ?? ''), [no, setNo] = useState<No>()
  const [freeShip, setFreeShip] = useState<boolean>(suggestion?.free ?? false), [freeWhy, setFreeWhy] = useState('')
  const [quotes, setQuotes] = useState<CarrierQuoteOffer[] | null>(null), [quoting, setQuoting] = useState(false), [booking, setBooking] = useState(false)
  if (!order || !suggestion) return <NotHere bare title={t.gone} onBack={() => onDone()} backLabel={t.title} />
  const due = collection(order, owes), by = carriers.find((one) => one.id === carrier) ?? carriers[0]!, packBy = packCarriers.find((one) => one.id === by.id), cents = order.placed ? due.cod : cod.trim() ? typedCents(cod, order.currency) ?? -1 : 0
  const showFree = !!house.deliveryFree?.over || !!house.deliveryFree?.webPaidOnline || suggestion.free
  const freeChanged = showFree && freeShip !== suggestion.free
  const wants = () => ({ carrier: by.id, name, phone, place, cod: cents, code: by.id === 'own' ? '' : code, driver: by.id === 'own' ? driver : '', note, ...(fee.trim() && typedCents(fee, order.currency) ? { fee: typedCents(fee, order.currency)! } : {}), ...(Number(grams) > 0 ? { grams: Math.round(Number(grams)) } : {}), ...(showFree ? { freeShip, ...(freeChanged ? { freeShipWhy: freeWhy } : {}) } : {}) })
  const early = mayMake(box, id, { carrier: baseCarriers[0]!.id, name: 'x', place: 'x' })
  const save = async () => {
    if (packBy) {
      if (!packBy.configured || !box.source.pack?.carriers || booking) return
      setBooking(true)
      try {
        const res = await box.source.pack.carriers.book({ carrier: packBy.id, orderId: id, name, phone, place, cod: cents, ...(Number(grams) > 0 ? { grams: Math.round(Number(grams)) } : {}), note })
        toast({ type: 'success', title: t.made }); onDone(res.parcel.id)
      } catch (error) { toast({ type: 'error', title: error instanceof Error ? error.message : String(error) }) }
      finally { setBooking(false) }
      return
    }
    const made = make(box, id, wants()); if (typeof made === 'string') { setNo(made); return } toast({ type: 'success', title: t.made }); onDone(made.id)
  }
  const askQuotes = async () => {
    setQuoting(true)
    try {
      const ask = { order: order.id, ...(Number(grams) > 0 ? { grams: Math.round(Number(grams)) } : {}), ...(cents >= 0 ? { cod: cents } : {}), to: { name, phone, place } }
      const got = box.source.deliver ? await box.source.deliver.quotes(ask) : await compareCarriers(box, order.id, ask)
      if (got) setQuotes(got.offers)
    } finally { setQuoting(false) }
  }
  if (early) return <NotHere bare why="locked" title={noSays(lang, early)} onBack={() => onDone()} backLabel={t.title} />
  const wrong = (...of: No[]) => (no && of.includes(no) ? noSays(lang, no) : undefined), type = (set: (to: string) => void) => (event: { target: { value: string } }) => { set(event.target.value); setNo(undefined) }
  const reasonLine = suggestion.reason === 'web_paid_online' ? t.freeWebReason : suggestion.reason === 'over_amount' && suggestion.threshold ? fill(t.freeOverReason, { v: money(suggestion.threshold, order.currency) }) : ''
  const missingKey = packBy && !packBy.configured ? (lang === 'vi' ? `Chưa đặt khoá API cho ${packBy.name} trên máy chủ — không thể tạo vận đơn trực tiếp.` : `${packBy.name} API key is not set on this server — configure it before booking.`) : undefined
  return (
    <form className="ws-dlv-form" onSubmit={(event) => { event.preventDefault(); void save() }}>
      <fieldset>
        <legend>{t.who}</legend>
        <Chips label={t.who} value={by.id} onValueChange={(to) => { if (to) { setCarrier(to); setNo(undefined) } }} options={carriers.map((one) => ({ value: one.id, label: one.id === 'own' ? ownName(lang, one.name) : one.name }))} />
        {by.price ? <small>{fill(t.usual, { v: money(by.price, order.currency) })}</small> : null}
        {missingKey ? <p className="ws-dlv-soft" role="alert">{missingKey}</p> : null}
        {carriers.length > 1 ? <div><Button type="button" variant="outline" size="sm" disabled={quoting} onClick={() => void askQuotes()}>{quoting ? t.comparing : t.compare}</Button></div> : null}
      </fieldset>
      {quotes ? (
        <Lines label={t.compare}>
          {quotes.map((offer) => (
            <Line
              key={offer.id}
              name={offer.name}
              hint={offer.wrong ? offer.wrong : [offer.cheapest ? t.cheapest : '', offer.soonest ? t.fastest : '', offer.price?.by ? fill(t.etaBy, { d: day(offer.price.by) }) : ''].filter(Boolean).join(' · ') || undefined}
              value={offer.price ? <Button type="button" variant={carrier === offer.id ? 'default' : 'outline'} size="sm" onClick={() => { setCarrier(offer.id); setFee(typedOf(offer.price!.cents, order.currency)); setNo(undefined) }}>{money(offer.price.cents, offer.price.currency)}</Button> : <span className="text-muted-foreground">—</span>}
            />
          ))}
        </Lines>
      ) : null}
      {by.id === 'own' ? <fieldset><legend>{t.driver}</legend><Chips label={t.driver} value={driver} onValueChange={setDriver} options={people.filter((one) => !one.agent && !one.left && one.access !== 'guest').map((one) => ({ value: one.id, label: called(one) }))} /></fieldset> : packBy ? null : <Field label={t.number} help={t.numberWhy} error={wrong('code', 'taken')}>{(props) => <Input {...props} value={code} autoComplete="off" onChange={type(setCode)} />}</Field>}
      <div className="ws-dlv-pair"><Field label={t.name} error={wrong('name')}>{(props) => <Input {...props} value={name} onChange={type(setName)} />}</Field><Field label={t.phone}>{(props) => <Input {...props} type="tel" inputMode="tel" value={phone} onChange={type(setPhone)} />}</Field></div>
      <Field label={t.place} error={wrong('place')}>{(props) => <Input {...props} value={place} onChange={type(setPlace)} />}</Field>
      <Today place={place} currency={house.currency} onUse={(now) => { setPlace(now); setNo(undefined) }} />
      {showFree ? (
        <div className="ws-dlv-form">
          <label className="ws-dlv-turn"><span><b>{t.freeShip}</b>{reasonLine ? <small>{reasonLine}</small> : null}</span><Switch checked={freeShip} onCheckedChange={(to) => { setFreeShip(to); setNo(undefined) }} label={t.freeShip} /></label>
          {freeChanged ? <Field label={t.freeOverrideWhy} error={wrong('why')}>{(props) => <Input {...props} value={freeWhy} onChange={type(setFreeWhy)} />}</Field> : null}
        </div>
      ) : null}
      {order.placed ? <dl className="ws-dlv-facts">
        {due.buyerFee > 0 ? <div><dt>{r.buyer}</dt><dd>{money(due.buyerFee, order.currency)}</dd></div> : null}
        <div><dt>{t.collect}</dt><dd><b>{money(due.cod, order.currency)}</b></dd></div>
      </dl> : owes ? <Field label={t.collect} help={fill(t.owes, { v: money(owes, order.currency) })} error={wrong('much')}>{(props) => <Input {...props} inputMode="decimal" value={cod} onChange={type(setCod)} />}</Field> : null}
      <Fold title={t.more}><div className="ws-dlv-form"><div className="ws-dlv-pair"><Field label={t.price}>{(props) => <Input {...props} inputMode="decimal" value={fee} onChange={type(setFee)} />}</Field><Field label={t.weight}>{(props) => <Input {...props} inputMode="numeric" value={grams} onChange={type(setGrams)} />}</Field></div><Field label={t.note}>{(props) => <Input {...props} value={note} onChange={type(setNote)} />}</Field></div></Fold>
      <ActionFoot stick {...(cents > 0 ? { label: t.collect, value: money(cents, order.currency) } : {})} {...(wrong('gone', 'alive', 'closed') ? { note: wrong('gone', 'alive', 'closed') } : {})}><Button type="submit" disabled={booking || !!missingKey}>{t.make}</Button></ActionFoot>
    </form>
  )
}
