// origin: siso build. How much cash one person gives back over the counter before somebody else has to say yes (`order-rules/acts.ts`), and who needs nobody else (`base/line.ts`).
import { Switch } from '@siso-blocks/bos/ui'
import { useState } from 'react'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { isOwner } from '../base/line.ts'
import { words } from '../base/words.ts'
import { cashBackOf } from '../order-rules/api.ts'
import { Amount } from './fold.tsx'

const useT = words(
  { title: 'Giving money back', why: 'More cash than this, and every bank transfer, waits for a second person to say yes. Somebody who works alone goes ahead, and it stands in the book.', most: 'Cash one person may give back on a receipt',
    alone: 'Who acts alone', aloneWhy: 'No second person for money back, a payment written down wrong, a paid sale that is called off, paying a supplier, a cost that jumps, and a stock count that puts the stock right. Each one stands among the exceptions. Once anybody is chosen, only owners and those chosen say yes to money back of others. An AI always waits.', owner: 'Owners' },
  { title: 'Trả lại tiền', why: 'Trả tiền mặt nhiều hơn mức này, và mọi lần chuyển khoản, đều cần người thứ hai duyệt. Ai làm việc một mình vẫn trả được, và sổ sẽ ghi lại.', most: 'Tiền mặt một người được tự trả cho mỗi hoá đơn',
    alone: 'Ai được tự làm', aloneWhy: 'Không cần người thứ hai duyệt khi trả lại tiền, sửa khoản ghi nhầm, huỷ đơn đã trả tiền, trả nhà cung cấp, nhập giá vốn thay đổi nhiều hoặc hoàn tất phiếu kiểm kho. Mỗi lần đều được ghi vào danh sách ngoại lệ. Khi đã chọn, chỉ chủ và người được chọn mới duyệt trả tiền cho người khác. AI luôn phải chờ duyệt.', owner: 'Chủ' },
)
export function BackRule() {
  const box = useBox(), house = useHouse(), t = useT(), now = cashBackOf(house), [typed, setTyped] = useState(now), roles = useAll('role')
  if (!isOwner(box.one('person', box.me))) return null
  const alone = house.sellingPolicy?.alone ?? [], some = [{ id: 'owner', name: t.owner }, ...roles.filter((one) => one.deputy || alone.includes(one.id))]
  return <><section id="back-rule"><h2>{t.title}<small>{t.why}</small></h2><div onBlur={() => { if (typed !== now) box.patch('house', 'house', { till: { ...house.till, backOver: typed } }) }}><Amount label={t.most} value={now} currency={house.currency} onValue={setTyped} /></div></section>
    <section id="alone-rule"><h2>{t.alone}<small>{t.aloneWhy}</small></h2>{some.map(({ id, name }) => <Switch key={id} label={name} checked={alone.includes(id)} onCheckedChange={(on: boolean) => box.patch('house', 'house', { sellingPolicy: { ...house.sellingPolicy, alone: on ? [...alone, id] : alone.filter((one) => one !== id) } })} />)}</section></>
}
