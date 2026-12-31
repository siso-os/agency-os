// origin: siso build. What other moneys are worth, by day: each with the rate that holds now, whose it is, and the ones before it. An owner writes one down or
// has them fetched once a day. None is changed: what was bought or agreed before keeps the rate of its own day.
import { useMemo, useState } from 'react'
import { ActionFoot, Fold, Sheet } from '@siso-blocks/bos/desk'
import { Button, DateField, Field, Input, SearchSelect, Switch, toDateKey, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { nameOf } from '../base/links.ts'
import { newId, type Rate } from '../base/model.ts'
import { Nothing } from '../base/nothing.tsx'
import { Head } from '../base/parts.tsx'
import { go } from '../base/words.ts'
import { isOwner } from '../base/line.ts'
import { MONEYS, STALE, rateOn, ratesOf, readRate } from '../pay/abroad.ts'
import { rateSays } from '../pay/say.ts'
import { dayAt } from '../fields/values.ts'
import { today } from './acts.ts'
import { day, fill } from './say.ts'
import { perOf } from './tops.ts'
import { useK } from './top-say.ts'
import './tops.css'

const FROM = 'open.er-api.com'
export function Rates() {
  const box = useBox(), k = useK(), house = useHouse(), written = useAll('rate'), rates = useMemo(() => ratesOf(box), [box, house, written]), owner = isOwner(box.one('person', box.me)), [adds, setAdds] = useState(false), now = today()
  const moneys = [...new Set(rates.map((one) => one.currency))].sort(), who = (one: Rate) => (one.source ? fill(k.from1, { n: one.source }) : fill(k.by1, { n: nameOf(box)('person', one.by) }))
  return (
    <div className="ws-sheet ws-work">
      <Head title={k.rates}>{owner ? <Button onClick={() => setAdds(true)}>{k.newRate}</Button> : null}<Button variant="ghost" onClick={() => go('buying')}>{k.back}</Button></Head>
      {moneys.length ? <ul className="bt-rates">{moneys.map((currency) => {
        const here = rateOn(rates, currency, now), before = rates.filter((one) => one.currency === currency && one !== here).sort((a, z) => z.from.localeCompare(a.from) || z.at - a.at)
        return (
          <li key={currency}>
            {here ? <div><b>{rateSays(house.currency, here)}</b><p>{fill(k.since, { d: day(here.from) })} · {who(here)}{Date.parse(now) - Date.parse(here.from) > STALE * 86_400_000 ? <span className="text-warn"> · {k.old}</span> : null}</p></div> : <b>{currency}</b>}
            {before.length ? <Fold title={k.older} says={before.length === 1 ? k.timesOne : fill(k.times, { n: before.length })}><ol>{before.slice(0, 60).map((one) => <li key={one.id}><span>{day(one.from)}</span> {rateSays(house.currency, one)} <small>{who(one)}</small></li>)}</ol></Fold> : null}
          </li>
        )
      })}</ul> : <Nothing scene="payday" title={k.none} line={k.noneWhy} />}
      {owner ? <label className="bt-fetch"><span><b>{k.fetch}</b><small>{fill(k.fetchWhy, { n: box.source.pack?.summary.fxSource ?? FROM })}</small></span><Switch hideLabel label={k.fetch} checked={!!house.readsRates} onCheckedChange={(on) => box.patch('house', 'house', { readsRates: on ? true : undefined })} /></label> : <p className="bt-note">{k.owner}</p>}
      {house.readsRates || rates.some((one) => one.source) ? <p className="bt-note"><a href="https://www.exchangerate-api.com" target="_blank" rel="noreferrer">{k.thanks}</a></p> : null}
      {adds ? <New moneys={[...new Set([...moneys, ...MONEYS])].filter((one) => one !== house.currency)} start={moneys[0]} onClose={() => setAdds(false)} /> : null}
    </div>
  )
}
function New({ moneys, start, onClose }: { moneys: string[]; start?: string | undefined; onClose: () => void }) {
  const box = useBox(), k = useK(), house = useHouse(), { toast } = useToast(), [currency, setCurrency] = useState(start ?? ''), [typed, setTyped] = useState(''), [from, setFrom] = useState(today), [wrong, setWrong] = useState(false)
  const per = rateOn(ratesOf(box), currency, from)?.per ?? perOf(house.currency), [a, b] = per === 'ours' ? [house.currency, currency] : [currency, house.currency]
  const keep = () => { const rate = readRate(typed, house.lang); if (!rate || !currency) { setWrong(true); return } box.put('rate', { id: newId(), currency, rate, per, from, by: box.me, at: Date.now() }); toast({ type: 'success', title: k.kept }); onClose() }
  return (
    <Sheet open onClose={onClose} title={k.newRate}>
      <div className="bt-new">
        <SearchSelect label={k.which} value={currency || null} onValueChange={(one) => { setCurrency(one ?? ''); setWrong(false) }} options={moneys.map((one) => ({ value: one, label: one }))} />
        <Field label={currency ? fill(k.rate, { a: a!, b: b! }) : k.rates} error={wrong ? k.wrong : undefined}>{(props) => <Input {...props} inputMode="decimal" value={typed} disabled={!currency} onChange={(event) => { setTyped(event.target.value); setWrong(false) }} />}</Field>
        <DateField label={k.from} value={new Date(dayAt(from))} onChange={(one) => { if (one) setFrom(toDateKey(one)) }} />
        <p className="bt-note">{k.stays}</p>
        <ActionFoot><Button variant="ghost" onClick={onClose}>{k.cancel}</Button><Button disabled={!currency || !typed.trim()} onClick={keep}>{k.save}</Button></ActionFoot>
      </div>
    </Sheet>
  )
}
