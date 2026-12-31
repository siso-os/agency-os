import { useMemo } from 'react'
import { useAll, useBox, useHouse } from '../base/box.ts'
import type { World } from '../base/line.ts'
import { rowName } from '../base/links.ts'
import { formatDate, to, words } from '../base/words.ts'
import { formatNumber } from '@siso-blocks/bos/ui'
import { minor } from '../money/sums.ts'
import { closedTo, pagesOf } from '../roles/pages.ts'
import { limitsOf, noSupplierPrices } from '../roles/rights.ts'
import { waitsOf } from './waits.ts'
import './ahead.css'

const useT = words({
  waiting: 'Sold ahead', due: 'Waiting for delivery', unknown: 'Awaiting cost', history: 'Recent supplier deliveries',
  profit: 'Profit adjustment', closed: 'Closed sale month', each: 'each', drafts: 'Draft purchases',
  since: 'Sold, no cost yet', goods: 'Goods still to come', price: 'Goods came, no price yet', type: 'Enter price', draft: 'Draft purchase', shown: 'The oldest {n} are shown.',
}, {
  waiting: 'Bán trước', due: 'Chờ nhập hàng', unknown: 'Chờ giá vốn', history: 'Hàng vừa nhập bù',
  profit: 'Điều chỉnh lợi nhuận', closed: 'Tháng bán đã khoá', each: 'mỗi đơn vị', drafts: 'Phiếu mua nháp',
  since: 'Đã bán, chưa có giá vốn', goods: 'Hàng chưa về', price: 'Hàng đã về, chưa có giá', type: 'Nhập giá', draft: 'Phiếu mua nháp', shown: 'Đang hiện {n} đơn cũ nhất.',
})

const SHOWN = 100
/** Every sale whose cost is not known, the oldest first, with the purchase its price is typed on. Whoever is not shown what things cost is told only what is still to come: to them each price looks as if it were missing. */
function Unknown() {
  const box = useBox(), t = useT(), rows = useAll('row'), trips = useAll('trip'), batches = useAll('batch'), buys = useAll('buy'), orders = useAll('order'), me = box.one('person', box.me)
  const bare = noSupplierPrices(box, limitsOf(box, me)), pages = pagesOf(box, me), opens = (!pages || pages.has('buying')) && !closedTo(box, me).has('buying')
  const waits = useMemo(() => waitsOf(box as World).filter((one) => one.is === 'goods' || !bare), [box, rows, trips, batches, buys, orders, bare])
  if (!waits.length) return null
  return <details data-waits="">
    <summary>{t.since} · <b className="text-crit">{waits.length}</b></summary>
    {waits.slice(0, SHOWN).map((one) => { const order = box.one('order', one.order), buy = one.buy && opens ? box.one('buy', one.buy) : undefined; return <div key={one.key} data-is={one.is}>
      <a href={to('stock', 'thing', one.row)}>{rowName(box, one.row)}</a>
      <span>{formatDate(`${one.day}T12:00`, undefined, { day: 'numeric', month: 'short' })}{order ? <> · <a href={to('orders', order.id)}>{order.number}</a></> : null}</span>
      <span className="text-warn">{one.is === 'goods' ? t.goods : t.price}</span>
      {buy ? <a href={to('buying', buy.id)}>{one.is === 'price' ? t.type : t.draft} · {buy.number}</a> : null}
      <b>{formatNumber(one.n)}</b>
    </div> })}
    {waits.length > SHOWN && <div><span>{t.shown.replace('{n}', String(SHOWN))}</span></div>}
  </details>
}
export function Ahead() {
  const box = useBox(), t = useT(), { currency } = useHouse(), trips = useAll('trip'), buys = useAll('buy')
  const waiting = trips.flatMap(one => one.ahead ? [{ ...one, ...one.ahead }] : [])
  const covered = trips.flatMap(one => one.cover ? [{ ...one, ...one.cover }] : []).reverse()
  if (!waiting.length && !covered.length) return <section className="stock-ahead" data-only=""><Unknown /></section>
  const money = (n: number) => minor(n, currency, true, true)
  const drafts = buys.filter(b => b.state === 'draft' && waiting.some(w => b.who === w.supplier && b.lines.some(l => l.stock === w.row)))
  return <section className="stock-ahead">
    <Unknown />
    {waiting.length > 0 && <details>
      <summary>{t.waiting} · <b className="text-crit">{waiting.reduce((n, one) => n + one.n, 0)}</b> · {t.due}</summary>
      {waiting.map(one => <div key={one.id}>
        <a href={to('stock', 'thing', one.row)}>{rowName(box, one.row)}</a>
        <span>{one.on} · {one.order} · {one.supplier}{one.place ? ' · ' + one.place : ''}</span>
        {one.awaiting && <span className="text-warn">{t.unknown}{one.revenue == null ? '' : ' · ' + money(one.revenue)}</span>}
        <b>{one.n}</b>
      </div>)}
      {drafts.length > 0 && <div>{t.drafts}{drafts.map(b => <a key={b.id} href={to('buying', b.id)}>{b.number}</a>)}</div>}
    </details>}
    {covered.length > 0 && <details>
      <summary>{t.history} · {covered.length}</summary>
      {covered.map(one => <div key={one.id}>
        <a href={to('stock', 'thing', one.row)}>{rowName(box, one.row)}</a>
        <span>{one.recorded} · {one.order} · {one.n} × {money(one.cost)} {t.each}</span>
        {one.closed && <span>{t.closed}</span>}
        {one.profit != null && <b>{t.profit} {money(one.profit)}</b>}
      </div>)}
    </details>}
  </section>
}
