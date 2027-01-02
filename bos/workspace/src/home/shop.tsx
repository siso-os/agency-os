// origin: siso build. Where things are sold, on the first page: how the money stands, with the weeks behind each figure and what it is measured against,
// and what sold best this week, by its picture.
import { useMemo } from 'react'
import { KpiRow, KpiSpark, useNow } from '@siso-blocks/bos'
import { Rolled } from '../base/rolled.tsx'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { useQuietSince } from '../base/reading.ts'
import { to } from '../base/words.ts'
import { Picture } from '../base/picture.tsx'
import { useHas } from '../modules.tsx'
import { useThings } from '../goods/use.ts'
import { ownMoney, takingsOf } from '../today/board.ts'
import { useSeesTakings } from './card.tsx'
import { glance, saysOf, useShopWords } from './shop-says.tsx'
import { shopMoneyOf, spanOf } from './today.ts'
import './shop.css'

/** Key money figures for whoever may see them: sales, cash & bank, and overdue debts, each linked to its page. */
export function ShopMoney() {
  const box = useBox(), house = useHouse(), has = useHas(), t = useShopWords(), now = useNow(60_000), since = useQuietSince()
  const orders = useAll('order'), bills = useAll('bill'), payments = useAll('payment'), buys = useAll('buy'), drawers = useAll('drawer'), transfers = useAll('transfer'), entries = useAll('entry'), ways = useAll('transit'), openings = useAll('openingDebt')
  const currency = ownMoney(box)
  const tiles = useMemo(() => {
    const all = shopMoneyOf(box, now, { readable: since === null })
    return all.filter((one) => (one.id === 'today' || one.id === 'month' ? has('profit') || has('orders') || has('money') : one.id === 'cash' ? has('cash') : has('debts') || has('money')))
      // Sales are orders and invoices together: Profit has them in one list, and whoever is not given that page has the orders, or the invoices.
      .map((one) => (one.id === 'today' || one.id === 'month' ? { ...one, href: has('profit') ? to('profit') : has('orders') ? to('orders') : to('money') } : one.id === 'owed' && !has('debts') ? { ...one, href: to('money') } : one))
  }, [box, house.book, house.currency, orders, bills, payments, buys, drawers, transfers, entries, ways, openings, now, since, has])
  if (!tiles.length) return null
  return <><KpiRow className="ws-sc-money" label={t.money}>{tiles.map((one) => <KpiSpark key={one.id} label={t[one.id]} value={one.cents} href={one.href} loud={one.id === 'owed' && one.cents > 0} goodWhen={one.id === 'owed' ? 'down' : 'up'}
    shown={<Rolled id={`money ${one.id} ${spanOf(one.id, now)}`} value={one.cents} say={(cents) => glance(cents, currency)} />} {...saysOf(one, t, currency)} />)}</KpiRow>{tiles.some((one) => one.id === 'month') ? <p className="ws-sc-basis">{t.basis}</p> : null}</>
}
/** What sold best in seven days, large enough to know it by its picture. */
export function ShopBest() {
  const box = useBox(), t = useShopWords(), has = useHas(), now = useNow(60_000), orders = useAll('order'), currency = ownMoney(box), things = useThings(), of = useMemo(() => new Map(things.map((one) => [one.id, one])), [things])
  const best = useMemo(() => takingsOf(orders, currency, now, 'week').best, [orders, currency, now]).flatMap((one) => { const thing = of.get(one.id); return thing ? [{ ...one, thing }] : [] }).slice(0, 6)
  const takings = useSeesTakings()
  return best.length ? <section aria-labelledby="ws-sc-best" data-wide=""><h2 id="ws-sc-best">{t.best}</h2><ol className="ws-sc-best">{best.map(({ id, many, cents, thing }) => { const inside = <><Picture src={thing.pictures[0]} /><b>{thing.name}</b><small>{many} {t.times}{takings ? <> · {glance(cents, currency)}</> : null}</small></>; return <li key={id}>{has('goods') ? <a href={to('goods', id)}>{inside}</a> : <div>{inside}</div>}</li> })}</ol></section> : null
}
