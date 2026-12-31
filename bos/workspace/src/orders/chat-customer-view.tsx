// origin: siso build. Whoever a draft is for becomes a customer from the order itself. A phone number we know already leads to that customer instead.
import { useState } from 'react'
import { Button, Field, Input, useToast } from '@siso-blocks/bos/ui'
import { useBox } from '../base/box.ts'
import { rowName } from '../base/links.ts'
import { words } from '../base/words.ts'
import type { Order } from '../base/model.ts'

const useT = words(
  { name: 'Name', phone: 'Phone', place: 'Address', save: 'Save the customer', done: 'Saved as a customer', known: 'This phone number is already {who}.', link: 'Use that customer', not: 'It could not be saved.' },
  { name: 'Tên', phone: 'Số điện thoại', place: 'Địa chỉ', save: 'Lưu khách', done: 'Đã lưu khách', known: 'Số này đã là của {who}.', link: 'Dùng khách này', not: 'Chưa lưu được.' },
)

export function ChatCustomer({ order, onDone }: { order: Order; onDone: () => void }) {
  const box = useBox(), t = useT(), { toast } = useToast(), [busy, setBusy] = useState(false), [known, setKnown] = useState('')
  const [name, setName] = useState(order.who), [phone, setPhone] = useState(order.to?.phone ?? ''), [place, setPlace] = useState(order.place ?? '')
  const save = async () => {
    setBusy(true)
    const said = await box.source.orderCustomer?.({ action: 'create', orderId: order.id, name, phone, place }).finally(() => setBusy(false))
    if (said?.ok) { toast({ type: 'success', title: t.done }); return onDone() }
    const row = ((await said?.json().catch(() => null)) as { existingRow?: string } | null)?.existingRow
    if (row) setKnown(row); else toast({ type: 'error', title: t.not })
  }
  return (
    <form className="ws-ord-bfs" onSubmit={(event) => { event.preventDefault(); void save() }}>
      <Field label={t.name} required>{(props) => <Input {...props} value={name} maxLength={160} onChange={(event) => setName(event.target.value)} />}</Field>
      <Field label={t.phone}>{(props) => <Input {...props} type="tel" value={phone} onChange={(event) => { setPhone(event.target.value); setKnown('') }} />}</Field>
      <Field label={t.place}>{(props) => <Input {...props} value={place} onChange={(event) => setPlace(event.target.value)} />}</Field>
      {known ? <p className="ws-ord-bfs-empty" role="status">{t.known.replace('{who}', () => rowName(box, known))}</p> : null}
      <div className="ws-ord-bfs-actions">{known
        ? <Button onClick={() => { box.patch('order', order.id, { row: known, who: rowName(box, known) }); onDone() }}>{t.link}</Button>
        : <Button type="submit" disabled={busy || !name.trim()}>{t.save}</Button>}</div>
    </form>
  )
}
