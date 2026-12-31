// origin: siso build. On a product: who of the suppliers has it today, whether it is sold while we have none, and the one switch that beats every rule. On the
// lists: the rule for the whole house.
import { useMemo } from 'react'
import { SegmentedControl, Switch, formatNumber } from '@siso-blocks/bos/ui'
import { useNow } from '@siso-blocks/bos'
import { useAll, useBox, useHouse } from '../base/box.ts'
import type { Row } from '../base/model.ts'
import { words } from '../base/words.ts'
import { minor } from '../money/sums.ts'
import { isOwner } from '../base/line.ts'
import { Piece } from '../store/life.tsx'
import { fill } from '../store/words.ts'
import { fromThem, lastFrom, offersIn, pickFrom, setTheirs } from './theirs.ts'
import { useMaySupply } from './use.ts'
import './from-them.css'

const useF = words({
  title: 'Sold while a supplier has it', rule: 'By the rule', always: 'Always', never: 'Never', has: '{who} has {n}, by their list of today', hasSome: '{who} has it, by their list of today', more: '{n} suppliers have it today', none: 'No supplier has it by a list of today',
  picks: 'It would be bought from {who}: {why}.', only: 'the only one who has it', enough: 'the only one who has enough', price: 'the cheapest', last: 'brought it last', list: 'first on your lists', at: '{who}, {v}',
  isRule: 'When you have none, it is sold as long as one of them has it.', isOff: 'The rule is off: only what lies here is sold.', isAlways: 'It is sold even when nobody is known to have it. Other shops are told at least 5.', isNever: 'Only what lies here is sold, whatever the rule says.',
  house: 'Sell what only a supplier has', houseWhy: 'When you have none, a product is sold while a supplier has it by a list no older than a day. The purchase is written for the order and waits for a yes. Picked is who has it, has enough, is cheapest, brought it last, stands first here.',
}, {
  title: 'Bán khi nhà cung cấp còn', rule: 'Theo quy tắc', always: 'Luôn bán', never: 'Không', has: '{who} còn {n}, theo bảng hàng hôm nay', hasSome: '{who} còn hàng, theo bảng hàng hôm nay', more: '{n} nhà cung cấp còn hàng hôm nay', none: 'Không ai còn hàng theo bảng hàng hôm nay',
  picks: 'Sẽ mua của {who}: {why}.', only: 'chỉ họ còn hàng', enough: 'chỉ họ còn đủ', price: 'rẻ nhất', last: 'lần trước mua của họ', list: 'đứng đầu danh sách', at: '{who}, {v}',
  isRule: 'Khi mình hết hàng, vẫn bán chừng nào còn một nơi có.', isOff: 'Quy tắc đang tắt: chỉ bán hàng có trong kho.', isAlways: 'Vẫn bán dù không rõ ai còn hàng. Nơi bán khác được báo ít nhất 5.', isNever: 'Chỉ bán hàng có trong kho, dù quy tắc nói gì.',
  house: 'Bán hàng chỉ nhà cung cấp có', houseWhy: 'Khi mình hết hàng, vẫn bán nếu nhà cung cấp còn, theo bảng hàng không quá một ngày. Phiếu mua được soạn cho đơn và chờ duyệt. Thứ tự chọn: còn hàng, còn đủ, rẻ nhất, lần trước mua, đứng đầu danh sách.',
})
type Said = 'rule' | 'always' | 'never'
export function FromThem({ row, may }: { row: Row; may: boolean }) {
  const box = useBox(), f = useF(), house = useHouse(), sees = useMaySupply(), now = useNow(600_000), lists = useAll('supply'), pairs = useAll('pair'), buys = useAll('buy'), rates = useAll('rate')
  const offers = useMemo(() => offersIn(box, now), [box, now, lists, pairs, rates, house]), some = offers.get(row.id) ?? [], first = useMemo(() => pickFrom(some, 1, lastFrom(box, row.id)), [box, some, buys, row.id]), set: Said = row.theirs ?? 'rule', sold = !!fromThem(box, house, row, offers)
  if (!sees.write || (!lists.length && !row.theirs)) return null
  const who = first && (sees.money && first.offer.cents !== undefined ? fill(f.at, { who: first.offer.who, v: minor(first.offer.cents, house.currency, true) }) : first.offer.who)
  return (
    <Piece title={f.title}>
      <div className="fm-from" data-sold={sold ? '' : undefined}>
        <p><b>{first ? (first.of > 1 ? fill(f.more, { n: formatNumber(first.of) }) : fill(first.offer.left === undefined ? f.hasSome : f.has, { who: first.offer.who, n: formatNumber(first.offer.left ?? 0) })) : f.none}</b>{first && first.of > 1 ? <small>{fill(f.picks, { who: who!, why: f[first.by] })}</small> : null}</p>
        {some.map(offer => offer.colour && <small key={JSON.stringify([offer.seller, offer.code])}>
          {offer.who} · <span translate="no" className="notranslate">{offer.code}</span> · {offer.colour}
          {offer.left !== undefined && ' · ' + formatNumber(offer.left)}
        </small>)}
        {may ? <SegmentedControl label={f.title} value={set} onValueChange={(next) => setTheirs(box, row.id, next === 'rule' ? undefined : (next as 'always' | 'never'))} options={[{ value: 'rule', label: f.rule }, { value: 'always', label: f.always }, { value: 'never', label: f.never }]} /> : null}
        <small>{set === 'always' ? f.isAlways : set === 'never' ? f.isNever : house.sellsTheirs ? f.isRule : f.isOff}</small>
      </div>
    </Piece>
  )
}
/** The rule of the house, under the lists it goes by. */
export function SellsRule() {
  const box = useBox(), f = useF(), house = useHouse(); if (!isOwner(box.one('person', box.me))) return null
  return <label className="fm-rule"><span><b>{f.house}</b><small>{f.houseWhy}</small></span><Switch hideLabel label={f.house} checked={!!house.sellsTheirs} onCheckedChange={(on) => box.patch('house', 'house', { sellsTheirs: on ? true : undefined })} /></label>
}
