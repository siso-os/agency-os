// origin: siso build. On a product: who of the suppliers has it today, whether it is sold while we have none, and the one switch that beats every rule. On the
// lists: the rule for the whole house.
import { useMemo } from 'react'
import { SegmentedControl, StatusBadge, Switch, formatNumber, getLocale } from '@siso-blocks/bos/ui'
import { useNow } from '@siso-blocks/bos'
import { useAll, useBox, useHouse, useMe } from '../base/box.ts'
import type { Row } from '../base/model.ts'
import { words } from '../base/words.ts'
import { minor } from '../money/sums.ts'
import { isOwner } from '../base/line.ts'
import { hiddenSupplier, limitsOf, noSupplierListPrices } from '../roles/api.ts'
import { Piece } from '../store/life.tsx'
import { fill } from '../store/words.ts'
import { ageLabel, lastFrom, pickFrom, setTheirs, supplierStockIndex, supplierSummaryOf, type SupplierAvailabilityEntry } from './theirs.ts'
import { useMaySupply } from './use.ts'
import './from-them.css'

const useF = words({
  title: 'Sold while a supplier has it', stockTitle: 'Supplier stock', rule: 'By the rule', always: 'Always', never: 'Never', has: '{who} has {n}, by their list of today', hasSome: '{who} has it, by their list of today', more: '{n} suppliers have it today', ask: '{who} has it in several colours: ask whether this one is there', askAge: 'Ask whether a supplier has this colour ({age})', again: 'ask again', none: 'No supplier has it by a fresh list',
  stale: 'Stale reading — not certain ({age})', orderable: 'Can be ordered from a supplier', orderableAge: 'Can be ordered from a supplier ({age})', orderableStale: 'Uncertain: last reading is stale ({age})',
  picks: 'It would be bought from {who}: {why}.', only: 'the only one who has it', enough: 'the only one who has enough', price: 'the cheapest', last: 'brought it last', list: 'first on your lists', at: '{who}, {v}',
  isRule: 'When you have none, it is sold as long as one of them has it.', isOff: 'The rule is off: only what lies here is sold.', isAlways: 'It is sold even when nobody is known to have it. Other shops are told at least 5.', isNever: 'Only what lies here is sold, whatever the rule says.',
  house: 'Sell what only a supplier has', houseWhy: 'When you have none, a product is sold while a supplier has it by a list no older than a day. The purchase is written for the order and waits for a yes. Picked is who has it, has enough, is cheapest, brought it last, stands first here.',
  short: 'Write a purchase when a sale goes beyond the stock', shortWhy: 'At the counter too. The sale is saved first. Then the supplier and the cost are filled in, and whoever buys confirms. Only for what is sold from now on.',
}, {
  title: 'Bán khi nhà cung cấp còn', stockTitle: 'NCC còn', rule: 'Theo quy tắc', always: 'Luôn bán', never: 'Không', has: '{who} còn {n}, theo bảng hàng hôm nay', hasSome: '{who} còn hàng, theo bảng hàng hôm nay', more: '{n} nhà cung cấp còn hàng hôm nay', ask: '{who} còn hàng nhưng bảng gộp nhiều màu: hỏi lại xem còn màu này không', askAge: 'Hỏi lại nhà cung cấp xem còn màu này không ({age})', again: 'hỏi lại', none: 'Không ai còn hàng theo bảng hàng mới',
  stale: 'Dữ liệu cũ — không chắc chắn ({age})', orderable: 'Có thể đặt hàng', orderableAge: 'Có thể đặt hàng ({age})', orderableStale: 'Chưa chắc chắn: lần đọc đã cũ ({age})',
  picks: 'Sẽ mua của {who}: {why}.', only: 'chỉ họ còn hàng', enough: 'chỉ họ còn đủ', price: 'rẻ nhất', last: 'lần trước mua của họ', list: 'đứng đầu danh sách', at: '{who}, {v}',
  isRule: 'Khi mình hết hàng, vẫn bán chừng nào còn một nơi có.', isOff: 'Quy tắc đang tắt: chỉ bán hàng có trong kho.', isAlways: 'Vẫn bán dù không rõ ai còn hàng. Nơi bán khác được báo ít nhất 5.', isNever: 'Chỉ bán hàng có trong kho, dù quy tắc nói gì.',
  house: 'Bán hàng chỉ nhà cung cấp có', houseWhy: 'Khi mình hết hàng, vẫn bán nếu nhà cung cấp còn, theo bảng hàng không quá một ngày. Phiếu mua được soạn cho đơn và chờ duyệt. Thứ tự chọn: còn hàng, còn đủ, rẻ nhất, lần trước mua, đứng đầu danh sách.',
  short: 'Tự soạn phiếu mua khi bán quá tồn kho', shortWhy: 'Cả khi bán tại quầy. Đơn bán được lưu trước. Sau đó nhà cung cấp và giá vốn được điền sẵn, người mua hàng xác nhận. Chỉ áp dụng cho đơn bán từ bây giờ.',
})
type Said = 'rule' | 'always' | 'never'
export function FromThem({ row, may, entry }: { row: Row; may: boolean; entry?: SupplierAvailabilityEntry }) {
  const box = useBox(), me = useMe(), roles = useAll('role'), f = useF(), house = useHouse(), sees = useMaySupply(), now = useNow(600_000), lists = useAll('supply'), pairs = useAll('pair'), buys = useAll('buy'), rates = useAll('rate'), vi = getLocale() === 'vi'
  const limits = useMemo(() => limitsOf(box, me), [box, me, roles])
  const hideNames = hiddenSupplier(limits), showPrices = !noSupplierListPrices(box, limits)
  const index = useMemo(() => (hideNames ? undefined : supplierStockIndex(box, now)), [box, hideNames, now, lists, pairs, buys, rates, house])
  const some = index?.offers.get(row.id) ?? [], stock = index?.stocks.get(row.id)
  const first = useMemo(() => (hideNames ? undefined : pickFrom(some, 1, lastFrom(box, row.id))), [box, hideNames, some, buys, row.id])
  const set: Said = row.theirs ?? 'rule', sold = hideNames ? !!entry?.orderable : !!index?.fromThem(row)
  if (hideNames) {
    const hiddenView = entry?.hidden ? { entry, summary: supplierSummaryOf(entry, now, vi, formatNumber) } : undefined
    return !hiddenView || hiddenView.summary.kind === 'none' ? null : (
      <Piece title={f.stockTitle}>
        <div className="fm-from" data-sold={sold ? '' : undefined}>
          <p>{hiddenView.entry.stale ? <StatusBadge tone="warn">{fill(f.orderableStale, { age: ageLabel(hiddenView.entry.readAt, now, vi) })}</StatusBadge> : <b>{hiddenView.entry.ask ? fill(f.askAge, { age: ageLabel(hiddenView.entry.readAt, now, vi) }) : hiddenView.entry.readAt === undefined ? f.orderable : fill(f.orderableAge, { age: ageLabel(hiddenView.entry.readAt, now, vi) })}</b>}</p>
        </div>
      </Piece>
    )
  }
  const asked = stock?.asks.find((one) => !one.stale), allOffers = [...(stock?.fresh ?? []), ...(stock?.staleOffers ?? []), ...(stock?.asks ?? [])]
  const who = first && (showPrices && first.offer.cents !== undefined ? fill(f.at, { who: first.offer.who, v: minor(first.offer.cents, house.currency, true) }) : first.offer.who)
  const freshAge = stock?.readAt !== undefined ? ageLabel(stock.readAt, now, vi) : undefined
  const staleAge = stock?.staleOnly ? ageLabel(stock.staleReadAt, now, vi) : undefined
  return !lists.length && !row.theirs && !stock ? null : (
    <Piece title={sees.write ? f.title : f.stockTitle}>
      <div className="fm-from" data-sold={sold ? '' : undefined}>
        <p><b>{first ? (first.of > 1 ? fill(f.more, { n: formatNumber(first.of) }) : fill(first.offer.left === undefined ? f.hasSome : f.has, { who: first.offer.who, n: formatNumber(stock?.maxOne ?? first.offer.left ?? 0) })) : asked ? fill(f.ask, { who: asked.who }) : f.none}</b>{freshAge ? <small>{freshAge}</small> : null}{first && first.of > 1 ? <small>{fill(f.picks, { who: who!, why: f[first.by] })}</small> : null}</p>
        {stock?.staleOnly && staleAge ? <StatusBadge tone="warn">{fill(f.stale, { age: staleAge })}</StatusBadge> : null}
        {allOffers.map((offer) => (
          <small key={JSON.stringify([offer.list, offer.seller, offer.code])}>
            {offer.who} · <span translate="no" className="notranslate">{offer.code}</span>
            {offer.colour ? ` · ${offer.colour}` : ''}
            {offer.ask ? ` · ${f.again}` : ''}
            {offer.remaining !== undefined ? ` · ${formatNumber(offer.remaining)}` : offer.left !== undefined ? ` · ${formatNumber(offer.left)}` : ''}
            {showPrices && offer.cents !== undefined ? ` · ${minor(offer.cents, house.currency, true)}` : ''}
            {` · ${ageLabel(offer.readAt, now, vi)}`}
            {offer.stale ? ` (${vi ? 'cũ' : 'stale'})` : ''}
          </small>
        ))}
        {may && sees.write ? <SegmentedControl label={f.title} value={set} onValueChange={(next) => setTheirs(box, row.id, next === 'rule' ? undefined : (next as 'always' | 'never'))} options={[{ value: 'rule', label: f.rule }, { value: 'always', label: f.always }, { value: 'never', label: f.never }]} /> : null}
        {sees.write ? <small>{set === 'always' ? f.isAlways : set === 'never' ? f.isNever : house.sellsTheirs ? f.isRule : f.isOff}</small> : null}
      </div>
    </Piece>
  )
}
/** The rule of the house, under the lists it goes by. */
export function SellsRule() {
  const box = useBox(), f = useF(), house = useHouse(); if (!isOwner(box.one('person', box.me))) return null
  return <label className="fm-rule"><span><b>{f.house}</b><small>{f.houseWhy}</small></span><Switch hideLabel label={f.house} checked={!!house.sellsTheirs} onCheckedChange={(on) => box.patch('house', 'house', { sellsTheirs: on ? true : undefined })} /></label>
}
/** A draft purchase for every sale beyond the stock. Turned on, it counts from that moment: what was sold before is somebody's own to buy. */
export function ShortRule() {
  const box = useBox(), f = useF(), house = useHouse(); if (!isOwner(box.one('person', box.me))) return null
  return <label className="fm-rule"><span><b>{f.short}</b><small>{f.shortWhy}</small></span><Switch hideLabel label={f.short} checked={!!house.sellingPolicy?.buyShort} onCheckedChange={(on) => box.patch('house', 'house', { sellingPolicy: { ...house.sellingPolicy, buyShort: on ? Date.now() : 0 } })} /></label>
}
