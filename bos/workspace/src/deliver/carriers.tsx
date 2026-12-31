// origin: a partner's settings, drawn in our own hand. Who brings what we sell: our own driver, and each carrier with its days to complain and its page to follow a
// parcel on. One that is not used any more stays on what it brought.
import { useState } from 'react'
import { Button, Field, Input, useToast } from '@siso-blocks/bos/ui'
import { Chips, Fold, Switch } from '@siso-blocks/bos/desk'
import { MoneyBox, typedOf } from '../base/money-box.tsx'
import { useAll, useBox, useHouse, useMe } from '../base/box.ts'
import { Two } from '../base/list.tsx'
import { newId, type Carrier } from '../base/model.ts'
import { roleOf } from './review.ts'
import { DAYS, daysIn } from './held.ts'
import { carriersOf, ownName } from './parcel.ts'
import { fill, typedCents, useReview, useT } from './say.ts'

export function Carriers() {
  const box = useBox(), t = useT(), house = useHouse(), me = useMe(), { toast } = useToast(), all = carriersOf(house), mine = me.access === 'owner', [open, setOpen] = useState(all.length < 2 ? 'new' : '')
  const r = useReview(), books = useAll('person').filter(one => one.access !== 'owner' && roleOf(box, one))
  const [freeOver, setFreeOver] = useState(house.deliveryFree?.over ? typedOf(house.deliveryFree.over, house.currency) : '')
  const [freeWeb, setFreeWeb] = useState(!!house.deliveryFree?.webPaidOnline)
  const saveFree = () => {
    const over = freeOver.trim() ? typedCents(freeOver, house.currency) : undefined
    const next = (over && over > 0) || freeWeb ? { ...(over && over > 0 ? { over } : {}), ...(freeWeb ? { webPaidOnline: true } : {}) } : undefined
    box.patch('house', 'house', { deliveryFree: next })
    toast({ type: 'success', title: t.saved })
  }
  const put = (one: Carrier) => { box.patch('house', 'house', { carriers: all.some((each) => each.id === one.id) ? all.map((each) => (each.id === one.id ? one : each)) : [...all, one] }); toast({ type: 'success', title: t.saved }); setOpen('') }
  return (
    <div className="ws-dlv-form">
      {mine && (books.length || house.courierChief) ? <fieldset><legend>{r.chief}</legend><Chips label={r.chief} value={house.courierChief ?? ''} onValueChange={id => box.patch('house', 'house', { courierChief: id || undefined })} options={[{ value: '', label: r.owners }, ...books.map(one => ({ value: one.id, label: one.name }))]} /></fieldset> : null}
      {mine ? (
        <Fold title={t.freeRules} open={!!house.deliveryFree}>
          <div className="ws-dlv-form">
            <MoneyBox label={t.freeOver} currency={house.currency} value={freeOver} onValueChange={setFreeOver} />
            <p className="ws-dlv-soft">{t.freeOverWhy}</p>
            <label className="ws-dlv-turn"><span>{t.freeWebPaid}</span><Switch checked={freeWeb} onCheckedChange={setFreeWeb} label={t.freeWebPaid} /></label>
            <Button type="button" variant="outline" size="sm" onClick={saveFree}>{t.save}</Button>
          </div>
        </Fold>
      ) : null}
      <p className="ws-dlv-soft">{t.carrierAsk}</p>
      <ul className="ws-dlv-carriers">{all.map((one) => { const name = one.id === 'own' ? ownName(house.lang, one.name) : one.name; return <li key={one.id}><div><Two who={name} top={name} under={one.off ? t.stopped : one.id === 'own' ? undefined : one.days === 1 ? t.claim1 : fill(t.claimIn, { n: one.days })} />{mine ? <Button variant="outline" size="sm" onClick={() => setOpen(open === one.id ? '' : one.id)}>{t.change}</Button> : null}</div>{open === one.id ? <Form one={one} onSave={put} /> : null}</li> })}</ul>
      {!mine ? null : open === 'new' ? <Form onSave={put} /> : <Button variant="outline" onClick={() => setOpen('new')}>{t.add}</Button>}
    </div>
  )
}
function Form({ one, onSave }: { one?: Carrier; onSave: (one: Carrier) => void }) {
  const t = useT(), { currency } = useHouse(), [name, setName] = useState(one?.name ?? ''), [days, setDays] = useState(String(one?.days ?? DAYS)), [price, setPrice] = useState(one?.price ? typedOf(one.price, currency) : ''), [track, setTrack] = useState(one?.track ?? ''), cents = typedCents(price, currency), bad = !!track.trim() && !(/^https:\/\/\S+$/.test(track.trim()) && track.includes('{code}')), own = one?.id === 'own'
  const save = () => onSave({ id: one?.id ?? newId(), name: name.trim(), by: one?.by ?? 'hand', days: daysIn(days), ...(cents ? { price: cents } : {}), ...(track.trim() ? { track: track.trim() } : {}), ...(one?.off ? { off: true } : {}) })
  return (
    <form className="ws-dlv-form" onSubmit={(event) => { event.preventDefault(); save() }}>
      <Field label={t.carrierName}>{(props) => <Input {...props} value={name} maxLength={60} onChange={(event) => setName(event.target.value)} />}</Field>
      <div className="ws-dlv-pair"><Field label={t.carrierDays} help={t.carrierDaysWhy}>{(props) => <Input {...props} inputMode="numeric" value={days} onChange={(event) => setDays(event.target.value)} />}</Field><MoneyBox label={t.carrierPrice} currency={currency} value={price} onValueChange={setPrice} /></div>
      {own ? null : <Fold title={t.more} open={!!track}><Field label={t.carrierTrack} help={t.carrierTrackWhy} error={bad ? t.trackBad : undefined}>{(props) => <Input {...props} type="url" inputMode="url" value={track} placeholder="https://…/{code}" onChange={(event) => setTrack(event.target.value)} />}</Field></Fold>}
      <span className="ws-dlv-two"><Button type="submit" disabled={(!own && !name.trim()) || bad}>{t.save}</Button>{one && !own ? <Button type="button" variant="ghost" onClick={() => { const { off, ...rest } = one; onSave(off ? rest : { ...rest, off: true }) }}>{one.off ? t.use : t.stop}</Button> : null}</span>
    </form>
  )
}
