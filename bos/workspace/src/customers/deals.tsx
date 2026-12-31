// origin: siso build. What they bought, by its pictures, each with what it came to; before it what of it is still to pay, the oldest first, with the button.
import { useState } from 'react'
import { Button } from '@siso-blocks/bos/ui'
import { useAll, useHouse } from '../base/box.ts'
import { go, to } from '../base/words.ts'
import { standing } from '../order-rules/order.ts'
import { linesOf, type Sale } from '../order-rules/sales.ts'
import { Things, usePictures } from '../orders/things.tsx'
import { standWords } from '../order-rules/words.ts'
import { owesWords } from '../order-rules/index.ts'
import { dayAt } from '../fields/values.ts'
import { exact, fill, numbered } from '../till/said.ts'
import { isDue } from './book.ts'
import { dayOn } from './parts.tsx'
import { useT } from './said.ts'
import type { Customer } from './use.ts'

const FEW = 5, hrefOf = (one: Sale) => to('orders', 'bills', one.id)
/** One sale: what is in it, its number and day, and the sum. The whole row opens it. */
function Row({ one, says, late, sum }: { one: Sale; says: string; late?: boolean; sum: number }) {
  const pictures = usePictures(), first = linesOf(one).slice(0, 1), hasPic = first.some((line) => !!('stock' in line && pictures(line.stock))), item = first[0]?.words.trim() ?? ''
  return <li><a href={hrefOf(one)}>{hasPic ? <span className="ws-cust-in"><Things lines={first} pictures={pictures} /></span> : null}<span className="ws-cust-what"><b>{one.number}</b><small>{dayOn(one.at)}{!hasPic && item ? ` · ${item}` : ''}{says ? <> · <i data-late={late || undefined}>{says}</i></> : null}</small></span><strong>{exact(sum, one.pot.currency)}</strong></a></li>
}
export function Deals({ one: { known } }: { one: Customer }) {
  const t = useT(), { lang } = useHouse(), [all, setAll] = useState(false), deals = known.deals.filter((one) => one.pot.owes <= 0), some = deals.length < known.deals.length
  // What is still to pay stands above with its own button; it is not said twice.
  if (some && !deals.length) return null
  return (
    <section>
      <h2>{some ? t.paidAll : t.deals}</h2>
      {deals.length ? <ul className="ws-cust-rows ws-cust-deals">{(all ? deals : deals.slice(0, FEW)).map((one) => <Row key={`${one.of}:${one.id}`} one={one} says={one.pot.order ? standWords(standing(one.pot.order), lang).label : ''} sum={one.pot.worth} />)}</ul> : <p className="ws-cust-soft">{t.ordersNone}</p>}
      {deals.length > FEW ? <button type="button" className="ws-cust-all" onClick={() => setAll(!all)}>{all ? t.fewer : fill(t.seeAll, { n: numbered(deals.length) })}</button> : null}
    </section>
  )
}
/** What is not paid yet, as the two facts above it say it: what is owed now, and what is ordered and not paid yet, the oldest first. */
export function Owing({ one, sell, today }: { one: Customer; sell: boolean; today: string }) {
  const t = useT(), { lang } = useHouse(), owing = one.known.deals.filter((each) => each.pot.owes > 0).reverse(); useAll('payment')
  const late = (due: string) => { const n = Math.round((dayAt(today) - dayAt(due)) / 86_400_000); return n > 0 ? (n === 1 ? t.lateDay : fill(t.lateDays, { n: numbered(n) })) : fill(t.due, { day: dayOn(dayAt(due)) }) }
  const { old, stands } = one.known, parts = ([['now', owing.filter(isDue)], ['ahead', owing.filter((each) => !isDue(each))]] as const).filter(([is, some]) => some.length || (is === 'now' && old.length))
  // A return or an overpayment takes the sum above down and none of these rows, so it has a row of its own: the rows come to the sum.
  const less = (some: readonly Sale[]) => [...stands].flatMap(([currency, stand]) => { const n = some.reduce((sum, each) => (each.pot.currency === currency ? sum + each.pot.owes : sum), stand.old - stand.now); return n > 0 ? [{ currency, n }] : [] })
  return parts.map(([is, some], n) => (
    <section key={is}>
      <header className="ws-cust-over"><h2>{owesWords(is, lang)}</h2>{sell && !n ? <Button size="sm" variant="outline" onClick={() => (owing.length ? go('customers', one.id, 'debts') : go('debts', `${one.id}|${old[0]!.currency}`))}>{t.collect}</Button> : null}</header>
      <ul className="ws-cust-rows ws-cust-deals">{some.map((each) => <Row key={`${each.of}:${each.id}`} one={each} says={each.due ? late(each.due) : each.pot.order && !isDue(each) ? standWords(standing(each.pot.order), lang).label : ''} late={!!each.due && each.due < today} sum={each.pot.owes} />)}
        {is === 'now' ? old.map((each) => <li key={each.id}><a href={to('debts', `${one.id}|${each.currency}`)}><span className="ws-cust-what"><b>{owesWords('old', lang)}</b><small>{each.number || dayOn(dayAt(each.on))} · {each.due ? <i data-late={each.due < today || undefined}>{late(each.due)}</i> : t.noDay}</small></span><strong>{exact(each.left, each.currency)}</strong></a></li>) : null}
        {is === 'now' ? less(some).map(({ currency, n }) => <li key={currency} className="ws-cust-less"><span className="ws-cust-what"><small>{t.less}</small></span><strong>−{exact(n, currency)}</strong></li>) : null}
      </ul>
    </section>
  ))
}
