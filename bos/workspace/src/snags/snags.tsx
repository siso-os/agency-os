// origin: siso build. Staff ideas, complaints & problem triage desk: risky items wait for owner approval, safe UI items go to the team,
// every decision notifies the sender, and a PII-free weekly summary + stale-triage watchdog keep nothing stuck.
import { useMemo, useState } from 'react'
import { AlertTriangle, ArrowUpRight, Bot, Check, Flag, KeyRound, RotateCcw, ThumbsDown, ThumbsUp, Undo2 } from 'lucide-react'
import { Dialog, DialogContent, DialogTitle, DialogTrigger, SegmentedControl, StatusBadge, useToast } from '@siso-blocks/bos/ui'
import { Who } from '../agents/face.tsx'
import { useAll, useBox, useHouse, useMe, usePeople } from '../base/box.ts'
import { called } from '../base/called.ts'
import { Nothing } from '../base/nothing.tsx'
import type { Snag } from '../base/model.ts'
import { Pop } from '../base/pop.tsx'
import { Bar } from '../base/page-bar.tsx'
import { clock, count, daysTo, to, when, words } from '../base/words.ts'
import { isOwner } from '../base/line.ts'
import { Climb, Fault } from '../watch/fault.tsx'
import type { Wrong } from '../watch/names.ts'
import { Ninety } from '../watch/ninety.tsx'
import { useWatch } from '../watch/use-watch.ts'
import { type Cause, causes, saysCause } from './cause.ts'
import { asksToSee } from './ask.ts'
import { askWhat } from './open.ts'
import { classifyReport, queueCounts, queueOf, staleTriageCount, weeklySummary, type RiskCode, type TriageQueue } from './risk.ts'
import { again, at, decideReport, handOn, isOpen, menders, settle, snagsOf } from './snags.ts'
import './snags.css'

const useT = words(
  {
    title: 'Problems & ideas', new: 'Report or suggest', more: 'More', none: 'Nothing is waiting here',
    noneLine: 'Anyone can report a problem or suggest an idea from their menu. Every decision notifies the person who sent it.',
    open: 'open|open', broke: 'broke', on: 'On', times: 'time|times', give: 'Put an agent on it', done: 'It is right again',
    no: 'Decline', back: 'Open it again', tell: 'What came of it, for', send: 'Close it', works: 'is on it', isDone: 'is done',
    asks: 'has a question', look: 'Look', before: 'Done / Declined', said: 'What the page said', no_: 'Declined', done_: 'Fixed',
    yours: 'Your reports & ideas', wait: 'Waiting for owner decision.', approvedWait: 'Approved — with the team.', big: 'Show the picture', built: 'Built as',
    q_waiting_owner: 'Waiting for owner', q_team: 'Team handles', q_settled: 'Done / Declined',
    may: 'What {who} may see', opened: 'It is open now', approve: 'Approve for team', decline: 'Decline', declineReason: 'Why declined (sent to person)', needReason: 'Please give a short reason when declining.',
    approvedDone: 'Approved — moved to Team handles and person notified', declinedDone: 'Declined — person notified',
    r_money_price: 'Money / price', r_permissions: 'Permissions', r_sync: 'External sync', r_delete: 'Data deletion', r_unclear: 'Needs owner review', r_ui_copy: 'UI / wording',
    weekReceived: 'received this week', weekFixed: 'fixed this week', weekTop: 'Top screens', theirPage: 'a page for customers', staleWarn: 'reports older than 24h have not been triaged yet',
  },
  {
    title: 'Sự cố & góp ý', new: 'Báo lỗi hoặc góp ý', more: 'Thêm nữa', none: 'Không có mục nào đang chờ',
    noneLine: 'Ai cũng có thể báo lỗi hoặc gửi ý tưởng từ trình đơn cá nhân. Mọi quyết định đều báo lại cho người gửi.',
    open: 'đang mở|đang mở', broke: 'bị lỗi', on: 'Ở', times: 'lần|lần', give: 'Giao cho trợ lý', done: 'Đã sửa xong',
    no: 'Từ chối', back: 'Mở lại', tell: 'Kết quả, báo cho', send: 'Đóng lại', works: 'đang xử lý', isDone: 'đã xong',
    asks: 'có câu hỏi', look: 'Xem', before: 'Đã xong / Từ chối', said: 'Trang báo', no_: 'Không làm', done_: 'Đã sửa',
    yours: 'Góp ý & báo lỗi của bạn', wait: 'Đang chờ chủ duyệt.', approvedWait: 'Đã duyệt — nhóm đang xử lý.', big: 'Xem ảnh', built: 'Bản dựng',
    q_waiting_owner: 'Chờ chủ duyệt', q_team: 'Nhóm xử lý', q_settled: 'Đã xong / Từ chối',
    may: 'Quyền xem của {who}', opened: 'Đã mở rồi', approve: 'Duyệt cho nhóm làm', decline: 'Không làm', declineReason: 'Lý do từ chối (gửi cho người báo)', needReason: 'Vui lòng ghi lý do khi từ chối.',
    approvedDone: 'Đã duyệt — chuyển sang Nhóm xử lý và báo người gửi', declinedDone: 'Đã từ chối và báo người gửi',
    r_money_price: 'Tiền / giá', r_permissions: 'Quyền / đăng nhập', r_sync: 'Đồng bộ ngoài', r_delete: 'Xoá dữ liệu', r_unclear: 'Cần chủ xem', r_ui_copy: 'Giao diện / chữ',
    weekReceived: 'nhận 7 ngày qua', weekFixed: 'đã sửa 7 ngày qua', weekTop: 'Màn hình báo nhiều nhất', theirPage: 'trang cho khách', staleWarn: 'góp ý quá 24 giờ chưa được phân loại',
  },
)

export default function Snags({ path: [chosen] }: { path: string[] }) {
  const box = useBox(), t = useT(), owner = isOwner(useMe()), { now, does, busy } = useWatch(owner); useAll('snag'); useAll('job')
  const all = snagsOf(box), counts = useMemo(() => queueCounts(all), [all]), summary = useMemo(() => weeklySummary(all), [all]), stale = useMemo(() => staleTriageCount(all), [all])
  const [tab, setTab] = useState<TriageQueue | undefined>()
  const activeTab: TriageQueue = tab ?? (counts.waiting_owner ? 'waiting_owner' : counts.team ? 'team' : 'settled')

  const open = all.filter(isOpen), over = all.filter((one) => !isOpen(one)).slice(0, 30)
  const filteredOpen = owner ? open.filter((one) => queueOf(one) === activeTab) : open
  const heaps = causes(filteredOpen)
  const cards: { one: Snag; cause?: Cause }[] = [
    ...filteredOpen.filter((one) => one.how === 'said').map((one) => ({ one })),
    ...heaps.map((cause) => ({ one: cause.all.find((each) => each.job) ?? cause.all[0]!, cause })),
  ]
  const faults = (now?.wrong ?? []).filter((one) => !one.id.startsWith('snag.')), climbs = new Map((now?.wrong ?? []).map((one) => [one.id, one])), many = open.length + faults.length, saw = now?.outside.saw

  return (
    <div className="ws-sheet ws-snags">
      <Bar title={owner ? t.title : t.yours} line={many ? count(many, t.open) : undefined} say={t.more} {...(owner && many ? { more: [{ id: 'new', label: t.new, icon: <Flag aria-hidden="true" />, onSelect: () => askWhat(true) }] } : { act: { label: t.new, icon: <Flag aria-hidden="true" />, run: () => askWhat(true) } })} />

      {owner && all.length ? (
        <div className="ws-snag-desk">
          <div className="ws-snag-week" aria-label={t.weekReceived}>
            <span><b>{summary.received}</b> {t.weekReceived}</span>
            <span><b>{summary.fixed}</b> {t.weekFixed}</span>
            {summary.topScreens.length ? <small>{t.weekTop}: {summary.topScreens.map((s) => `${s.screen === '/o' ? t.theirPage : s.screen} (${s.count})`).join(', ')}</small> : null}
          </div>
          {stale > 0 ? <p className="ws-snag-stale" role="status"><AlertTriangle aria-hidden="true" /><span>{stale} {t.staleWarn}</span></p> : null}
          <SegmentedControl
            label={t.title}
            value={activeTab}
            onValueChange={(v) => setTab(v as TriageQueue)}
            options={[
              { value: 'waiting_owner', label: `${t.q_waiting_owner} (${counts.waiting_owner})` },
              { value: 'team', label: `${t.q_team} (${counts.team})` },
              { value: 'settled', label: `${t.q_settled} (${counts.settled})` },
            ]}
          />
        </div>
      ) : null}

      {owner && activeTab === 'settled' ? (
        over.length ? (
          <section>
            <ul className="ws-snag-over">
              {over.map((one) => (
                <li key={one.id}>
                  <Check aria-hidden="true" />
                  <span><b>{one.words || `${one.title ?? ''} ${t.broke}`}</b><small>{one.state === 'no' ? t.no_ : t.done_}{one.answer ? `. ${one.answer}` : ''}</small></span>
                  <time>{when(one.settled ?? one.at)}</time>
                  <button type="button" className="ws-quiet" onClick={() => again(box, one)} aria-label={t.back} title={t.back}><RotateCcw aria-hidden="true" /></button>
                </li>
              ))}
            </ul>
          </section>
        ) : <Nothing scene="all-done" title={t.none} line={t.noneLine} />
      ) : (
        <>
          {!cards.length && !faults.length ? <Nothing scene="all-done" title={t.none} line={t.noneLine} /> : null}
          <div data-two={!owner && cards.length && over.length ? '' : undefined}>
            {cards.length || faults.length ? (
              <div>
                {activeTab === 'team' && faults.length ? <ul className="ws-brokens">{faults.map((one, n) => <Fault key={one.id} one={one} first={!n} busy={!!busy} onSeen={() => void does(`seen ${one.id}`, (watch) => watch.seen([one.id]))} onAgain={one.job && box.source.runs ? () => void does(`again ${one.id}`, async (watch) => { await box.source.runs!.now(one.job!); return watch.look() }) : undefined} />)}</ul> : null}
                {cards.length ? <ul className="ws-snag-open">{cards.map(({ one, cause }, n) => <One key={cause?.key ?? one.id} one={one} cause={cause} climb={cause && climbs.get(`snag.${cause.key}`)} first={!n && !faults.length} owner={owner} t={t} chosen={(cause?.all ?? [one]).some((each) => each.id === chosen)} />)}</ul> : null}
              </div>
            ) : null}
            {!owner && over.length ? <section><h2>{t.before}</h2><ul className="ws-snag-over">{over.map((one) => <li key={one.id}><Check aria-hidden="true" /><span><b>{one.words || `${one.title ?? ''} ${t.broke}`}</b><small>{one.state === 'no' ? t.no_ : t.done_}{one.answer ? `. ${one.answer}` : ''}</small></span><time>{when(one.settled ?? one.at)}</time></li>)}</ul></section> : null}
          </div>
        </>
      )}
      {saw ? <Ninety saw={saw} /> : null}
    </div>
  )
}

const hour = (at: number) => (daysTo(at) ? `${when(at)} ${clock(at)}` : clock(at))
const RISK_TONE: Record<RiskCode, 'warn' | 'crit' | 'info'> = { money_price: 'crit', permissions: 'crit', delete: 'crit', sync: 'warn', unclear: 'warn', ui_copy: 'info' }

function One({ one, cause, climb, first, owner, t, chosen }: { one: Snag; cause?: Cause; climb?: Wrong; first: boolean; owner: boolean; t: ReturnType<typeof useT>; chosen: boolean }) {
  const box = useBox(), people = usePeople(), { toast } = useToast(), by = people.get(one.by), job = box.one('job', one.job), agent = people.get(job?.agent ?? ''), last = job?.lines.at(-1)
  const [closing, setClosing] = useState<'done' | 'no' | 'decline'>(), [answer, setAnswer] = useState('')
  const vi = useHouse().lang === 'vi', all = cause?.all ?? [one], whom = [...new Set(all.map((each) => each.by))].flatMap((id) => people.get(id) ?? []), many = all.reduce((n, each) => n + (each.many ?? 1), 0), faults = [...new Set(all.map((each) => each.error).filter(Boolean))], built = [...new Set(all.map((each) => each.version).filter(Boolean))]
  const risk = one.how === 'said' ? classifyReport(one.words) : undefined
  const waitingOwner = queueOf(one) === 'waiting_owner'

  const close = () => {
    if (closing === 'decline') {
      const res = decideReport(box, one.id, { choice: 'decline', reason: answer })
      if (!res.ok) { toast({ type: 'error', title: t.needReason }); return }
      toast({ type: 'success', title: t.declinedDone })
      setClosing(undefined); setAnswer('')
      return
    }
    box.together(() => { for (const each of all) settle(box, each, closing!, answer) })
    setClosing(undefined); setAnswer('')
  }

  return (
    <li data-how={one.how} data-chosen={chosen || undefined}>
      <div>
        <p className="ws-snag-by">
          {whom.slice(0, 5).map((each) => <Who key={each.id} person={each} size={34} />)}
          <b>{by && one.how === 'said' ? called(by) : null}</b>
          <time>{when(at(one))}</time>
          {many > 1 ? <em>{count(many, t.times)}</em> : null}
          {risk ? <StatusBadge tone={RISK_TONE[risk.code]}>{t[`r_${risk.code}`]}</StatusBadge> : null}
        </p>
        <h2>{cause ? saysCause(owner ? cause : { ...cause, people: 0, times: 1 }, vi, hour) : one.words}</h2>
        {faults.length ? <details><summary>{t.said}</summary><code>{[...faults, ...(built.length ? [`${t.built} ${built.join(', ')}`] : [])].join('\n')}</code></details> : null}
        {one.how === 'outside' ? one.title ? <p>{t.on} {one.title}</p> : null : <a href={one.page || to('home')}>{t.on} {one.title ?? one.page}<ArrowUpRight aria-hidden="true" /></a>}
        {climb && !job ? <Climb one={climb} /> : null}
      </div>
      {one.shot ? <Dialog><DialogTrigger className="ws-snag-shot" aria-label={t.big}><img src={one.shot} alt="" /></DialogTrigger><DialogContent className="ws-snag-big"><DialogTitle className="sr-only">{one.words}</DialogTitle><img src={one.shot} alt={one.words} /></DialogContent></Dialog> : null}
      <footer>
        {job && agent ? <a className="ws-snag-job" data-state={job.state} href={to('agents', job.id)}><Who person={agent} size={30} /><span><b>{called(agent)} {job.state === 'done' ? t.isDone : job.state === 'asks' ? t.asks : t.works}</b>{last && last.by === agent.id ? <small>{last.words}</small> : null}</span></a> : null}
        {!owner ? <p>{one.decision?.choice === 'approve' ? t.approvedWait : t.wait}</p> : closing ? (
          <form onSubmit={(event) => { event.preventDefault(); close() }}>
            <input autoFocus className="ws-box" placeholder={closing === 'decline' ? t.declineReason : `${t.tell} ${called(by)}`} aria-label={closing === 'decline' ? t.declineReason : `${t.tell} ${called(by)}`} value={answer} onChange={(event) => setAnswer(event.target.value)} />
            <button type="submit" className="ws-do"><Check aria-hidden="true" /><span>{closing === 'done' ? t.done : closing === 'decline' ? t.decline : t.no}</span></button>
            <button type="button" className="ws-quiet" onClick={() => setClosing(undefined)} aria-label={t.back}><Undo2 aria-hidden="true" /></button>
          </form>
        ) : waitingOwner && one.how === 'said' && asksToSee(one.words) ? (
          <>
            <a className="ws-do" href={to('people', one.by, 'may')}><KeyRound aria-hidden="true" /><span>{t.may.replace('{who}', called(by))}</span></a>
            <button type="button" className="ws-quiet" onClick={() => settle(box, one, 'done')}><Check aria-hidden="true" /><span>{t.opened}</span></button>
            <button type="button" className="ws-quiet" onClick={() => setClosing('decline')}><ThumbsDown aria-hidden="true" /><span>{t.decline}</span></button>
          </>
        ) : waitingOwner && one.how === 'said' ? (
          <>
            <button type="button" className="ws-do" onClick={() => { const res = decideReport(box, one.id, { choice: 'approve' }); if (res.ok) toast({ type: 'success', title: t.approvedDone }) }}><ThumbsUp aria-hidden="true" /><span>{t.approve}</span></button>
            <button type="button" className="ws-quiet" onClick={() => setClosing('decline')}><ThumbsDown aria-hidden="true" /><span>{t.decline}</span></button>
          </>
        ) : (
          <>
            {!job && menders(box).length ? <Pop label={t.give} align="start" trigger={<button type="button" className="ws-do" data-quiet={first ? undefined : ''}><Bot aria-hidden="true" /><span>{t.give}</span></button>}>{(shut) => <ul className="ws-snag-who">{menders(box).map((each) => <li key={each.id}><button type="button" onClick={() => { shut(); handOn(box, one, each, all) }}><Who person={each} size={34} /><span><b>{each.name}</b><small>{each.role}</small></span></button></li>)}</ul>}</Pop> : null}
            <button type="button" className={job?.state === 'done' ? 'ws-do' : 'ws-quiet'} onClick={() => setClosing('done')}><Check aria-hidden="true" /><span>{t.done}</span></button>
            <button type="button" className="ws-quiet" onClick={() => setClosing('no')}><span>{t.no}</span></button>
          </>
        )}
      </footer>
    </li>
  )
}
