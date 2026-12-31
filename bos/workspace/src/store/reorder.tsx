// origin: siso build. Each undo is bound to the draft just written, even if another supplier is ordered next.
import { useEffect, useState } from 'react'
import { ArrowRight } from 'lucide-react'
import { Button, formatNumber } from '@siso-blocks/bos/ui'
import { useBox, useHouse } from '../base/box.ts'
import type { Buy } from '../base/model.ts'
import { go, words } from '../base/words.ts'
import { minor } from '../money/sums.ts'
import { draftFor, undoDraft, type Group } from './shelf.ts'

export const useShelf = words({
  shelf: 'On the shelves', units: 'Pieces on the shelves', moving: 'Moving', slow: 'Slow', standing: 'Standing',
  missing: 'Some costs unknown', needs: 'Shortages', left: 'left', reserved: 'Reserved', coming: 'on the way',
  sold: 'Sold in 30 days', supplier: 'Supplier', promised: 'Promised', late: 'Late', order: 'Order more', quantity: 'Order', changed: 'Stock changed', draft: 'View draft', clear: 'No shortages',
  row: 'Rows', card: 'Cards', table: 'Table', due: 'to order', batch: 'Order all', other: 'to check', enough: 'In stock', early: 'No reorder level', slowItem: 'Slow sales', read: 'Buying access needed', saved: 'Draft', inDraft: 'in draft', more: 'Show more', unspecified: 'Supplier not set',
}, {
  shelf: 'Giá trị tồn kho', units: 'Số lượng tồn kho', moving: 'Bán đều', slow: 'Bán chậm', standing: 'Tồn lâu',
  missing: 'Thiếu giá vốn', needs: 'Sắp hết hàng', left: 'còn lại', reserved: 'Đã giữ', coming: 'đang về',
  sold: 'Đã bán trong 30 ngày', supplier: 'Nhà cung cấp', promised: 'Hẹn giao', late: 'Trễ', order: 'Đặt thêm', quantity: 'Đặt', changed: 'Tồn kho đã thay đổi', draft: 'Xem phiếu nháp', clear: 'Không thiếu hàng',
  row: 'Dòng', card: 'Thẻ', table: 'Bảng', due: 'cần đặt', batch: 'Đặt cả', other: 'cần xem', enough: 'Còn hàng', early: 'Chưa đặt mức nhập', slowItem: 'Bán chậm', read: 'Cần quyền mua hàng', saved: 'Phiếu nháp', inDraft: 'trong phiếu nháp', more: 'Xem thêm', unspecified: 'Chưa có nhà cung cấp',
})
type Saved = { group: Group; draft: Buy; product?: string; scope: string }
type Save = (group: Group, draft?: Buy, product?: string) => void

export function OrderMore({ group, product, saved, save, strong }: { group: Group; product?: string; saved?: Buy; save: Save; strong: boolean }) {
  const box = useBox(), t = useShelf(), { currency } = useHouse()
  const plan = product ? group.wants.find(one => one.row.id === product) : undefined
  const many = !product && group.wants.length > 1
  const label = many ? t.batch + ' ' + formatNumber(group.wants.length) : strong && plan ? t.quantity + ' ' + formatNumber(plan.n) : t.order
  const price = many && group.cost !== undefined ? ' · ' + minor(group.cost, currency, true) : ''
  let made: Buy | undefined
  return <Button variant={saved ? 'outline' : strong ? 'default' : 'ghost'} size="sm" act={() => {
    if (saved) return go('buying', saved.id)
    made = draftFor(box, plan ? { ...group, wants: [plan], cost: undefined } : group)
    if (!made) return t.changed
    save(group, made, product)
    return true
  }} back={() => {
    if (!made || !undoDraft(box, made)) return t.changed
    save(group)
    return true
  }}>{saved ? t.draft : label + price}{!strong && <ArrowRight aria-hidden="true" />}</Button>
}

export function useDrafts(context: string) {
  const [saved, remember] = useState(new Map<string, Saved>())
  const save: Save = (group, draft, product) => remember(old => {
    const next = new Map(old)
    if (draft) next.set(group.key, { group, draft, product, scope: context })
    else next.delete(group.key)
    return next
  })
  useEffect(() => {
    const timers = [...saved.values()].map(({ group, draft }) =>
      setTimeout(() => save(group), Math.max(0, draft.at + 8100 - Date.now())))
    return () => timers.forEach(clearTimeout)
  }, [saved])
  return { saved, save }
}
