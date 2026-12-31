import { useEffect, useMemo, useState } from 'react'
import { SegmentedControl } from '@siso-blocks/bos/ui'
import { useAll, useBox } from '../../base/box.ts'
import { words } from '../../base/words.ts'
import { minor } from '../../money/sums.ts'
import { ledger, type Attribution, type Ledger, type Period, type Query } from './ledger.ts'
import { NAMED, useAdvertWords } from './said.ts'
import { upTo } from './use-work.ts'
import { mayReview } from './access.ts'

export function useLedger(query: Query) {
  const box = useBox(), ads = useAll('advert'), orders = useAll('order'), chats = useAll('thread'), rows = useAll('row'), roles = useAll('role'), people = useAll('person'), trips = useAll('trip')
  const { since, until, period, model } = query
  const key = useMemo(() => ({ box, since, until, period, model }), [box, since, until, period, model, ads, orders, chats, rows, roles, people, trips])
  const [result, set] = useState<{ key: typeof key; report?: Ledger }>()
  useEffect(() => {
    let live = true
    const load = async () => {
      if (!mayReview(box, box.one('person', box.me), true)) return
      if (!box.source.advertRequest) return ledger(box, box.me, key)
      const response = await box.source.advertRequest(new URLSearchParams({ ledger: '1', since, until, period, model }))
      if (response.ok) return await response.json() as Ledger
    }
    void load().then(report => { if (live) set({ key, report }) }, () => { if (live) set({ key }) })
    return () => { live = false }
  }, [key, box, since, until, period, model])
  return result?.key === key ? result.report : undefined
}
const useWords = words({
  title: 'Sales by channel', day: 'By day', month: 'By month', window: 'Credit a visit within', all: 'All time', total: 'Attributed total', unknown: 'Unknown · excluded', partial: 'partial', orders: 'orders', order: 'order', days30: '30 days', platform: 'Platform sales', actual: 'Net sales', back: 'Returned', cancelled: 'Cancelled', phone: 'matched by phone', margin: 'Gross margin', profit: 'After ads', help: 'Net sales exclude tax and cancellations. Returns reduce sales on the original order date. A phone match needs an inbox referral with an advert ID.',
}, {
  title: 'Doanh thu theo kênh', day: 'Theo ngày', month: 'Theo tháng', window: 'Ghi nhận lượt đến trong', all: 'Toàn bộ', total: 'Tổng đã xác định', unknown: 'Chưa rõ · ngoài tổng', partial: 'một phần', orders: 'đơn', order: 'đơn', days30: '30 ngày', platform: 'Kênh báo', actual: 'Doanh thu thuần', back: 'Trả lại', cancelled: 'Đã huỷ', phone: 'khớp điện thoại', margin: 'Lãi gộp', profit: 'Sau quảng cáo', help: 'Doanh thu thuần không gồm thuế và đơn huỷ. Hàng trả trừ vào ngày đặt đơn. Chỉ khớp điện thoại khi hội thoại có ID quảng cáo.',
})
const ratio = (n?: number) => n === undefined ? '–' : upTo(n, 2) + '×'
export function Channels({ since, until }: Pick<Query, 'since' | 'until'>) {
  const [period, group] = useState<Period>('month'), [model, select] = useState<Attribution>('30'), t = useWords(), a = useAdvertWords()
  const report = useLedger({ since, until, period, model })
  if (!report?.rows.length) return null
  const money = (n?: number) => n === undefined ? '–' : minor(n, report.currency)
  return <section className="ws-mk-part"><header><h2>{t.title}</h2><span>{since} – {until}</span></header>
    <div className="ws-ad-filters">
      <SegmentedControl label={a.period} value={period} onValueChange={v => group(v as Period)} options={[{ value: 'day', label: t.day }, { value: 'month', label: t.month }]} />
      <span>{t.window}</span><SegmentedControl label={t.window} value={model} onValueChange={v => select(v as Attribution)} options={[{ value: '7', label: a.d7 }, { value: '30', label: t.days30 }, { value: 'all', label: t.all }]} />
    </div>
    {[report.total, ...report.rows].map(row => <article key={row.net + row.period + (row.platform ?? '')} className="ws-ad-row" data-net={row.net}>
      <div><b>{row.net === 'total' ? t.total : row.net === 'unknown' ? t.unknown : row.platform ?? NAMED[row.net]}</b>
        <small>{row.period && row.period + ' · '}{row.partial && t.partial + ' · '}{row.orders} {row.orders === 1 ? t.order : t.orders}{row.matched > 0 && ' · ' + row.matched + ' ' + t.phone}</small></div>
      <div><small>{a.spent}</small>{money(row.spent)}</div>
      <div><small>{t.platform}</small>{money(row.claimed)} · {ratio(row.spent && row.claimed !== undefined ? row.claimed / row.spent : undefined)}</div>
      <div><small>{t.actual} · ROAS</small><b>{money(row.sales)} · {ratio(row.roas)}</b></div>
      <div><small>{t.back}</small>{money(row.returns)}</div>
      <div><small>{t.cancelled}</small>{row.cancelled ? <s>{row.cancelled} · {money(row.lost)}</s> : '–'}</div>
      {row.margin !== undefined && <div><small>{t.margin} · {t.profit} · POAS</small>{money(row.margin)} · {money(row.profit)} · {ratio(row.poas)}</div>}
    </article>)}
    <p className="ws-mk-small">{t.help}</p>
  </section>
}
