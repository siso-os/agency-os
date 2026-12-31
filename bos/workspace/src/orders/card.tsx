// origin: siso build. What a business that sells sees of its orders on the first page: the day so far, and what has to go out.
import { useMemo } from 'react'
import { useNow } from '@siso-blocks/bos'
import { useAll, useBox } from '../base/box.ts'
import { count, dayStart, to, words } from '../base/words.ts'
import { Bare, CardLine, HomeCard, put, shots } from '../home/card.tsx'
import { changeOf, ownMoney, takingsOf } from '../today/board.ts'
import { full, short } from '../today/say.ts'
import { needOf, tillOf } from '../order-rules/door.ts'
import { useClosed } from '../roles/sees.ts'
import { usePictures } from './things.tsx'

const useT = words(
  { sold: 'sold today', soldLast: 'sold yesterday', orders: 'order|orders', none: 'Nothing sold yet', more: '{n}% more than yesterday by now', less: '{n}% less than yesterday by now', out: 'orders to send', allOut: 'Everything is on its way', ready: '{n} ready to hand over', make: '{n} to make ready' },
  { sold: 'bán hôm nay', soldLast: 'bán hôm qua', orders: 'đơn', none: 'Chưa bán được gì', more: 'Tăng {n}% so với cùng giờ hôm qua', less: 'Giảm {n}% so với cùng giờ hôm qua', out: 'đơn cần gửi', allOut: 'Đơn nào cũng đã gửi', ready: '{n} đơn chờ giao', make: '{n} đơn cần soạn' },
)
export function Sold() {
  const box = useBox(), t = useT(), now = useNow(60_000), currency = ownMoney(box), orders = useAll('order')
  const day = useMemo(() => { const it = takingsOf(orders, currency, now); if (it.sold.many) return { ...it, quiet: false }; const before = takingsOf(orders, currency, dayStart(now) - 1); return before.sold.many ? { ...before, quiet: true } : { ...it, quiet: false } }, [orders, currency, now]), change = changeOf(day.sold.cents, day.was.cents)
  if (useClosed(['order'], 'money')) return null
  return <HomeCard href={to('orders')} icon="BarChart3:action" hue={262} art={<CardLine points={day.course} />} figure={short(day.sold.cents, currency)} whole={full(day.sold.cents, currency)} says={day.quiet ? t.soldLast : t.sold} line={day.sold.many ? [count(day.sold.many, t.orders), !day.quiet && change ? put(change > 0 ? t.more : t.less, Math.abs(change)) : ''].filter(Boolean).join(' · ') : t.none} />
}
export function Out() {
  const box = useBox(), t = useT(), pictures = usePictures(), orders = useAll('order'), payments = useAll('payment'), bills = useAll('bill')
  const out = useMemo(() => { const till = tillOf(box); return orders.flatMap((order) => { const need = needOf(order, till.order(order)); return need === 'confirm' || need === 'make' || need === 'hand' ? [{ order, need }] : [] }) }, [box, orders, payments, bills]), hand = out.filter((one) => one.need === 'hand').length
  return <HomeCard of={['order']} sum href={to('orders')} icon="PackageCheck:ok" hue={190} art={shots(out.flatMap(({ order }) => order.lines.map((one) => pictures(one.stock)))) ?? <Bare id={out.length ? 'deliver' : 'emptyDone'} />} figure={String(out.length)} says={t.out} line={!out.length ? t.allOut : hand ? put(t.ready, hand) : put(t.make, out.length)} />
}
