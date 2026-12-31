import { useState } from 'react'
import { Button, Input } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { newId, type Batch } from '../base/model.ts'
import { MoneyBox, typedOf } from '../base/money-box.tsx'
import { typedCents } from '../base/money-say.ts'
import { words } from '../base/words.ts'
import { dayKey } from '../fields/values.ts'
import { minor } from '../money/sums.ts'
import './correct.css'

const useT = words({
  correct: 'Correct receipt', quantity: 'Received', cost: 'Unit cost', why: 'Reason (3–500 characters)', total: 'Receipt total',
  issued: 'Cost change on units sold', save: 'Post correction', review: 'Review change', again: 'To undo, post another correction.',
  changed: 'Changes', original: 'Original receipt', invalid: 'Check the quantity, price and reason.',
}, {
  correct: 'Sửa phiếu nhập', quantity: 'Số lượng nhập', cost: 'Đơn giá', why: 'Lý do (3–500 ký tự)', total: 'Tổng phiếu',
  issued: 'Chênh lệch giá vốn hàng đã bán', save: 'Ghi điều chỉnh', review: 'Xem thay đổi', again: 'Để hoàn tác, ghi một điều chỉnh mới.',
  changed: 'Lịch sử', original: 'Phiếu gốc', invalid: 'Kiểm tra số lượng, đơn giá và lý do.',
})

export function Receipts({ row }: { row: string }) {
  const batches = useAll('batch').filter(b => b.row === row && b.receipt)
  if (!batches.length) return null
  return <section className="stock-correct">{batches.map(b => <Correction key={b.id + '-' + b.receipt!.edits.length} batch={b} />)}</section>
}

function Correction({ batch }: { batch: Batch }) {
  const box = useBox(), t = useT(), { currency } = useHouse(), { n, cents, edits } = batch.receipt!
  const [qty, setQty] = useState(String(n)), [price, setPrice] = useState(() => typedOf(cents, currency)), [why, setWhy] = useState('')
  const [review, setReview] = useState(false), [error, setError] = useState(''), [saving, setSaving] = useState(false)
  const amount = (value: bigint | number) => minor(value, currency, true, true)
  const units = Number(qty), first = edits[0]
  const parsedCost = typedCents(price, currency)
  const cost = parsedCost !== undefined ? parsedCost : NaN
  const valid = /^\d+$/.test(qty) && units > 0 && Number.isSafeInteger(units) && Number.isSafeInteger(cost) && cost >= 0
  const post = async () => {
    if (!valid || (units === n && cost === cents) || why.trim().length < 3 || why.trim().length > 500) { setError(t.invalid); return }
    if (!review) { setReview(true); return }
    setSaving(true)
    box.put('trip', { id: newId(), row: batch.row, batch: batch.id, do: 'cost', n: 0, cents: cost,
      correct: { revision: edits.length, qty: units }, why: why.trim(), on: dayKey(Date.now()), at: Date.now(), by: box.me })
    const result = await box.settled()
    if (result.state === 'refused') setError(result.why)
    setSaving(false)
  }
  return <details>
    <summary>{t.correct} · {batch.code || batch.came} · {n} × {amount(cents)}</summary>
    <form onSubmit={e => { e.preventDefault(); void post() }} onChange={() => { setReview(false); setError('') }}>
      <div><label>{t.quantity}<Input inputMode="numeric" value={qty} onChange={e => setQty(e.target.value)} /></label>
        <MoneyBox label={t.cost} currency={currency} value={price} onValueChange={(value) => { setPrice(value); setReview(false); setError('') }} /></div>
      <label>{t.why}<Input required maxLength={500} value={why} onChange={e => setWhy(e.target.value)} /></label>
      {valid && <p>{t.total} · {amount(BigInt(n) * BigInt(cents))} → <b>{amount(BigInt(units) * BigInt(cost))}</b></p>}
      {error && <p role="alert" className="text-crit">{error}</p>}
      {review && <p>{t.again}</p>}
      <Button type="submit" disabled={saving || !valid || (units === n && cost === cents)}>{review ? t.save : t.review}</Button>
    </form>
    {first && <section><b>{t.changed}</b><p>{t.original} · {batch.came} · {first.was} × {amount(first.before)}</p>
      {edits.map((edit, i) => <p key={i}>{edit.on} · {box.one('person', edit.by)?.name ?? edit.by} · {edit.why}<br />
        {edit.was} × {amount(edit.before)} → {edit.n} × {amount(edit.cents)} · {t.issued} {amount(edit.issued)}</p>)}</section>}
  </details>
}
