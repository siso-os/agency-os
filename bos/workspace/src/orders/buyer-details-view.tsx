// origin: siso build. Puts right who an order that is agreed is for. What was sold, the prices and what is paid stay as they are.
import { useState } from 'react'
import { Button, Field, Input, useToast } from '@siso-blocks/bos/ui'
import { useBox, useHouse } from '../base/box.ts'
import { when, words } from '../base/words.ts'
import type { Order } from '../base/model.ts'
import { serverSays } from './said.ts'

const useT = words(
  { sub: 'The order and its bill take this over. What was sold, the prices and what is paid stay as they are.', who: 'Customer', place: 'Address', phone: 'Phone of whoever receives it', why: 'Why it changes', save: 'Save', done: 'Put right on the order and its bill', was: 'Was', history: 'Changed before', unchanged: 'Nothing is different yet.', closed: 'That month is closed in the books.', not: 'This order cannot be changed now.' },
  { sub: 'Đơn và hoá đơn đi kèm đổi theo. Hàng bán, giá và tiền đã trả giữ nguyên.', who: 'Khách', place: 'Địa chỉ', phone: 'Số điện thoại người nhận', why: 'Lý do sửa', save: 'Lưu', done: 'Đã sửa trên đơn và hoá đơn', was: 'Trước đó', history: 'Những lần đã sửa', unchanged: 'Chưa có gì khác.', closed: 'Sổ tháng đó đã khoá.', not: 'Đơn này lúc này không sửa được.' },
)

export function BuyerDetails({ order, onDone }: { order: Order; onDone: () => void }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), { toast } = useToast(), [busy, setBusy] = useState(false)
  const [who, setWho] = useState(order.who), [place, setPlace] = useState(order.place ?? ''), [phone, setPhone] = useState(order.to?.phone ?? ''), [why, setWhy] = useState('')
  const save = async () => {
    setBusy(true)
    const said = await box.source.orderBuyer?.({ orderId: order.id, who, place, to: { ...(order.to?.name ? { name: order.to.name } : {}), phone }, why }).finally(() => setBusy(false))
    if (said?.ok) { toast({ type: 'success', title: t.done }); return onDone() }
    const stop = ((await said?.json().catch(() => null)) as { why?: string } | null)?.why
    toast({ type: 'error', title: stop === 'unchanged' ? t.unchanged : stop === 'closed' ? t.closed : serverSays(stop, lang) ?? t.not })
  }
  return (
    <form className="ws-ord-bfs" onSubmit={(event) => { event.preventDefault(); void save() }}>
      <p className="ws-ord-bfs-empty">{t.sub}</p>
      <Field label={t.who}>{(props) => <Input {...props} value={who} onChange={(event) => setWho(event.target.value)} />}</Field>
      <Field label={t.place}>{(props) => <Input {...props} value={place} onChange={(event) => setPlace(event.target.value)} />}</Field>
      <Field label={t.phone}>{(props) => <Input {...props} type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} />}</Field>
      <Field label={t.why} required>{(props) => <Input {...props} value={why} maxLength={500} onChange={(event) => setWhy(event.target.value)} />}</Field>
      <div className="ws-ord-bfs-actions"><Button type="submit" disabled={busy || !who.trim() || !why.trim()}>{t.save}</Button></div>
      {order.buyerFixes?.length ? <section className="ws-ord-rpt"><h3>{t.history}</h3><ul className="ws-ord-rpt-list">
        {order.buyerFixes.map((one) => <li className="ws-ord-rpt-card" key={one.id}><strong>{one.why}</strong><div className="ws-ord-rpt-meta"><span>{t.was}: {[one.was.who, one.was.place, one.was.to?.phone].filter(Boolean).join(' · ')}</span><span>{box.one('person', one.by)?.name} · {when(one.at)}</span></div></li>)}
      </ul></section> : null}
    </form>
  )
}
