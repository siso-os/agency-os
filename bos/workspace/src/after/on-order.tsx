// origin: siso build. On the page of an order: what came back broken, who goes there, site readiness check, and the care that comes back for it.
import { CalendarPlus, Wrench } from 'lucide-react'
import { useAll, useBox, useHouse } from '../base/box.ts'
import type { Claim, Errand, Order } from '../base/model.ts'
import { to } from '../base/words.ts'
import { State } from './parts.tsx'
import { claimStatus, kindSays, titleOfClaim, useT, visitSays } from './say.ts'
import { day } from '../deliver/say.ts'
import { dayIn, zoneOf } from '../calendar/times.ts'
import { isDue } from './care.ts'
import { stillOn } from './errand.ts'
import { SiteOnOrder } from './site-on-order.tsx'
import { useSite } from './site-use.ts'
import { useAfter } from './use.ts'
import './on.css'

export function Links({ claims, errands }: { claims: Claim[]; errands: Errand[] }) {
  const box = useBox(), { lang } = useHouse(), days = new Map(useAll('day').map((one) => [one.id, one]))
  return claims.length || errands.length ? (
    <ul>
      {errands.map((one) => { const at = days.get(one.day); return <li key={one.id}><a href={to('after', 'visit', one.id)}><span>{[kindSays(lang, one.what), one.about].filter(Boolean).join(': ')}</span><State said={visitSays(lang, one.state)} />{at ? <small>{day(dayIn(at.start, zoneOf(box)))}</small> : null}</a></li> })}
      {claims.map((one) => <li key={one.id}><a href={to('after', 'claim', one.id)}><span>{titleOfClaim(one)}</span><State said={claimStatus(lang, one)} /><small>{one.words}</small></a></li>)}
    </ul>
  ) : null
}
export function AfterOrder({ order }: { order: Order }) {
  const t = useT()
  const claims = useAll('claim').filter((one) => one.order === order.id).sort((a, z) => z.at - a.at)
  const errands = useAll('errand').filter((one) => one.order === order.id).sort((a, z) => Number(stillOn(z)) - Number(stillOn(a)) || z.at - a.at)
  const site = useSite(order), gone = order.state === 'over', sold = order.state !== 'draft' && order.state !== 'cancelled'
  if (!claims.length && !errands.length && !sold && !site.seen) return null
  return (
    <section className="ws-aft-on"><h2>{t.title}</h2>
      <Links claims={claims} errands={errands} />
      <SiteOnOrder order={order} />
      <div>{gone ? <a className="ws-quiet" href={to('after', 'new', 'order', order.id)}><Wrench aria-hidden="true" />{t.newClaim}</a> : null}<a className="ws-quiet" href={to('after', 'go', 'order', order.id)}><CalendarPlus aria-hidden="true" />{t.newVisit}</a></div>
    </section>
  )
}
export function AfterBuyer({ row }: { row: string }) {
  const t = useT(), { care } = useAfter(), claims = useAll('claim').filter((one) => one.row === row).sort((a, z) => z.at - a.at).slice(0, 5), errands = useAll('errand').filter((one) => one.row === row).sort((a, z) => Number(stillOn(z)) - Number(stillOn(a)) || z.at - a.at).slice(0, 5), due = care.filter((one) => one.row === row && isDue(one))
  return (
    <section className="ws-aft-on"><h2>{t.title}</h2>
      <Links claims={claims} errands={errands} />
      {due.length ? <ul>{due.map((one) => <li key={one.id}><a href={to('after', 'care')}><span>{one.rule.words}</span><small>{one.what} · {`${t.dueOn.toLowerCase()} ${day(one.day)}`}</small></a></li>)}</ul> : null}
      <div><a className="ws-quiet" href={to('after', 'new', 'who', row)}><Wrench aria-hidden="true" />{t.newClaim}</a><a className="ws-quiet" href={to('after', 'go', 'who', row)}><CalendarPlus aria-hidden="true" />{t.newVisit}</a></div>
    </section>
  )
}
