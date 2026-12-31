import { useEffect, useState } from 'react'
import { Button, Field, SegmentedControl, StatusBadge, Textarea } from '@siso-blocks/bos/ui'
import { useAll, useBox, useOne } from '../../base/box.ts'
import { words } from '../../base/words.ts'
import { minor } from '../../money/sums.ts'
import { mayImport } from './access.ts'
import { CREATIVE, type Metric } from './creative.ts'
import { defaults, validNames, type Dictionary } from './names.ts'
import { compareNames } from './suggest.ts'
import { useAdvertWords } from './said.ts'
import { upTo } from './use-work.ts'

const useWords = words({
  format: 'Format', audience: 'Audience', angle: 'Message', brand: 'Brand', average: 'Account average', campaigns: 'campaigns', raw: 'Observed', adjusted: 'Adjusted', unknown: 'Unclassified', level: 'Inconclusive', better: 'Above average', worse: 'Below average', insufficient: 'Too little data', winner: 'Best supported', daily: 'At stake per day', edit: 'Campaign naming rules', save: 'Save rules', reset: 'Use defaults', syntax: 'One label per line. Add aliases after an equals sign, separated by commas. Only whole words match. The final part of a name such as Video_Broad_Comfort gives the message.', invalid: 'Use unique aliases and one label per line.', need: 'At least six campaigns with sales or results are needed, covering half of the campaigns.', help: 'Results show cost per result. Estimates move toward the account average when evidence is thin. Both the observed and adjusted ranges must clear the average.', through: 'Through', range: 'ranges across all comparisons',
}, {
  format: 'Định dạng', audience: 'Đối tượng', angle: 'Thông điệp', brand: 'Thương hiệu', average: 'Trung bình tài khoản', campaigns: 'chiến dịch', raw: 'Thực tế', adjusted: 'Hiệu chỉnh', unknown: 'Chưa phân loại', level: 'Chưa rõ', better: 'Tốt hơn', worse: 'Kém hơn', insufficient: 'Thiếu dữ liệu', winner: 'Dẫn đầu', daily: 'Giá trị mỗi ngày', edit: 'Quy tắc đặt tên', save: 'Lưu quy tắc', reset: 'Dùng mặc định', syntax: 'Mỗi dòng một nhãn. Thêm từ đồng nghĩa sau dấu bằng, ngăn cách bằng dấu phẩy. Chỉ khớp cả từ. Phần cuối của tên như Video_Broad_Êm ái là thông điệp.', invalid: 'Mỗi từ chỉ dùng một lần và mỗi dòng một nhãn.', need: 'Cần ít nhất sáu chiến dịch có doanh thu hoặc kết quả, chiếm một nửa số chiến dịch.', help: 'Kết quả hiển thị chi phí mỗi kết quả. Khi dữ liệu ít, ước tính gần mức trung bình hơn. Cả khoảng thực tế và hiệu chỉnh phải vượt qua mức trung bình.', through: 'Đến', range: 'cho toàn bộ so sánh',
})
const useValues = words({
  video: 'Video', carousel: 'Carousel', image: 'Image', text: 'Text', messages: 'Messages', conversions: 'Conversions', lead: 'Leads', retargeting: 'Retargeting', lookalike: 'Lookalike', interest: 'Interest', broad: 'Broad',
}, {
  video: 'Video', carousel: 'Ảnh cuộn', image: 'Ảnh', text: 'Văn bản', messages: 'Tin nhắn', conversions: 'Chuyển đổi', lead: 'Khách tiềm năng', retargeting: 'Tiếp thị lại', lookalike: 'Tương tự', interest: 'Sở thích', broad: 'Đại trà',
})
function Rules({ saved }: { saved: Dictionary }) {
  const box = useBox(), t = useWords(), a = useAdvertWords(), [draft, edit] = useState<Dictionary>(saved)
  const [before, undo] = useState<Dictionary>()
  const save = (next: Dictionary) => {
    box.put('adNames', { brand: next.brand, audience: next.audience, format: next.format, by: box.me, at: Date.now(), id: 'adverts' })
    edit(next)
  }
  const valid = validNames(draft)
  return <details><summary>{t.edit}</summary><p className="ws-mk-small">{t.syntax}</p>
    {(['brand','format','audience'] as const).map(key => <Field key={key} label={t[key]}>{props =>
      <Textarea {...props} rows={4} maxLength={4000} value={draft[key]} onChange={event => edit({ ...draft, [key]: event.target.value })} />}</Field>)}
    {!valid && <p role="alert">{t.invalid}</p>}
    <div className="ws-ad-filters"><Button disabled={!valid} onClick={() => { undo(saved); save(draft) }}>{t.save}</Button>
      <Button variant="outline" onClick={() => edit(defaults)}>{t.reset}</Button>
      {before && <Button variant="ghost" onClick={() => { save(before); undo(undefined) }}>{a.undo}</Button>}
    </div></details>
}

export function CreativeView() {
  const t = useWords(), a = useAdvertWords(), values = useValues(), box = useBox(), rules = useOne('adNames', 'adverts'), ads = useAll('advert'), orders = useAll('order'), threads = useAll('thread'), rows = useAll('row')
  const [pick, select] = useState<Metric>('sales'), [report, set] = useState<ReturnType<typeof compareNames>>()
  useEffect(() => {
    let live = true
    const load = async () => {
      if (!box.source.advertRequest) return compareNames(box, box.me)
      await box.settled()
      const response = await box.source.advertRequest(new URLSearchParams({ creative: '1' }))
      if (response.ok) return await response.json() as ReturnType<typeof compareNames>
    }
    void load().then(value => { if (live) set(value) }, () => { if (live) set(undefined) })
    return () => { live = false }
  }, [rules, box, ads, orders, threads, rows])
  const metrics = [...new Set(report?.tables.map(table => table.metric))]
  const show = metrics.includes(pick) ? pick : metrics[0]
  const money = (n: number) => minor(Math.round(n), report!.currency)
  const display = (n: number) => show === 'sales' ? upTo(n, 2) + '×' : n > 0 ? money(1 / n) : '–'
  return <>
    <div className="ws-ad-filters">
      {show && <SegmentedControl label={a.results} value={show} onValueChange={v => select(v as Metric)} options={metrics.map(value => ({ value, label: value === 'sales' ? 'ROAS' : a.got }))} />}
      {report && <span>{a.d28} · {t.through} {report.end}</span>}
    </div>
    {!show && <p>{t.need}</p>}
    {report?.tables.filter(table => table.metric === show).map(table => <section className="ws-mk-part" key={table.attribute}>
      <header><h2>{t[table.attribute]}</h2><span>{t.average} · {display(table.average)}</span></header>
      {table.rows.map(row => {
        const lo = row.low, hi = row.high, extent = Math.max(table.average, Math.abs((lo ?? 0) - table.average), Math.abs((hi ?? 0) - table.average))
        const pos = (n: number) => 50 + 50 * (n - table.average) / extent
        const label = (table.attribute === 'format' || table.attribute === 'audience') && Object.hasOwn(values, row.label) ? values[row.label as keyof typeof values] : row.label
        return <article key={row.key} className="ws-ad-row ws-ad-budget">
          <div><b>{label}</b><small>{row.campaigns} {t.campaigns} · {money(row.spent)}</small></div>
          <div><small>{t.raw} → {t.adjusted}</small>{display(row.raw)} → {row.adjusted === undefined ? '–' : display(row.adjusted)}</div>
          <div>{lo !== undefined && hi !== undefined && <><small>{display(show === 'sales' ? lo : hi)} – {display(show === 'sales' ? hi : lo)}</small>
            <div className="ws-ad-range" aria-hidden="true"><i style={{ left: pos(lo) + '%', width: (pos(hi) - pos(lo)) + '%' }} /></div></>}</div>
          <div><StatusBadge tone={row.status === 'better' ? 'ok' : row.status === 'worse' ? 'warn' : 'quiet'}>{row.key === table.winner ? t.winner : t[row.status]}</StatusBadge>
            {row.daily > 0 && <small>{t.daily} · {money(row.daily)}</small>}</div>
        </article>
      })}
      {table.unknown.count > 0 && <p className="ws-mk-small">{t.unknown} · {table.unknown.count} {t.campaigns} · {money(table.unknown.spent)}</p>}
    </section>)}
    {show && <p className="ws-mk-small">{CREATIVE.confidence * 100}% {t.range}. {t.help}</p>}
    {mayImport(box, box.one('person', box.me)) && <Rules saved={rules ?? defaults} />}
  </>
}
