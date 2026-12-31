// origin: siso build. Said wherever a balance would stand that its own entries do not come to: which paper it is, and that nothing is written on it.
import { useHouse } from '../base/box.ts'
import { words } from '../base/words.ts'
import { fill, sum } from './say.ts'
import type { Uneven } from './uneven.ts'

export const useUnevenT = words({
  title: 'These do not add up', said: '{n}: shown {a}, but its entries come to {b}.', lost: '{n}: one of its entries cannot be counted.', why: 'Do not rely on this balance. Nothing is written on it until somebody who keeps the books has checked its payments and credits.', more: 'and {n} more',
}, {
  title: 'Số dư chưa khớp', said: '{n}: đang hiện {a}, nhưng cộng các bút toán ra {b}.', lost: '{n}: có một bút toán không tính được.', why: 'Đừng dựa vào số dư này. Chưa ghi thêm gì cho đến khi người giữ sổ kiểm tra lại các khoản đã trả và ghi có.', more: 'và {n} mục nữa',
})
const FIRST = 5
/** `all`: each with what its paper is called. Nothing stands here while everything adds up. */
export function UnevenNote({ all }: { all: readonly { number: string; uneven: Uneven }[] }) {
  const t = useUnevenT(), house = useHouse(); if (!all.length) return null
  return (
    <div role="alert" className="ws-buy-note text-crit">
      <b>{t.title}</b>
      {all.slice(0, FIRST).map(({ number, uneven: { shown, counted, currency } }) => { const say = (cents: number) => sum(cents, currency, currency === house.currency); return <p key={number}>{counted === undefined ? fill(t.lost, { n: number }) : fill(t.said, { n: number, a: say(shown), b: say(counted) })}</p> })}
      {all.length > FIRST ? <p>{fill(t.more, { n: all.length - FIRST })}</p> : null}
      <p>{t.why}</p>
    </div>
  )
}
