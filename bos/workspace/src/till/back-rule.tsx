// origin: siso build. How much cash one person gives back over the counter before somebody else has to say yes (`order-rules/acts.ts`).
import { useState } from 'react'
import { useBox, useHouse } from '../base/box.ts'
import { isOwner } from '../base/line.ts'
import { words } from '../base/words.ts'
import { cashBackOf } from '../order-rules/api.ts'
import { Amount } from './fold.tsx'

const useT = words(
  { title: 'Giving money back', why: 'More cash than this, and every bank transfer, waits for a second person to say yes. Somebody who works alone goes ahead, and it stands in the book.', most: 'Cash one person may give back on a receipt' },
  { title: 'Trả lại tiền', why: 'Trả tiền mặt nhiều hơn mức này, và mọi lần chuyển khoản, đều cần người thứ hai duyệt. Ai làm việc một mình vẫn trả được, và sổ sẽ ghi lại.', most: 'Tiền mặt một người được tự trả cho mỗi hoá đơn' },
)
export function BackRule() {
  const box = useBox(), house = useHouse(), t = useT(), now = cashBackOf(house), [typed, setTyped] = useState(now)
  if (!isOwner(box.one('person', box.me))) return null
  return <section id="back-rule"><h2>{t.title}<small>{t.why}</small></h2><div onBlur={() => { if (typed !== now) box.patch('house', 'house', { till: { ...house.till, backOver: typed } }) }}><Amount label={t.most} value={now} currency={house.currency} onValue={setTyped} /></div></section>
}
