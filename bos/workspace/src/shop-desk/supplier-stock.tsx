// The owner reviews the same decisions as the checkout before applying a policy to this shop.
import { useState } from 'react'
import { Button } from '@siso-blocks/bos/ui'
import { PickOne } from '@siso-blocks/bos/desk'
import { useAll, useBox, useMe } from '../base/box.ts'
import { isOwner } from '../base/line.ts'
import { words } from '../base/words.ts'
import { stockDefaults, stockReview, type Policy, type Override } from '../shop/goods.ts'
import type { Tab } from './desk.tsx'
import { Choose, Part, Whole } from './parts.tsx'

const useLabels = words({
  title: 'Supplier stock', line: 'Use our own stock first. Ask before taking payment if supply is uncertain.',
  buffer: 'Hold back', cap: 'Supplier limit', available: 'Available without a count', days: 'Days after confirmation',
  seller: 'Supplier', brand: 'Brand', all: 'All', own: 'Ours', supplier: 'Supplier', ask: 'Ask us', out: 'Sold out', lock: 'Manual',
  in: 'Available', auto: 'Automatic', apply: 'Apply these quantities', clear: 'Use standard stock rules', more: 'Show more',
}, {
  title: 'Hàng nhà cung cấp', line: 'Ưu tiên hàng trong kho. Nếu chưa chắc có hàng, hỏi trước khi thanh toán.',
  buffer: 'Giữ lại', cap: 'Giới hạn nhà cung cấp', available: 'Có hàng nhưng chưa rõ số lượng', days: 'Số ngày sau khi xác nhận',
  seller: 'Nhà cung cấp', brand: 'Thương hiệu', all: 'Tất cả', own: 'Kho nhà', supplier: 'Nhà cung cấp', ask: 'Hỏi cửa hàng', out: 'Hết hàng', lock: 'Thủ công',
  in: 'Còn hàng', auto: 'Tự động', apply: 'Áp dụng số lượng này', clear: 'Dùng quy tắc mặc định', more: 'Xem thêm',
})
export function SupplierStock(tab: Tab) {
  const me = useMe(), t = useLabels()
  const [open, expand] = useState(false)
  if (!tab.house.sellsTheirs || !isOwner(me)) return null
  return <Part title={t.title} line={t.line} act={<Button variant="outline" size="sm" aria-expanded={open} onClick={() => expand(!open)}>{tab.t.change}</Button>}>
    {open && <Rules {...tab} />}
  </Part>
}
function Rules({ site, set, goods }: Tab) {
  const box = useBox(), t = useLabels(), live = site.shop?.availability
  const [policy, update] = useState<Policy>(live ?? stockDefaults), [limit, more] = useState(10)
  const sellers = useAll('supply').filter(s => !s.off && !s.prices)
  useAll('pair'); useAll('buy'); useAll('trip')
  const { rows, reviewed } = stockReview(box, policy, site.shop?.only)
  const lock = (id: string, mode: Override | 'auto') => {
    const locks = { ...policy.locks }
    if (mode === 'auto') delete locks[id]
    else locks[id] = { mode, at: Date.now(), by: box.me }
    update({ ...policy, locks })
  }
  return <>
    <div className="ws-shopd-two-up">
      {(['buffer', 'cap', 'available', 'days'] as const).map(key => <Whole key={key} label={t[key]} value={policy[key]}
        least={key === 'buffer' || key === 'days' ? 0 : 1} most={key === 'days' ? 365 : 9999}
        onKeep={n => update({ ...policy, [key]: n ?? stockDefaults[key] })} />)}
    </div>
    <PickOne label={t.seller} showLabel value={policy.seller ?? ''} empty={t.all} onChange={seller => update({ ...policy, seller: seller || undefined })}
      options={[...new Map(sellers.map(s => [s.seller, s.name])).entries()].map(([value, label]) => ({ value, label }))} />
    <PickOne label={t.brand} showLabel value={policy.brand ?? ''} empty={t.all} onChange={brand => update({ ...policy, brand: brand || undefined })}
      options={[...new Set(goods.products.flatMap(p => p.brand ? [p.brand] : []))].map(value => ({ value, label: value }))} />
    <ul className="ws-shopd-many" data-stock-review="">{rows.slice(0, limit).map(row => <li key={row.id}>
      <b>{row.code || row.name} · {row.askDays !== undefined ? t.ask : row.qty || t.out}</b>
      <small>{t.own} {row.own} · {t.supplier} {row.supplier} · {t[row.source]}</small>
      <Choose<Override | 'auto'> label={row.name} value={policy.locks?.[row.id]?.mode ?? 'auto'} onPick={mode => lock(row.id, mode)}
        all={(['auto', 'in', 'ask', 'out'] as const).map(id => ({ id, label: t[id] }))} />
    </li>)}</ul>
    {rows.length > limit && <Button variant="outline" onClick={() => more(limit + 25)}>{t.more}</Button>}
    <Button onClick={() => set({ availability: { ...policy, reviewed } })} disabled={live?.reviewed === reviewed}>{t.apply}</Button>
    {live && <Button variant="outline" onClick={() => { set({ availability: undefined }); update(stockDefaults) }}>{t.clear}</Button>}
  </>
}
