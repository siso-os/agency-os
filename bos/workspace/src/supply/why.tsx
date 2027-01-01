// origin: siso build. Why a match looks wrong, in words a person can act on: what both sides say, which other code of the supplier has the same thing, or how far
// their price has moved. The same words stand on the row, in the drawer of the match and in the drawer of the product.
import { Fragment } from 'react'
import { sum } from '../base/money-say.ts'
import { words } from '../base/words.ts'
import { against, dayOf, fill, useT } from './say.ts'
import { nameOf, saidOf } from './sides.tsx'
import type { Doubt, Their } from './work.ts'

export const useWhyT = words({
  double: 'Same product as their code {list}', price: 'Their price moved {p} since the match', priceFull: 'They ask {now}. When it was matched, on {d}, it was {was}.', doubleFull: 'This supplier has two codes on this product: {list}. Part the wrong one, then the other can stay.', versus: '{name}: {theirs}, yours {ours}', more: 'and {n} more', aside: 'One is an accessory, a bundle or a small one', other: '{name} differs',
  moved: 'Buying price moved', kinds: 'Why in doubt', isDifferent: 'The sides differ', isDouble: 'Two codes, one product', isPrice: 'Price moved', isGone: 'Product is gone', isWaiting: 'Waiting for approval', waiting: 'Waiting for approval from old system', part: 'Part', partN: 'Part ({n})', partAsk: 'Part {n} matches?', partWhy: 'These codes stand among the unmatched again. You can undo it for seven days.',
}, {
  double: 'Trùng sản phẩm với mã {list}', price: 'Giá nhập đổi {p} từ lúc khớp', priceFull: 'Giá họ báo giờ là {now}. Lúc khớp ngày {d} là {was}.', doubleFull: 'Nhà này có hai mã cho sản phẩm này: {list}. Gỡ mã sai thì mã kia mới giữ được.', versus: '{name}: {theirs}, của mình {ours}', more: 'và {n} chỗ nữa', aside: 'Một bên là phụ kiện, combo hoặc bản nhỏ', other: '{name} khác nhau',
  moved: 'Giá nhập đổi', kinds: 'Vì sao nghi ngờ', isDifferent: 'Hai bên khác nhau', isDouble: 'Hai mã, một sản phẩm', isPrice: 'Giá đã đổi nhiều', isGone: 'Sản phẩm không còn', isWaiting: 'Chờ duyệt từ hệ thống cũ', waiting: 'Chờ duyệt từ hệ thống cũ', part: 'Gỡ', partN: 'Gỡ khớp ({n})', partAsk: 'Gỡ khớp {n} mã?', partWhy: 'Các mã này trở về chưa khớp. Hoàn tác được trong bảy ngày.',
})
export const DOUBTS = ['waiting', 'double', 'differs', 'price', 'gone'] as const
export const doubled = (one: Their) => !!one.doubts?.some((each) => each.of === 'double')

/** One reason in a few words. */
export function useDoubt(): (doubt: Doubt) => string {
  const t = useT(), w = useWhyT()
  return (doubt) => {
    if (doubt.of === 'gone') return t.goneRow
    if (doubt.of === 'waiting') return w.waiting
    if (doubt.of === 'double') return fill(w.double, { list: doubt.codes.join(', ') })
    if (doubt.of === 'price') return fill(w.price, { p: against(doubt.by) })
    const say = doubt.points.slice(0, 2).map((point) => { if (point.why === 'apart') return w.aside; const theirs = saidOf(t, point, point.theirs), ours = saidOf(t, point, point.ours), name = nameOf(t, point); return theirs && ours && theirs !== ours ? fill(w.versus, { name, theirs, ours }) : fill(w.other, { name }) })
    return [...say, ...(doubt.points.length > 2 ? [fill(w.more, { n: doubt.points.length - 2 })] : [])].join(' · ')
  }
}
/** What the two sides do not show by themselves: the second code, and the price then and now. */
export function MoreDoubts({ one }: { one: Their }) {
  const w = useWhyT(), since = one.held?.keptAt ?? one.held?.at ?? 0
  return <>{one.doubts?.map((doubt, n) => <Fragment key={n}>{doubt.of === 'double' ? <p className="text-sm font-medium text-crit">{fill(w.doubleFull, { list: [one.code, ...doubt.codes].join(', ') })}</p> : doubt.of === 'price' ? <p className="text-sm font-medium text-crit">{fill(w.priceFull, { now: sum(doubt.now, one.currency, true), was: sum(doubt.was, one.currency, true), d: dayOf(since) })}</p> : null}</Fragment>)}</>
}
