// origin: siso build. The sales report's own period, shop, staff, currency and linked order facts.
import { useDeferredValue, useMemo, useState } from 'react'
import { Button, NumberBand, numberAt, type NumberSelection } from '@siso-blocks/bos/ui'
import { ClaySpot } from '../base/art.tsx'
import { useBox, useHouse } from '../base/box.ts'
import type { BoardFilter } from '../base/model.ts'
import { heldBack, useQuietSince } from '../base/reading.ts'
import { dayWords } from '../fields/values.ts'
import { usePicture } from '../files/use-kept.ts'
import { usePictures } from '../orders/things.tsx'
import { useClosed } from '../roles/sees.ts'
import { pictureAtSize } from '../sample/common/pictures.ts'
import { FactRows } from './draw.tsx'
import { needs, refuseAsk } from './facts.ts'
import { salesAsk, salesSeries } from './sales-series.ts'
import { useAnswer } from './hooks.ts'

export { salesAsk, salesSeries } from './sales-series.ts'

export function SalesBand({ filter }: { filter: BoardFilter }) {
  const box = useBox(), { lang } = useHouse(), vi = lang === 'vi', ask = salesAsk(filter)
  const closed = useClosed(needs(box, ask), 'money'), since = useQuietSince()
  const answer = useAnswer(ask, !closed && !refuseAsk(box, box.me, ask))
  const series = useMemo(() => answer && salesSeries(answer), [answer])
  const [selection, select] = useState<NumberSelection>({}), [limit, more] = useState(12)
  const selected = useMemo(() => series && (selection.day || selection.part) ? numberAt(series, selection).rows : undefined, [series, selection])
  const rows = useDeferredValue(selected), pictures = usePictures()
  const photo = usePicture(selection.day && selected ? pictures(box.one('order', selected[0]?.on.id)?.lines[0]?.stock) : undefined)
  if (closed || !answer || !series || heldBack(answer.unit.say(series.all.value / answer.unit.scale), since).is === 'unread') return null
  const days = ask.only?.days ?? 30
  return <section style={{ marginBlock: '12px 24px' }}>
    <NumberBand series={series} selection={selection} onSelect={next => { select(next); more(12) }}
      label={vi ? 'Doanh thu' : 'Sales'} axis={vi ? `${days} ngày qua` : `Last ${days} days`}
      count={n => vi ? `${n} đơn hàng` : `${n} order${n === 1 ? '' : 's'}`} date={dayWords}
      format={value => answer.unit.say(value / answer.unit.scale)}
      art={<ClaySpot name="order-bag" size={120} />} picture={photo ? pictureAtSize(photo, 320) ?? photo : photo} />
    {rows ? <><FactRows facts={rows} answer={answer} most={limit} links />
      {rows.length > limit ? <Button variant="ghost" onClick={() => more(limit + 24)}>{vi ? 'Xem thêm' : 'Show more'}</Button> : null}</> : null}
  </section>
}
