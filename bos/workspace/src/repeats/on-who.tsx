// origin: siso build. What a customer pays for again and again, on the customer's own page; and on an invoice, that it is one of those.
import { Plus, Repeat as Turns } from 'lucide-react'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { to } from '../base/words.ts'
import { billSum } from '../base/bill-sum.ts'
import { isOn } from '../own/block.ts'
import { todayIn } from './acts.ts'
import { daySays, put, rhythmSays, useT } from './say.ts'
import { minor } from '../money/sums.ts'
import './on-who.css'

export function RepeatsOf({ row }: { row: string }) {
  const box = useBox(), t = useT(), house = useHouse(), today = todayIn(box), all = useAll('repeat').filter((one) => one.row === row && one.state !== 'end')
  if (!all.length) return null
  return (
    <section className="ws-rep-on"><h2>{t.title}</h2>
      <ul>{all.map((one) => <li key={one.id}><a href={to('repeats', one.id)}><span>{one.lines.map((line) => line.words).join(', ')}</span><b>{minor(billSum(one).net, one.currency, one.currency === house.currency)}</b><small>{one.state === 'rest' ? t.rests : `${rhythmSays(t, house.lang, one.every, one.from)}. ${put(t.next, { day: daySays(house.lang, one.next, today) })}`}</small></a></li>)}</ul>
      {isOn(house, 'repeats') ? <a className="ws-quiet" href={to('repeats', 'new')}><Plus aria-hidden="true" />{t.add}</a> : null}
    </section>
  )
}
export function OneOf({ id }: { id: string | undefined }) {
  const t = useT(), { lang } = useHouse(), one = useBox().one('repeat', id)
  return one ? <a className="ws-quiet ws-rep-one" href={to('repeats', one.id)}><Turns aria-hidden="true" />{one.state === 'on' ? put(t.isOne, { every: rhythmSays(t, lang, one.every, one.from) }) : one.state === 'rest' ? t.rests : t.ended}</a> : null
}
