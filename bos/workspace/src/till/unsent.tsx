// origin: siso build. What the book does not have yet. It says so as long as it is so, and what the book would not take is put right here.
import { useState } from 'react'
import { ArrowDownToLine, CloudOff, Trash2, TriangleAlert } from 'lucide-react'
import { useBox, useSaving } from '../base/box.ts'
import type { Drawer, Order, Payment } from '../base/model.ts'
import { clock, count } from '../base/words.ts'
import { sumOf } from '../order-rules/order.ts'
import { putIn, throwAway, type Kept } from './kept.ts'
import { exact, fill, useT } from './said.ts'
import { useKept, useLoose } from './use.ts'

const itemOf = <T,>(kept: Kept, of: string) => kept.step.filter((one) => one.of === of && one.now).at(-1)?.now as T | undefined
export function Unsent({ drawer }: { drawer?: Drawer }) {
  const box = useBox(), t = useT(), saving = useSaving(), kept = useKept(), loose = useLoose(), [sure, setSure] = useState(''), stuck = kept.filter((one) => one.why || one.by !== box.me), waits = kept.length - stuck.length, off = saving.state === 'waiting'
  if (!off && !stuck.length) return null
  return <div className="ws-till-unsent" role="status">
    {off && loose ? <p data-loose=""><TriangleAlert aria-hidden="true" />{fill(loose === 1 ? t.loose : t.looseMany, { n: count(loose, t.saleForms) })}</p> : off ? <p><CloudOff aria-hidden="true" />{waits ? fill(waits === 1 ? t.offline : t.offlineMany, { n: count(waits, t.saleForms) }) : t.offlineNone}</p> : null}
    {stuck.length ? <ul>{stuck.map((one) => { const order = itemOf<Order>(one, 'order'), pay = itemOf<Payment>(one, 'payment'), what = order ? `${order.number} · ${exact(sumOf(order).all, order.currency)}` : pay ? exact(pay.amount, pay.currency) : t.drawer; return <li key={one.id}><TriangleAlert aria-hidden="true" /><span><b>{what}</b><small>{clock(one.at)} · {one.why ?? fill(t.keptBy, { name: box.one('person', one.by)?.name ?? '?' })}</small></span><button type="button" className="ws-quiet" onClick={() => putIn(box, one.id, drawer)}><ArrowDownToLine aria-hidden="true" />{t.putIn}</button><button type="button" className="ws-quiet" data-danger="" onClick={() => (sure === one.id ? throwAway(one.scope!) : setSure(one.id))}><Trash2 aria-hidden="true" />{sure === one.id ? t.throwSure : t.throw}</button></li> })}</ul> : null}
  </div>
}
