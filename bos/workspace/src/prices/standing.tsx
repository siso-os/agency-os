import { words } from '../base/words.ts'
import type { Stand } from '../goods-stalls/others.ts'
import { minor } from '../money/sums.ts'
import { PickOne } from '@siso-blocks/bos/desk'
import type { Cadence } from './rivals.ts'

const useWords = words({
  rank: 'Position', middle: 'Median', high: 'Highest', excluded: 'Unusual prices excluded', under: 'Just undercut us',
}, {
  rank: 'Vị trí', middle: 'Trung vị', high: 'Cao nhất', excluded: 'Giá bất thường đã loại', under: 'Vừa hạ giá thấp hơn mình',
})
export function Position({ stand, currency }: { stand: Stand; currency: string }) {
  const t = useWords()
  return <span className="pr-position">
    {stand.median ? <small>{stand.rank ? t.rank + ' ' + stand.rank + '/' + (stand.count.length + 1) + ' · ' : ''}{t.middle} {minor(stand.median, currency)} · {t.high} {minor(stand.high, currency)}</small> : null}
    {stand.outliers.length ? <small>{t.excluded} · {stand.outliers.map(r => r.one.shop).join(', ')}</small> : null}
    {stand.undercut.length ? <small>{t.under} · {stand.undercut.map(r => r.one.shop).join(', ')}</small> : null}
  </span>
}

const useCadence = words({ label: 'Review schedule', legacy: '14 days', daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly' },
  { label: 'Lịch kiểm tra', legacy: '14 ngày', daily: 'Hàng ngày', weekly: 'Hàng tuần', monthly: 'Hàng tháng' })
export function Schedule({ value, choose }: { value?: Cadence; choose: (v?: Cadence) => void }) {
  const t = useCadence()
  return <PickOne label={t.label} showLabel plain value={value ?? 'legacy'}
    options={(['legacy','daily','weekly','monthly'] as const).map(v => ({ value:v, label:t[v] }))}
    onChange={v => choose(v === 'legacy' ? undefined : v as Cadence)} />
}
