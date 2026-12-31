import { useEffect, useState } from 'react'
import { SegmentedControl } from '@siso-blocks/bos/ui'
import { useBox, useAll } from '../../base/box.ts'
import { words } from '../../base/words.ts'
import { minor } from '../../money/sums.ts'
import { BUDGET } from './budget.ts'
import { suggest } from './suggest.ts'
import { NAMED, useAdvertWords } from './said.ts'
import { upTo } from './use-work.ts'

const useWords = words({
  advice: 'A suggestion only. People decide whether to change a budget. No money moves here.',
  now: 'Current per day', next: 'Suggested per day', moved: 'Reallocated', roas: 'Order ROAS', through: 'Through',
  late: 'Hold · figures end early', stopped: 'Stopped', changed: 'Hold · budget recently changed', few: 'Too few spending days', flat: 'Spend varied too little', wide: 'Estimate too uncertain', chance: 'Hold · the difference could be chance', noOrders: 'Hold · no attributed orders', give: 'Suggested reduction', receive: 'Suggested increase',
  last: 'Return on extra spend', split: 'Average spend → average net sales', low: 'Lower days', high: 'Higher days', warning: 'Below break-even', margin: 'Gross margin', profit: 'After adverts', even: 'Break-even ROAS', limit: 'At limit', why: 'Ranges account for all campaigns compared. We use completed days and orders credited within 30 days. A campaign cannot move more than',
  confidence: 'confidence', order: 'Sort by', shift: 'Change', spend: 'Spend', name: 'Name', same: 'No clear move',
}, {
  advice: 'Chỉ là gợi ý. Người quản lý quyết định có đổi ngân sách hay không. Không chuyển tiền ở đây.',
  now: 'Hiện tại mỗi ngày', next: 'Đề xuất mỗi ngày', moved: 'Phân bổ lại', roas: 'ROAS theo đơn', through: 'Đến',
  late: 'Giữ · thiếu ngày mới', stopped: 'Đã dừng', changed: 'Giữ · vừa đổi ngân sách', few: 'Quá ít ngày chi', flat: 'Mức chi ít thay đổi', wide: 'Ước tính chưa chắc chắn', chance: 'Giữ · có thể chỉ là ngẫu nhiên', noOrders: 'Giữ · chưa có đơn ghi nhận', give: 'Gợi ý giảm', receive: 'Gợi ý tăng',
  last: 'Thu thêm trên mỗi đồng chi thêm', split: 'Chi trung bình → doanh thu thuần trung bình', low: 'Ngày chi thấp', high: 'Ngày chi cao', warning: 'Dưới mức hoà vốn', margin: 'Lãi gộp', profit: 'Sau quảng cáo', even: 'ROAS hoà vốn', limit: 'Đạt giới hạn', why: 'Khoảng ước tính xét tất cả chiến dịch so sánh. Dùng ngày đã kết thúc và đơn ghi nhận trong 30 ngày. Mỗi chiến dịch chỉ thay đổi tối đa',
  confidence: 'độ tin cậy', order: 'Sắp xếp', shift: 'Thay đổi', spend: 'Chi phí', name: 'Tên', same: 'Chưa có thay đổi rõ ràng',
})
type Plan = ReturnType<typeof suggest>
const ratio = (n?: number | null) => n == null ? '–' : upTo(n, 2) + '×'
export function BudgetView() {
  const t = useWords(), a = useAdvertWords(), box = useBox(), ads = useAll('advert'), orders = useAll('order'), threads = useAll('thread'), goods = useAll('row'), trips = useAll('trip')
  const [length, choose] = useState<7 | 14>(14), [plan, set] = useState<Plan>(), [sort, order] = useState('shift')
  useEffect(() => {
    let live = true
    set(undefined)
    const read = async () => {
      if (!box.source.advertRequest) return suggest(box, box.me, length)
      const response = await box.source.advertRequest(new URLSearchParams({ budget: String(length) }))
      if (response.ok) return await response.json() as Plan
    }
    void read().then(value => { if (live) set(value) }, () => { if (live) set(undefined) })
    return () => { live = false }
  }, [box, length, ads, orders, threads, goods, trips])
  const money = (n?: number) => !plan || n === undefined ? '–' : minor(n, plan.currency)
  return <section className="ws-mk-part">
    <p><b>{t.advice}</b></p>
    <div className="ws-ad-filters">
      <SegmentedControl label={a.period} value={String(length)} onValueChange={v => choose(v === '7' ? 7 : 14)} options={[{ value: '7', label: a.d7 }, { value: '14', label: a.d7.replace('7','14') }]} />
      <span>{t.order}</span><SegmentedControl label={t.order} value={sort} onValueChange={order} options={['shift','spend','name'].map(value => ({ value, label: t[value as 'shift'|'spend'|'name'] }))} />
    </div>
    {!plan?.rows.length ? <p>{a.noneIn}</p> : <>
      <div className="ws-ad-row ws-ad-budget">
        <div><small>{t.now}</small><b>{money(plan.now)}</b></div><div><small>{t.next}</small><b>{money(plan.suggested)}</b></div>
        <div><small>{t.moved}</small>{plan.moved ? money(plan.moved) : t.same}</div><div><small>{t.roas} · {t.through} {plan.end}</small>{ratio(plan.roas)}</div>
      </div>
      {[...plan.rows].sort((x,y) => sort === 'name' ? x.name.localeCompare(y.name) : sort === 'spend' ? y.now - x.now : Math.abs(y.delta) - Math.abs(x.delta) || y.now - x.now).map(row =>
        <article key={row.id} className="ws-ad-row ws-ad-budget">
          <div><b>{row.name}</b><small>{row.platform ?? NAMED[row.net]} · {t[row.reason]} {row.reason === 'late' && row.until}</small></div>
          <div><small>{t.now} → {t.next}</small>{money(row.now)} → <b>{money(row.suggested)}</b></div>
          <div><small>{t.shift}</small>{money(row.delta)} · {upTo(100 * row.percent)}% {row.capped && t.limit}</div>
          <div><small>{t.last} · {BUDGET.confidence * 100}% {t.confidence}</small>{ratio(row.marginal)}{row.width !== undefined && ' ± ' + ratio(row.width)}</div>
          {row.split && <details><summary>{t.split}</summary>
            <p>{t.low} · {money(row.split.low.spent)} → {money(row.split.low.sales)}</p>
            <p>{t.high} · {money(row.split.high.spent)} → {money(row.split.high.sales)}</p>
          </details>}
          {row.margin !== undefined && <small>{t.margin} {money(row.margin)} · {t.profit} {money(row.profit)} · POAS {ratio(row.poas)} · {t.even} {ratio(row.breakEven)} {row.warning && <b>{t.warning}</b>}</small>}
        </article>)}
      <p className="ws-mk-small">{t.why} {BUDGET.cap * 100}%.</p>
    </>}
  </section>
}
