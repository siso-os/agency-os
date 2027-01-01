// origin: siso build. Sending outside: what needs somebody first, then each way with its switch, the night, every agent, and what went last.
import { useState } from 'react'
import { Bot, Check, ChevronDown, CircleAlert, Mail, MessageCircle, Moon, Send, Smartphone, type LucideIcon } from 'lucide-react'
import { Button, Switch, TimeBox } from '@siso-blocks/bos/ui'
import { useBox, useHouse } from '../base/box.ts'
import { clock, daysTo, to, when, words } from '../base/words.ts'
import { shown } from '../base/phones.ts'
import { KINDS_SAID, type Sending, type SendRow, type SendRules, type SendWay } from './names.ts'
import type { ServiceJobsInfo } from '../keys/services.ts'
import { useSending } from './use-sending.ts'
import './send.css'

const useT = words(
  {
    refund: 'Card refund to check', paused: 'Sending paused after a restore', review: 'These messages and deliveries to other apps may already have gone out. Check them first and drop any duplicates. Resuming may send them again.', resume: 'I checked. Resume sending', hook: 'Delivery to another app',
    fine: 'Everything went out', wait: 'waits to go|wait to go', need: 'message needs you|messages need you', line: 'Every message to somebody outside goes through here. A way that is off sends nothing.', none: 'Every way out is off',
    whatsapp: 'WhatsApp', email: 'E-mail', sms: 'Text messages', telegram: 'Telegram, to you', zalo: 'Zalo, to your own people', join: 'Not connected yet', connect: 'Connect', today: 'today', of: 'of', most: 'At most a day', try: 'Send me one', tried: 'It is on its way to you', tells: 'Tells you that an order came or something waits. No name, no amount.',
    night: 'Quiet at night', nightLine: 'Nothing goes to a customer by itself from {from} to {until}.', noNight: 'Messages go at any hour.', from: 'From', until: 'Until', each: 'To one address at most a day',
    agents: 'All agents', working: 'They work. Switch it off and every one of them stops at once.', still: 'Every agent stands still. Whoever was stopped alone stays stopped.',
    again: 'Send again', drop: 'Let it be', twice: 'It may arrive twice.', last: 'Went last', nothing: 'Nothing has gone out yet', stopped: '{n} asked for no more messages', cap: 'Save',
    w_waits: 'Waits', w_going: 'Going now', w_sent: 'Sent', w_unsure: 'Being checked', w_failed: 'Did not go', w_dropped: 'Not sent',
    off: 'This way is off', stillWhy: 'The agents stand still', quiet: 'Waits for the morning', day: 'Enough for today', eachWhy: 'They had enough today', keys: 'The key is missing or wrong', busy: 'The service did not take it, five times', away: 'No internet. It goes by itself once it is back', stoppedWhy: 'They asked for no more', late: 'It was too late for it', done: 'Not needed any more', refused: 'The service will not take it', unsure: 'It may have gone. Ask them before you send it again.', hand: 'You let it be', private: 'It holds a private thing',
    countOn: '{on}/{all} on', jobOn: 'On', jobOff: 'Off', jobsTitle: 'Automatic jobs using this channel', stopConfirm: 'Turning off {name} stops: {jobs}.', stopNow: 'Turn off', keepOn: 'Keep on',
  },
  {
    refund: 'Hoàn tiền thẻ cần kiểm tra', paused: 'Tạm dừng gửi sau khi khôi phục', review: 'Các tin và dữ liệu gửi sang ứng dụng khác có thể đã được gửi. Hãy kiểm tra, bỏ qua mục trùng lặp trước khi tiếp tục. Các mục còn lại có thể được gửi lần nữa.', resume: 'Đã kiểm tra. Tiếp tục gửi', hook: 'Gửi đến ứng dụng khác',
    fine: 'Đã gửi hết', wait: 'tin đang chờ gửi', need: 'tin cần bạn xem', line: 'Mọi tin gửi ra ngoài đều đi qua đây. Kênh nào tắt thì không gửi gì.', none: 'Mọi kênh đang tắt',
    whatsapp: 'WhatsApp', email: 'Email', sms: 'Tin nhắn SMS', telegram: 'Telegram, gửi cho bạn', zalo: 'Zalo, gửi cho người của bạn', join: 'Chưa kết nối', connect: 'Kết nối', today: 'hôm nay', of: 'trên', most: 'Tối đa mỗi ngày', try: 'Gửi thử cho tôi', tried: 'Tin đang đến với bạn', tells: 'Báo khi có đơn mới hoặc có việc chờ. Không có tên, không có số tiền.',
    night: 'Yên tĩnh ban đêm', nightLine: 'Không tự gửi gì cho khách từ {from} đến {until}.', noNight: 'Tin được gửi vào mọi giờ.', from: 'Từ', until: 'Đến', each: 'Tối đa mỗi ngày cho một địa chỉ',
    agents: 'Mọi trợ lý', working: 'Đang làm việc. Tắt đi thì tất cả dừng ngay.', still: 'Mọi trợ lý đang dừng. Trợ lý bị tắt riêng vẫn tắt.',
    again: 'Gửi lại', drop: 'Bỏ qua', twice: 'Khách có thể nhận hai lần.', last: 'Gần đây', nothing: 'Chưa gửi tin nào', stopped: '{n} người không muốn nhận tin nữa', cap: 'Lưu',
    w_waits: 'Đang chờ', w_going: 'Đang gửi', w_sent: 'Đã gửi', w_unsure: 'Đang kiểm tra', w_failed: 'Chưa gửi được', w_dropped: 'Không gửi',
    off: 'Kênh này đang tắt', stillWhy: 'Trợ lý đang dừng', quiet: 'Chờ đến sáng', day: 'Hôm nay đã đủ', eachWhy: 'Hôm nay khách đã nhận đủ', keys: 'Thiếu khoá hoặc khoá sai', busy: 'Dịch vụ không nhận, đã thử năm lần', away: 'Không có mạng. Có mạng lại là tự gửi', stoppedWhy: 'Khách không muốn nhận nữa', late: 'Đã quá giờ cần gửi', done: 'Không còn cần nữa', refused: 'Dịch vụ không nhận tin này', unsure: 'Có thể tin đã đi rồi. Hãy hỏi khách trước khi gửi lại.', hand: 'Bạn đã bỏ qua', private: 'Có một điều riêng trong đó',
    countOn: '{on}/{all} bật', jobOn: 'Bật', jobOff: 'Tắt', jobsTitle: 'Tác vụ tự động dùng kênh này', stopConfirm: 'Tắt {name} sẽ dừng: {jobs}.', stopNow: 'Tắt', keepOn: 'Giữ bật',
  },
)
type T = ReturnType<typeof useT>
const ICON: Record<SendWay, LucideIcon> = { whatsapp: MessageCircle, email: Mail, sms: Smartphone, telegram: Send, zalo: MessageCircle }
const whyOf = (t: T, { why }: SendRow) => (!why ? '' : why === 'still' ? t.stillWhy : why === 'each' ? t.eachWhy : why === 'stopped' ? t.stoppedWhy : t[why]), many = (says: string, n: number) => { const all = says.split('|'); return `${n} ${all[n === 1 ? 0 : all.length - 1]}` }
const hour = (at: number) => (daysTo(at) ? `${when(at)} ${clock(at)}` : clock(at)), whose = (one: SendRow, t: T) => (one.way === 'sms' ? shown(one.to.slice(1)) : one.to || t[one.way])
export default function Outlet({ jobsByWay }: { jobsByWay?: Record<string, ServiceJobsInfo> } = {}) {
  const t = useT(), box = useBox(), house = useHouse(), { now, busy, rules, does } = useSending()
  if (!now) return null
  const n = now.needs.length, on = now.ways.some((one) => one.joined && now.rules.on[one.id] === true)
  return <div className="ws-outlet">
    {now.recovery ? <>
      <header data-bad><i><CircleAlert aria-hidden="true" /></i><div><b>{t.paused}</b><p>{t.review}</p></div></header>
      <ul className="ws-outlet-need">{now.recovery.messages.map(one => <li key={one.id}>
        <span><b>{KINDS_SAID[one.kind]?.[house.lang === 'vi' ? 1 : 0] ?? one.kind}</b><small>{whose(one, t)}, {hour(one.at)}</small></span>
        {one.state === 'waits' ? <nav><Button variant="ghost" size="sm" disabled={!!busy} onClick={() => does(one.id, 'drop')}>{t.drop}</Button></nav> : null}
      </li>)}
      {now.recovery.refunds.map(({ order, at }, i) => <li key={'r' + i}><span><b>{t.refund}</b><small>{order}, {hour(at)}</small></span></li>)}
      {now.recovery.hooks.map(({ host, at }, i) => <li key={i}><span><b>{t.hook}</b><small>{host}, {hour(at)}</small></span></li>)}</ul>
      <Button variant="outline" disabled={!!busy} onClick={() => does(now.recovery!.token, 'resume')}>{t.resume}</Button>
    </> : <header data-bad={n ? true : undefined} data-off={(!n && !on) || undefined}><i>{n ? <CircleAlert aria-hidden="true" /> : on ? <Check aria-hidden="true" /> : <Moon aria-hidden="true" />}</i><div><b>{n ? many(t.need, n) : !on ? t.none : now.waits ? many(t.wait, now.waits) : t.fine}</b><p>{t.line}</p></div></header>}
    {n ? <ul className="ws-outlet-need">{now.needs.map((one) => <Need key={one.id} one={one} busy={busy === one.id} does={does} />)}</ul> : null}
    <ul>{now.ways.map((one) => <Way key={one.id} one={one} now={now} busy={busy} rules={rules} does={does} jobsInfo={jobsByWay?.[one.id]} />)}
      <Night rules={now.rules} set={rules} />
      <li><div><i><Bot aria-hidden="true" /></i><span><b>{t.agents}</b><small>{house.still ? t.still : t.working}</small></span><Switch hideLabel checked={!house.still} label={t.agents} onCheckedChange={(works: boolean) => box.patch('house', 'house', { still: works ? undefined : true })} /></div></li>
    </ul>
    <h3>{t.last}</h3>
    {now.last.length ? <ol>{now.last.slice(0, 12).map((one) => <li key={one.id} data-state={one.state}><time>{hour(one.went ?? one.next ?? one.at)}</time><span><b>{KINDS_SAID[one.kind]?.[house.lang === 'vi' ? 1 : 0] ?? one.kind}</b><small>{whose(one, t)}</small></span><span>{t[`w_${one.state}`]}{one.why && one.state !== 'sent' && one.state !== 'unsure' ? <small>{whyOf(t, one)}</small> : null}</span></li>)}</ol> : <p>{t.nothing}</p>}
    {now.stopped ? <p>{t.stopped.replace('{n}', String(now.stopped))}</p> : null}
  </div>
}
type Does = ReturnType<typeof useSending>['does']
function Need({ one, busy, does }: { one: SendRow; busy: boolean; does: Does }) {
  const t = useT(), vi = useHouse().lang === 'vi' ? 1 : 0
  return <li><span><b>{KINDS_SAID[one.kind]?.[vi] ?? one.kind}</b><small>{whose(one, t)}, {hour(one.at)}</small></span><p>{whyOf(t, one)}{one.state === 'unsure' ? ` ${t.twice}` : ''}</p><nav><Button variant="outline" size="sm" disabled={busy} onClick={() => does(one.id, 'again')}>{t.again}</Button><Button variant="ghost" size="sm" disabled={busy} onClick={() => does(one.id, 'drop')}>{t.drop}</Button></nav></li>
}
function Way({ one, now, busy, rules, does, jobsInfo }: { one: Sending['ways'][number]; now: Sending; busy: string; rules: (next: SendRules) => void; does: Does; jobsInfo?: ServiceJobsInfo }) {
  const t = useT(), [open, setOpen] = useState(false), [confirmOff, setConfirmOff] = useState(false), Icon = ICON[one.id], on = now.rules.on[one.id] === true, most = now.rules.day[one.id], turn = (yes: boolean) => { if (!yes && jobsInfo && jobsInfo.jobs.length >= 2) { setConfirmOff(true); setOpen(true); return } setConfirmOff(false); rules({ ...now.rules, on: { ...now.rules.on, [one.id]: yes } }) }
  const jobCount = jobsInfo && !jobsInfo.loading && jobsInfo.jobs.length >= 2 ? jobsInfo.jobs.filter((job) => job.on).length : null
  const activeJobs = jobsInfo ? (jobsInfo.jobs.filter((job) => job.on).length ? jobsInfo.jobs.filter((job) => job.on) : jobsInfo.jobs).map((job) => job.name).join(', ') : ''
  const sub = jobCount !== null && jobsInfo ? `${t.countOn.replace('{on}', String(jobCount)).replace('{all}', String(jobsInfo.jobs.length))} · ${one.joined ? `${one.today} ${t.of} ${most} ${t.today}` : t.join}` : one.joined ? `${one.today} ${t.of} ${most} ${t.today}` : t.join
  return <li data-open={open || undefined}><div><i data-on={(one.joined && on) || (jobCount !== null && jobCount > 0) || undefined}><Icon aria-hidden="true" /></i>
    <button type="button" disabled={!one.joined && !jobsInfo?.jobs.length} aria-expanded={one.joined || jobsInfo?.jobs.length ? open : undefined} onClick={() => setOpen(!open)}><b>{t[one.id]}{one.joined || jobsInfo?.jobs.length ? <ChevronDown aria-hidden="true" /> : null}</b><small>{sub}</small></button>
    {one.joined ? <Switch hideLabel checked={on} label={t[one.id]} onCheckedChange={turn} /> : <a href={to(one.id === 'whatsapp' ? 'inbox' : 'settings', one.id === 'whatsapp' ? 'settings' : 'services')}>{t.connect}</a>}</div>
    {confirmOff && jobsInfo ? <div className="ws-outlet-confirm" role="alert"><span>{t.stopConfirm.replace('{name}', t[one.id]).replace('{jobs}', activeJobs)}</span><nav><Button type="button" variant="destructive" size="sm" onClick={() => { setConfirmOff(false); rules({ ...now.rules, on: { ...now.rules.on, [one.id]: false } }) }}>{t.stopNow}</Button><Button type="button" variant="outline" size="sm" onClick={() => setConfirmOff(false)}>{t.keepOn}</Button></nav></div> : null}
    {open ? <section>{one.id === 'telegram' ? <p>{t.tells}</p> : one.from ? <p>{one.from}</p> : null}{jobsInfo?.jobs.length ? <div className="ws-outlet-jobs"><b>{t.jobsTitle}</b><ul>{jobsInfo.jobs.map((job) => <li key={job.id}><span>{job.name}{job.stateLabel ? <small>{job.stateLabel}</small> : null}</span><em data-on={job.on || undefined}>{job.on ? t.jobOn : t.jobOff}</em></li>)}</ul></div> : null}{one.joined ? <><Most label={t.most} value={most} most={100_000} set={(day) => rules({ ...now.rules, day: { ...now.rules.day, [one.id]: day } })} />
      {one.id === 'whatsapp' || one.id === 'zalo' ? null : <Button variant="outline" size="sm" disabled={!on || busy === one.id} onClick={() => does(one.id, 'try', t.tried)}>{t.try}</Button>}</> : null}</section> : null}
  </li>
}
function Most({ label, value, most, set }: { label: string; value: number; most: number; set: (next: number) => void }) {
  return <label><span>{label}</span><input key={value} className="ws-box" inputMode="numeric" defaultValue={value} onBlur={({ target }) => { const next = /^\d{1,6}$/.test(target.value.trim()) ? parseInt(target.value, 10) : -1; if (next < 0 || next > most) target.value = String(value); else if (next !== value) set(next) }} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur() }} /></label>
}
function Night({ rules, set }: { rules: SendRules; set: (next: SendRules) => void }) {
  const t = useT(), [open, setOpen] = useState(false), { from, until } = rules.quiet, is = from !== until, put = (quiet: Partial<SendRules['quiet']>) => set({ ...rules, quiet: { ...rules.quiet, ...quiet } })
  return <li data-open={open || undefined}><div><i data-on={is || undefined}><Moon aria-hidden="true" /></i><button type="button" aria-expanded={open} onClick={() => setOpen(!open)}><b>{t.night}<ChevronDown aria-hidden="true" /></b><small>{is ? t.nightLine.replace('{from}', from).replace('{until}', until) : t.noNight}</small></button><Switch hideLabel checked={is} label={t.night} onCheckedChange={(yes: boolean) => put(yes ? { from: '21:00', until: '08:00' } : { until: from })} /></div>
    {open ? <section>{is ? <><label><span>{t.from}</span><TimeBox className="ws-box" value={from} onChange={({ target }) => { if (target.value) put({ from: target.value }) }} /></label><label><span>{t.until}</span><TimeBox className="ws-box" value={until} onChange={({ target }) => { if (target.value) put({ until: target.value }) }} /></label></> : null}<Most label={t.each} value={rules.each} most={100} set={(each) => set({ ...rules, each })} /></section> : null}
  </li>
}
