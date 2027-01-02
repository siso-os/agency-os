import { useState } from 'react'
import { Button, Input, StatusBadge, formatNumber } from '@siso-blocks/bos/ui'
import { useBox, useMe } from '../base/box.ts'
import { mayRival } from '../roles/api.ts'
import { words } from '../base/words.ts'
import type { Rival, Row } from '../base/model.ts'
import { useKeep } from '../goods/use.ts'
import { bounds, defaults, goodLimits, newest, type Limits } from './alerts.ts'
import './prices.css'

const useWords = words({
  rules: 'Price alerts', higher: 'All shops above us (%)', lower: 'Any shop below us (%)', sources: 'Shops needed for a higher price',
  widen: 'Alert again when the gap grows by (points)', age: 'Check our price after (days)', quiet: 'Quiet period (days)',
  outlier: 'Exclude deviations from the median (%)', save: 'Save settings', checked: 'I checked our price',
  below: 'Now cheaper', above: 'All prices higher', stale: 'Check our price before comparing again', dismiss: 'Dismiss', restore: 'Show alert',
}, {
  rules: 'Cảnh báo giá', higher: 'Tất cả nơi bán cao hơn (%)', lower: 'Có nơi bán thấp hơn (%)', sources: 'Số nơi tối thiểu khi giá cao hơn',
  widen: 'Báo lại khi chênh lệch tăng (điểm phần trăm)', age: 'Kiểm tra lại giá sau (ngày)', quiet: 'Thời gian tạm ngưng (ngày)',
  outlier: 'Loại giá lệch khỏi trung vị (%)', save: 'Lưu cài đặt', checked: 'Đã kiểm tra giá của mình',
  below: 'Vừa rẻ hơn', above: 'Tất cả giá đều cao hơn', stale: 'Kiểm tra giá của mình trước khi so sánh lại', dismiss: 'Ẩn', restore: 'Hiện cảnh báo',
})

export function RivalSettings({ row }: { row: Row }) {
  const t = useWords(), me = useMe(), box = useBox(), [limits,set] = useState(row.rivalRules ?? defaults)
  if (!mayRival(box, me, 'keep')) return null
  return <details className="pr-floor"><summary>{t.rules}</summary>
    <div className="pr-edit">{(Object.keys(defaults) as (keyof Limits)[]).map(key => <label key={key}>
      {t[key]} · {bounds[key].join('–')}
      <Input type="number" min={bounds[key][0]} max={bounds[key][1]} value={limits[key]} onChange={e => set({ ...limits, [key]: +e.target.value })} />
    </label>)}
      <Button disabled={!goodLimits(limits)} onClick={e => {
        box.patch('row', row.id, { rivalRules: limits, at: Date.now(), by: me.id })
        e.currentTarget.closest('details')?.removeAttribute('open')
      }}>{t.save}</Button>
      <Button variant="outline" onClick={e => {
        box.patch('row', row.id, { priceCheckedAt: Date.now(), at: Date.now(), by: me.id })
        e.currentTarget.closest('details')?.removeAttribute('open')
      }}>{t.checked}</Button>
    </div>
  </details>
}
export function RivalAlert({ row, rivals, actions = false }: { row: Row; rivals: Rival[]; actions?: boolean }) {
  const t = useWords(), state = newest(rivals), [hidden, hide] = useKeep<number>('rival-alert-'+row.id)
  if (!state || state.zone === 'level') return null
  const alert = state.sent[state.zone]
  if (!alert || alert.sent < state.since || (alert.kind === 'stale' && (row.priceCheckedAt ?? 0) >= alert.sent)) return null
  if (hidden === alert.sent) return actions ? <Button variant="ghost" size="sm" onClick={() => hide(undefined)}>{t.restore}</Button> : null
  const message = alert.kind === 'stale' ? t.stale : (alert.kind === 'lower' ? t.below : t.above) + ' · ' + alert.shop + ' · ' + formatNumber(alert.points / 100) + '%'
  return <span className="pr-alert" role="status"><StatusBadge tone="warn">{message}</StatusBadge>
    {actions ? <Button variant="ghost" size="sm" onClick={() => hide(alert.sent)}>{t.dismiss}</Button> : null}
  </span>
}
