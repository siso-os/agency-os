// uihub: siso:agency-os
import { useState, type ReactNode } from 'react'
import { Button, Input, SearchSelect, useToast } from '@siso-blocks/bos/ui'
import { useBox, useHouse } from '../base/box.ts'
import { useInvoiceDesk } from './invoice-desk.ts'
import { same } from '../base/merge.ts'
import type { Order } from '../base/model.ts'
import { go, words } from '../base/words.ts'
import { editShot, editsSales, issued, papersOf, sellerOf, standing, sumOf } from '../order-rules/api.ts'
import { stopSays } from '../order-rules/door.ts'
import { saveSale, sellerOptions } from './save-sale.ts'

const useT = words({
  edit: 'Edit sold invoice', save: 'Save invoice', cancel: 'Cancel', reference: 'Issued e-invoice number',
  record: 'Record issued invoice', confirm: 'Confirm and lock sale', correct: 'Correction / return',
  returned: 'Returns recorded. Use a correction.', stale: 'Sale changed. Reopen the editor.',
  why: 'Reason for edit', whyHint: 'Required before saving', customer: 'Customer', seller: 'Seller', note: 'Note',
  none: 'No match', saved: 'Invoice updated', savedRefund: 'Invoice updated. Open Refund to return the overpaid amount.',
  refundWarn: 'New total is below the {paid} already paid. After saving, refund {spare} through the normal refund flow.',
  issue: 'Issue e-invoice', check: 'Check status', adjust: 'Issue adjustment invoice', failed: 'The invoice service did not answer. Try again.',
  signed: 'Signed, not sent yet', submitted_tvan: 'Sent to the tax office', tax_authority_accepted: 'Accepted by the tax office', rejected: 'Rejected by the tax office', cancelled: 'Cancelled', adjusted: 'Adjusted',
}, {
  edit: 'Sửa hoá đơn đã bán', save: 'Lưu hoá đơn', cancel: 'Huỷ', reference: 'Số hoá đơn điện tử đã phát hành',
  record: 'Ghi nhận hoá đơn đã phát hành', confirm: 'Xác nhận và khoá đơn', correct: 'Điều chỉnh / trả hàng',
  returned: 'Đã có hàng trả lại. Hãy lập điều chỉnh.', stale: 'Đơn đã thay đổi. Hãy mở lại để sửa.',
  why: 'Lý do sửa', whyHint: 'Bắt buộc ghi trước khi lưu', customer: 'Khách', seller: 'Người bán', note: 'Ghi chú',
  none: 'Không thấy', saved: 'Đã lưu hoá đơn', savedRefund: 'Đã lưu. Tổng thấp hơn số đã thu, hãy xử lý hoàn tiền.',
  refundWarn: 'Tổng mới thấp hơn số đã thu ({paid}). Sau khi lưu, hãy hoàn lại {spare} theo quy trình hoàn tiền.',
  issue: 'Phát hành hoá đơn điện tử', check: 'Kiểm tra trạng thái', adjust: 'Phát hành hoá đơn điều chỉnh', failed: 'Dịch vụ hoá đơn chưa trả lời. Hãy thử lại.',
  signed: 'Đã ký, chưa gửi', submitted_tvan: 'Đã gửi cơ quan thuế', tax_authority_accepted: 'Cơ quan thuế đã chấp nhận', rejected: 'Cơ quan thuế từ chối', cancelled: 'Đã huỷ', adjusted: 'Đã điều chỉnh',
})

const fill = (text: string, parts: Record<string, string>) => text.replace(/\{(\w+)\}/g, (_, name: string) => parts[name] ?? '')

/** The live desk: what the register says of this sale, and the one thing an owner can do next. */
function Desk({ order }: { order: Order }) {
  const t = useT(), { state, next, busy, error, ask } = useInvoiceDesk(order), says = typeof state === 'string' && state in t ? t[state as 'signed'] : undefined
  return <>
    {says && <span role="status">{says}</span>}
    {next && <Button variant={next === 'issue' ? 'default' : 'outline'} disabled={busy} onClick={() => void ask(next)}>{next === 'status' ? t.check : t[next]}</Button>}
    {error !== null && <p role="alert">{error || t.failed}</p>}
  </>
}

export function Sold({ order, paid = 0, sum, children }: {
  order: Order
  paid?: number
  sum?: (n: number) => string
  children: (current: Order, edit?: (part: Partial<Order>) => void) => ReactNode
}) {
  const box = useBox(), house = useHouse(), t = useT(), { toast } = useToast()
  const [start, begin] = useState<Order>(), [draft, set] = useState<Order>(), [why, setWhy] = useState('')
  const [reference, record] = useState<string>(), [error, warn] = useState('')
  if (!editsSales(house) || order.state !== 'over') return children(order)
  const paper = papersOf(box, order.id).find(issued), locked = !!order.einvoice || !!paper
  const desk = !paper && !!box.source.pack && !!box.pack?.einvoice
  const money = sum ?? ((n: number) => String(n))
  const close = () => { begin(undefined); set(undefined); setWhy(''); record(undefined); warn('') }
  const dirty = !!draft && !!start && !same(editShot(start), editShot(draft))
  const nextTotal = draft ? sumOf(draft).all : 0
  const spare = draft && paid > 0 && nextTotal < paid ? paid - nextTotal : 0
  const save = () => {
    if (!draft || !start || !same(start, order)) return warn(t.stale)
    const stop = saveSale(box, start, draft, why)
    if (stop) return warn(stopSays(stop, house.lang))
    toast({ type: spare > 0 ? 'info' : 'success', title: spare > 0 ? t.savedRefund : t.saved })
    close()
  }
  if (locked || order.back?.length) return <>
    <div className="ws-sold">
      <p role="status">{locked ? stopSays('issued', house.lang) : t.returned} <b translate="no" className="notranslate">{order.einvoice ?? paper?.number}</b></p>
      {standing(order) !== 'back' && <Button variant="outline" onClick={() => go('orders', order.id, 'return')}>{t.correct}</Button>}
      {desk && <Desk order={order} />}
    </div>
    {children(order)}
  </>
  const people = sellerOptions(box)
  return <>
    {draft ? <div className="ws-sold-box">
      <div className="ws-sold-acts">
        <Button disabled={!dirty || !why.trim()} onClick={save}>{t.save}</Button>
        <Button variant="ghost" onClick={close}>{t.cancel}</Button>
      </div>
      <div className="ws-sold-meta">
        <label>{t.customer}<Input value={draft.who} onChange={e => set(current => ({ ...current!, who: e.target.value }))} /></label>
        <SearchSelect label={t.seller} options={people} value={sellerOf(draft) || null} emptyMessage={t.none} onValueChange={v => set(current => ({ ...current!, seller: v ?? undefined }))} />
        <label>{t.note}<Input value={draft.note ?? ''} onChange={e => set(current => ({ ...current!, note: e.target.value || undefined }))} /></label>
      </div>
      <label className="ws-sold-why">{t.why}<Input maxLength={500} placeholder={t.whyHint} value={why} onChange={e => { setWhy(e.target.value); warn('') }} /></label>
      {spare > 0 ? <p className="ws-sold-warn" role="status">{fill(t.refundWarn, { paid: money(paid), spare: money(spare) })}</p> : null}
      {error && <p role="alert">{error}</p>}
    </div> : <div className="ws-sold">
      {reference !== undefined ? <>
        <label>{t.reference}<Input className="notranslate" translate="no" maxLength={100} value={reference} onChange={e => record(e.target.value)} /></label>
        <Button disabled={!reference.trim()} onClick={() => { box.patch('order', order.id, { einvoice: reference.trim() }); close() }}>{t.confirm}</Button>
        <Button variant="ghost" onClick={close}>{t.cancel}</Button>
      </> : <>
        <Button variant="outline" onClick={() => { begin(order); set(order) }}>{t.edit}</Button>
        {desk ? <Desk order={order} /> : <Button variant="ghost" onClick={() => record('')}>{t.record}</Button>}
      </>}
      {error && <p role="alert">{error}</p>}
    </div>}
    {draft ? children(draft, part => set(current => ({ ...current!, ...part }))) : children(order)}
  </>
}
