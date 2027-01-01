// origin: siso build. The products as pictures: for whoever knows a thing by how it looks. The picture, the name, the price and what is left; a tick in the
// corner once somebody points at it.
import { isFar } from '../base/far.ts'
import { WhenRead } from '../base/far-text.tsx'
import { RowMenu, usePhone } from '@siso-blocks/bos/desk'
import { daysFrom } from '../stock/shelf.ts'
import { minorDigits, useNow } from '@siso-blocks/bos'
import { formatNumber, getLocale } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { Make } from '../base/make.tsx'
import { dayKey, dayWords, money } from '../fields/values.ts'
import { fill } from '../store/words.ts'
import { supplierSummaryOf, type Need, type Thing } from './list.ts'
import { Records } from '../base/records.tsx'
import { ThingPicture } from '../base/thing-picture.tsx'
import { useHas } from '../modules.tsx'
import { useMayBuy } from '../buying/use.ts'
import { incoming, soldRecently } from './movement.ts'
import { go, words } from '../base/words.ts'
import { useT, type Said } from './words.ts'

export const leftSays = (one: Pick<Thing, 'level' | 'state'>, t: Said) => (one.level === undefined ? '' : one.state === 'out' ? t.noneNow : `${fill(t.nLeft, { n: formatNumber(one.level) })}${one.state === 'low' ? `, ${t.runsLow}` : ''}`)
const useProduct = words(
  { late: '{n} days late', yesterday: '1 day late', order: 'Order more', sold: 'Sold in 30 days', coming: 'On the way' },
  { late: 'Trễ {n} ngày', yesterday: 'Trễ 1 ngày', order: 'Đặt thêm', sold: 'Đã bán trong 30 ngày', coming: 'Đang về' },
)
function Movement({ one, buying }: { one: Thing; buying: boolean }) {
  const t = useProduct(), box = useBox(), buys = useAll('buy')
  if (one.item?.level === undefined) return null
  const sold = soldRecently(box, one), arrivals = incoming(one.id, one.item.coming, buying ? buys : [])
  return <>
    {sold !== undefined && <span>{t.sold} · {formatNumber(sold)}</span>}
    {arrivals.map(([day, count]) => {
      const late = day ? daysFrom(day, dayKey(Date.now())) : 0
      return <span key={day}>{t.coming} · {formatNumber(count)}{late > 0 ? <span className="text-warn"> · {late === 1 ? t.yesterday : fill(t.late, { n: formatNumber(late) })}</span> : day && ' · ' + dayWords(day)}</span>
    })}
  </>
}
export function Tiles({ things, onOpen, ticked, onTick }: { things: Thing[]; onOpen: (id: string, need?: Need) => void; ticked: ReadonlySet<string>; onTick?: (next: Set<string>) => void }) {
  const t = useT(), house = useHouse(), product = useProduct(), now = useNow(600_000), vi = getLocale() === 'vi'
  const has = useHas(), may = useMayBuy(), buying = has('buying') && may.write
  // On phones the page supplies onTick only after Choose several.
  const phone = usePhone(), picking = ticked.size > 0 || (phone && !!onTick)
  const turn = (id: string, on: boolean) => { const next = new Set(ticked); if (on) next.add(id); else next.delete(id); onTick?.(next) }
  return <Records label={t.title} rows={things} initial="card" content={(one, size) => {
    const scarce = one.state === 'low' || one.state === 'out'
    const order = scarce && buying && one.item?.level !== undefined ? { label: product.order, run: () => go('buying', 'order', one.id) } : undefined
    const status = <span className={scarce ? 'text-warn' : undefined}>{leftSays(one, t) || t[one.state]}</span>
    const sup = supplierSummaryOf(one.theirs, now, vi, formatNumber)
    const supNode = sup.kind !== 'none' ? <span className={sup.stale ? 'text-warn' : undefined}>{t.theirs}: {sup.label}{sup.detail ? ` · ${sup.detail}` : ''}</span> : null
    return {
      name: one.name, selected: ticked.has(one.id),
      picture: <ThingPicture first src={one.pictures[0]} name={one.name} />,
      state: status, who: size === 'open' && one.code ? <span>{one.code}</span> : null,
      sum: one.price === undefined ? t.ask : money(one.price / 10 ** minorDigits(one.currency), one.currency, one.currency === house.currency, true),
      line: one.brand ? <Make name={one.brand} /> : undefined, compactLine: <Make name={one.brand} after={status} />,
      facts: <>{supNode}<Movement one={one} buying={buying} />{isFar(one.row, one.table.sell!.words) ? <WhenRead id={one.id}>{() => null}</WhenRead> : one.words && <span>{one.words}</span>}<span>{one.online ? t.online : t.off}</span></>,
      onVisit: () => onOpen(one.id),
      act: phone && size === 'row' ? undefined : order,
      menu: <>
        {onTick && <label className="gd-record-tick" data-picking={picking || undefined}><input type="checkbox" aria-label={t.pick + ' ' + one.name} checked={ticked.has(one.id)} onChange={event => turn(one.id, event.target.checked)} /></label>}
        {size === 'row' && order && !picking && <span className="gd-record-more"><RowMenu label={t.more + ' · ' + one.name} items={[{ id: 'order', label: product.order, onSelect: order.run }]} /></span>}
      </>,
    }
  }} />
}
