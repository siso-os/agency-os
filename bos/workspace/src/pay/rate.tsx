// origin: siso build. What a money is worth in ours, from a day on. An owner writes it down; a later one changes nothing that was handed in or agreed before.
import { useMemo, useState } from 'react'
import { minorDigits } from '@siso-blocks/bos'
import { Button, DateField, Field, Input, toDateKey, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { newId } from '../base/model.ts'
import { toDay } from '../debts/say.ts'
import { isOwner } from '../base/line.ts'
import { rateOn, ratesOf, readRate } from './abroad.ts'
import { daySays, fill, rateSays, useT } from './say.ts'

export function RateOf({ currency, today }: { currency: string; today: string }) {
  const box = useBox(), t = useT(), house = useHouse(), written = useAll('rate'), rates = useMemo(() => ratesOf(box), [box, house, written]), { toast } = useToast(), now = rateOn(rates, currency, today), owner = isOwner(box.one('person', box.me)), [open, setOpen] = useState(false), [typed, setTyped] = useState(''), [from, setFrom] = useState(today), [wrong, setWrong] = useState(false)
  // It is written the way people say it: a money without cents stands on the side of the large number.
  const per = now?.per ?? (minorDigits(house.currency) === 0 ? 'theirs' : 'ours'), [a, b] = per === 'ours' ? [house.currency, currency] : [currency, house.currency]
  const keep = () => { const rate = readRate(typed, house.lang); if (!rate) return setWrong(true); box.put('rate', { id: newId(), currency, rate, per, from, by: box.me, at: Date.now() }); setTyped(''); setOpen(false); toast({ type: 'success', title: t.rateKept }) }
  return (
    <div className="py-rate">
      <p>{now ? fill(t.rateNow, { r: rateSays(house.currency, now), d: daySays(now.from) }) : fill(t.rateNone, { c: currency })}{owner ? now && !open ? <button type="button" className="ws-quiet" onClick={() => setOpen(true)}>{t.rateNew}</button> : null : now ? null : ` ${t.rateOwner}`}</p>
      {owner && (open || !now) ? <div className="py-line"><Field label={fill(t.rateOf, { a, b })} error={wrong ? t.rateWrong : undefined}>{(props) => <Input {...props} inputMode="decimal" value={typed} onChange={(event) => { setTyped(event.target.value); setWrong(false) }} />}</Field><DateField label={t.from} value={toDay(from)} onChange={(date) => date && setFrom(toDateKey(date))} /><Button variant="secondary" disabled={!typed.trim()} onClick={keep}>{t.rateSave}</Button></div> : null}
    </div>
  )
}
