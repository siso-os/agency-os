import { useEffect, useState } from 'react'
import { StatusBadge } from '@siso-blocks/bos/ui'
import { useAll, useBox } from '../../base/box.ts'
import { words } from '../../base/words.ts'
import { creativeHealth, FATIGUE } from './fatigue.ts'
import { upTo } from './use-work.ts'

const useWords = words({
  tired: 'Tired', recovered: 'Recovered', healthy: 'Steady', small: 'Too little evidence', young: 'Too new', stopped: 'Stopped', since: 'Tired since', through: 'Through', skipped: 'Product rows excluded', none: 'No recent clicks or results', help: 'We compare the median launch click rate with the recent rate. A drop must coincide with a rise in cost per click or result.', minimum: 'Minimum impressions per period', days: 'active days',
}, {
  tired: 'Đã mệt', recovered: 'Phục hồi', healthy: 'Ổn định', small: 'Thiếu dữ liệu', young: 'Quá mới', stopped: 'Đã dừng', since: 'Mệt từ', through: 'Đến', skipped: 'Đã loại dòng sản phẩm', none: 'Không có lượt nhấp hoặc kết quả', help: 'So sánh trung vị tỷ lệ nhấp lúc đầu với tỷ lệ gần đây. Chỉ báo mệt khi tỷ lệ giảm và chi phí mỗi lượt nhấp hoặc kết quả tăng.', minimum: 'Số lượt hiển thị tối thiểu mỗi kỳ', days: 'ngày chạy',
})
type Health = ReturnType<typeof creativeHealth>
const delta = (n?: number | null) => n === undefined ? '–' : n === null ? '∞' : (n > 0 ? '+' : '') + upTo(n * 100) + '%'
export function FatigueView({ onOpen }: { onOpen: (id: string) => void }) {
  const t = useWords(), box = useBox(), ads = useAll('advert'), [result, set] = useState<Health>()
  useEffect(() => {
    let live = true
    const request = box.source.advertRequest
    if (!request) set(creativeHealth(ads))
    else void request(new URLSearchParams({ health: '1' })).then(async response => {
      const value = response.ok ? await response.json() as Health : undefined
      if (live) set(value)
    }).catch(() => { if (live) set(undefined) })
    return () => { live = false }
  }, [ads, box])
  if (!result) return null
  return <section className="ws-mk-part">
    <div className="ws-ad-filters">{result.counts.filter(one => one.count).map(one => <StatusBadge key={one.status} tone={one.status === 'tired' ? 'warn' : 'quiet'}>{t[one.status]} · {one.count}</StatusBadge>)}</div>
    {result.rows.map(row => {
      const { first, last, cpc, cpr, since } = row.evidence!
      return <article className="ws-ad-row" key={row.id}>
        <div><button type="button" className="ws-mk-go" onClick={() => onOpen(row.id)}>{row.name}</button><small>{row.active} {t.days} · {t.through} {row.until}</small></div>
        <div>{since ? <><small>{t.since}</small><b>{since}</b></> : <b>{t[row.status]}</b>}</div>
        <div><small>CTR · {first.from} – {first.until}</small>{upTo(100 * first.ctr, 2)}%</div>
        <div><small>CTR · {last.from} – {last.until}</small>{upTo(100 * last.ctr, 2)}%</div>
        <div title={cpc === null ? t.none : undefined}><small>CPC</small>{delta(cpc)}</div>
        <div title={cpr === null ? t.none : undefined}><small>CPR</small>{delta(cpr)}</div>
      </article>
    })}
    <p className="ws-mk-small">{t.help} {FATIGUE.span} {t.days} · ≥{FATIGUE.drop * 100}% · {t.minimum} {FATIGUE.impressions}{result.skipped > 0 && ' · ' + t.skipped + ' ' + result.skipped}</p>
  </section>
}
