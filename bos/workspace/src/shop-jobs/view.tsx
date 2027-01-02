// origin: siso build. Plain-Vietnamese owner controls for daily shop agent jobs.
// Lets the owner read, pause/resume, adjust run time, change mode, and see quiet/AI status.
import { Button, Select, TimeBox } from '@siso-blocks/bos/ui'
import { useBox, useHouse, useMe } from '../base/box.ts'
import { isOwner } from '../base/line.ts'
import { words } from '../base/words.ts'
import { formatClock, parseClock, patchShopJob, resolveShopJobs, type ShopJobMode, type ShopJobSpec } from './spec.ts'
import './shop-jobs.css'

const useT = words(
  {
    title: 'Daily shop jobs',
    lead: 'Each job runs on rules first, stays quiet until things worsen, and never changes prices or messages customers.',
    on: 'Running',
    off: 'Paused',
    turnOn: 'Turn on',
    pause: 'Pause',
    mode: 'Mode',
    look: 'Look & tell',
    propose: 'Propose (asks yes)',
    auto: 'Auto (undoable)',
    time: 'Time',
    reads: 'Reads',
    quiet: 'Quiet rule',
    last: 'Last run',
    never: 'Not run yet',
    cards: 'cards',
    noKey: 'No AI key set — running on rules only.',
    overBudget: 'Monthly AI limit reached — running on rules only.',
    noMoneyAi: 'Money facts never go to outside AI.',
    statusOk: 'Sent',
    statusQuiet: 'Quiet (nothing new)',
    statusErr: 'Needs attention',
  },
  {
    title: 'Công việc tự động hằng ngày',
    lead: 'Mỗi việc chạy theo luật trước, im lặng khi chưa có gì xấu hơn, và không bao giờ tự đổi giá hay nhắn khách.',
    on: 'Đang bật',
    off: 'Tạm dừng',
    turnOn: 'Bật lại',
    pause: 'Tạm dừng',
    mode: 'Cách làm',
    look: 'Chỉ xem & báo',
    propose: 'Đề xuất (chờ duyệt)',
    auto: 'Tự làm (có hoàn tác)',
    time: 'Giờ chạy',
    reads: 'Đọc dữ liệu',
    quiet: 'Quy tắc im lặng',
    last: 'Lần gần nhất',
    never: 'Chưa chạy',
    cards: 'thẻ',
    noKey: 'Chưa gắn khoá AI — chỉ chạy theo luật.',
    overBudget: 'Đã chạm mức chi AI tháng này — chỉ chạy theo luật.',
    noMoneyAi: 'Số liệu tiền không bao giờ gửi ra AI bên ngoài.',
    statusOk: 'Đã báo',
    statusQuiet: 'Im lặng (không có gì mới)',
    statusErr: 'Cần kiểm tra',
  },
)

export function ShopJobsPanel() {
  const box = useBox()
  const house = useHouse()
  const me = useMe()
  const t = useT()
  if (!isOwner(me)) return null

  const lang = house.lang ?? 'en'
  const config = house.shopJobs
  const jobs = resolveShopJobs(config)
  const update = (id: ShopJobSpec['id'], patch: Parameters<typeof patchShopJob>[2]) => {
    box.patch('house', 'house', { shopJobs: patchShopJob(config, id, patch) })
  }

  return (
    <section className="ws-block sj-panel" aria-labelledby="sj-title">
      <div className="sj-head">
        <h2 id="sj-title">{t.title}</h2>
      </div>
      <p className="sj-status">{t.lead}</p>
      <ul className="sj-list">
        {jobs.map((job) => {
          const run = config?.runs?.[job.id]
          const modeLabel = job.mode === 'look' ? t.look : job.mode === 'propose' ? t.propose : t.auto
          const runLabel = !run
            ? t.never
            : run.status === 'error'
              ? t.statusErr
              : run.status === 'quiet'
                ? t.statusQuiet
                : `${run.day} · ${run.cards ?? 0} ${t.cards}`
          return (
            <li key={job.id} className="sj-card" data-off={!job.enabled || undefined} data-job={job.id}>
              <div className="sj-card-top">
                <div>
                  <b>{job.title[lang]}</b>
                  <p>{job.description[lang]}</p>
                </div>
                <Button
                  size="sm"
                  variant={job.enabled ? 'outline' : 'default'}
                  onClick={() => update(job.id, { enabled: !job.enabled })}
                >
                  {job.enabled ? t.pause : t.turnOn}
                </Button>
              </div>
              <div className="sj-meta">
                <span>{t.quiet}: {job.quietRule[lang]}</span>
                <span>{t.last}: {runLabel}</span>
                {job.forbidOutsideAi ? <span>{t.noMoneyAi}</span> : null}
              </div>
              {run?.note ? <p className="sj-note">{run.note}</p> : null}
              {!run?.note && job.useAi && run?.status === 'no_key' ? <p className="sj-note">{t.noKey}</p> : null}
              {!run?.note && job.useAi && run?.status === 'over_budget' ? <p className="sj-note">{t.overBudget}</p> : null}
              <div className="sj-controls">
                <label>
                  <span>{t.time}</span>
                  <TimeBox
                    className="ws-box"
                    aria-label={`${t.time}: ${job.title[lang]}`}
                    value={formatClock(job.at)}
                    onChange={(event) => {
                      const next = parseClock(event.target.value)
                      if (next !== undefined) update(job.id, { at: next })
                    }}
                  />
                </label>
                {job.id === 'owner_morning' || job.id === 'product_facts' ? null : (
                  <label>
                    <span>{t.mode}</span>
                    <Select
                      className="ws-box"
                      aria-label={`${t.mode}: ${job.title[lang]}`}
                      value={job.mode}
                      onChange={(event) => update(job.id, { mode: event.target.value as ShopJobMode })}
                    >
                      <option value="look">{t.look}</option>
                      <option value="propose">{t.propose}</option>
                      <option value="auto">{t.auto}</option>
                    </Select>
                  </label>
                )}
                {!job.enabled ? <span className="ws-tag">{t.off}</span> : <span className="ws-tag">{modeLabel}</span>}
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
