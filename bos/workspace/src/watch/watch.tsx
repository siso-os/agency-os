// origin: siso build. How the server stands, on one page: one line that says it, then only what is wrong, then all the rest folded away. When
// nothing was looked at for a while it says that, and never shows an old "all is well".
import { useId, useState, type FormEvent, type ReactNode } from 'react'
import { Activity, ArrowUpRight, BellRing, Check, ChevronDown, CircleAlert, Clock, Cloud, Copy, HardDrive, Inbox, Radar, Trash2, type LucideIcon } from 'lucide-react'
import { Button, Select, Switch, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { clock, count, daysTo, to, when, words } from '../base/words.ts'
import { sizeWords } from '../files/index.ts'
import type { Run } from '../runs/names.ts'
import { BAD, Runs } from '../runs/runs.tsx'
import { useRuns } from '../runs/use-runs.ts'
import { menders } from '../snags/snags.ts'
import type { CopySaid } from './copies.ts'
import { MINUTE, standsStill } from './late.ts'
import { ALARMS, KINDS_OF_ALARM, levelOf } from './level.ts'
import { OFTENS, type Thing, type Watching } from './names.ts'
import { Fault } from './fault.tsx'
import { Ninety } from './ninety.tsx'
import { isOffsiteRed } from './offsite.ts'
import { OffsiteBody, useOffsiteText } from './offsite-row.tsx'
import { ALARM_REMEDIES, MENDER_LABELS, WAIT_LABELS, remediesForWatch, remedyForCopy, type Remedy } from './remedies.ts'
import { useWatch } from './use-watch.ts'
import './watch.css'

const useT = words(
  {
    fine: 'All well', bad: '{n} thing is wrong|{n} things are wrong', looked: 'Looked at {when}.', just: 'just now', ago: '{n} minute ago|{n} minutes ago', still: 'Nothing was looked at since {when}', stillLine: 'What stands below is from then. The server may be off, or stuck. If it runs, start it again.', hear: 'You hear of it once, again while it lasts, and once when it is over.',
    runs: 'Its own work', runsLine: '{n} thing runs as it should|{n} things run as they should', rules: 'Your own rules are under Automations', open: 'Open',
    copies: 'The backup', copyGood: '{when}, {size}. It opens, and {n} person is in it.|{when}, {size}. It opens, and {n} people are in it.', copySeen: '{when}, {size}. It is opened by night.', copyNone: 'No backup lies here yet', w_old: 'The newest one is too old: {when}', w_small: 'The newest one is less than half as large as the ones before: {size}', w_empty: 'Nobody is in the newest one', w_broken: 'The newest one does not open', w_bare: 'People are in the newest one, and nothing they wrote', w_gone: 'There were copies here, and now there are none. The last was of {when}', doubt: 'Looked at again in a moment', unread: 'The place where they lie did not answer. This is from {when}.', copyHow: 'Let the server make one every night with this line. It then looks at each by itself: how old, how large, and whether it opens.', place: 'They lie in', copyNow: 'Look at it now', w_never: 'There is no backup yet. If this machine breaks, all of it is lost.', copyMake: 'Make one now', copyMade: 'The backup is made', copied: 'Copied', copy: 'Copy',
    things: 'What reports here', thingsLine: 'Something elsewhere that should say it is there', thingsMany: '{n} thing reports here|{n} things report here', thingsLate: '{late} of {n} is late|{late} of {n} are late', thingsWhy: 'A till, a door, a job on another computer: give it an address to call. When it stays away for too long, you hear of it. As long as it never called, it is not late.', name: 'What is it?', like: 'Till at the front', often: 'How often', add: 'Add', never: 'Has not called yet', last: 'Last {when}', late: 'Late since {when}', end: 'Take it off', e900000: 'every 15 minutes', e3600000: 'every hour', e21600000: 'every 6 hours', e86400000: 'every day', e604800000: 'every week',
    out: 'A watcher outside', outOff: 'Off. Nobody hears it when this whole server is silent', outOn: '{host} was called {when}', outQuiet: '{host} did not answer {when}', outSleeps: '{host} answers, and has not looked for a while', outWhy: 'This server cannot say that it is off itself. An uptime service can: it gives you an address, this server calls it every five minutes, and when the calls stop you hear it from there. Most are free, like', address: 'The address they gave you', on: 'Switch on', try: 'Try it', tried: 'It answered', noAnswer: 'It did not answer', off: 'Switch off', offDone: 'Nobody outside is called any more', alive: 'Or let it ask us. This address answers “ok” as long as the server looks after itself, and says nothing about your business.',
    levels: 'What may wake you', levelsLine: '{n} kind rings at night, the rest waits for the morning|{n} kinds ring at night, the rest waits for the morning', levelsNone: 'Nothing rings at night', levelsWhy: 'What is on rings your phone at any hour. What is off is said after seven in the morning.', phone: 'Your phone has to be joined first', join: 'Your phone', mends: 'Who has it when it cannot mend itself', mender: 'An agent may try before that', nobody: 'No agent',
    remedies: 'Actionable remedies', waitsFor: 'Waits for',
  },
  {
    fine: 'Mọi thứ đều ổn', bad: '{n} thứ có vấn đề', looked: 'Đã xem {when}.', just: 'vừa xong', ago: '{n} phút trước', still: 'Chưa xem lại gì từ {when}', stillLine: 'Những gì dưới đây là của lúc đó. Máy chủ có thể đã tắt hoặc bị kẹt. Nếu máy vẫn chạy, hãy khởi động lại.', hear: 'Bạn được báo một lần, báo lại nếu chưa hết, và một lần khi đã ổn.',
    runs: 'Việc của máy chủ', runsLine: '{n} việc đang chạy đúng', rules: 'Quy tắc của bạn nằm ở mục Tự động', open: 'Mở',
    copies: 'Bản sao lưu', copyGood: '{when}, {size}. Mở được, có {n} người trong đó.', copySeen: '{when}, {size}. Ban đêm sẽ được mở ra xem.', copyNone: 'Chưa có bản sao lưu nào ở đây', w_old: 'Bản mới nhất đã quá cũ: {when}', w_small: 'Bản mới nhất nhỏ hơn một nửa so với các bản trước: {size}', w_empty: 'Bản mới nhất không có ai trong đó', w_broken: 'Bản mới nhất không mở được', w_bare: 'Bản mới nhất có người, nhưng không có dữ liệu nào', w_gone: 'Trước đây có bản sao, giờ không còn. Bản cuối là {when}', doubt: 'Sẽ xem lại ngay', unread: 'Nơi cất bản sao không trả lời. Đây là của {when}.', copyHow: 'Dùng dòng này để máy chủ tự tạo một bản mỗi đêm. Sau đó máy tự xem từng bản: cũ hay mới, lớn hay nhỏ, có mở được không.', place: 'Nơi cất', copyNow: 'Xem ngay', w_never: 'Chưa có bản sao lưu nào. Máy hỏng là mất hết.', copyMake: 'Tạo ngay một bản', copyMade: 'Đã tạo bản sao lưu', copied: 'Đã chép', copy: 'Chép',
    things: 'Những nơi báo về đây', thingsLine: 'Một nơi khác cần báo rằng nó vẫn chạy', thingsMany: '{n} nơi báo về đây', thingsLate: '{late} trong {n} nơi đang trễ', thingsWhy: 'Máy tính tiền, cửa, một việc chạy ở máy khác: hãy cho nơi đó một địa chỉ để gọi. Nếu im quá lâu, bạn sẽ được báo. Nơi chưa từng gọi thì không bị tính là trễ.', name: 'Đó là gì?', like: 'Máy tính tiền phía trước', often: 'Bao lâu một lần', add: 'Thêm', never: 'Chưa gọi lần nào', last: 'Lần cuối {when}', late: 'Trễ từ {when}', end: 'Bỏ', e900000: 'mỗi 15 phút', e3600000: 'mỗi giờ', e21600000: 'mỗi 6 giờ', e86400000: 'mỗi ngày', e604800000: 'mỗi tuần',
    out: 'Nơi canh bên ngoài', outOff: 'Đang tắt. Không ai biết khi cả máy chủ im lặng', outOn: 'Đã gọi {host} {when}', outQuiet: '{host} không trả lời {when}', outSleeps: '{host} có trả lời, nhưng lâu rồi chưa kiểm tra', outWhy: 'Máy chủ không thể tự báo rằng mình đã tắt. Dịch vụ uptime thì có thể: họ cho bạn một địa chỉ, máy chủ gọi đến cứ năm phút một lần, và khi không còn cuộc gọi, họ sẽ báo cho bạn. Phần lớn miễn phí, ví dụ', address: 'Địa chỉ họ cho bạn', on: 'Bật', try: 'Thử', tried: 'Đã trả lời', noAnswer: 'Không trả lời', off: 'Tắt', offDone: 'Không gọi ra ngoài nữa', alive: 'Hoặc để họ hỏi máy chủ. Địa chỉ này trả lời “ok” khi máy chủ vẫn tự trông mình, và không nói gì về công việc của bạn.',
    levels: 'Điều gì được đánh thức bạn', levelsLine: '{n} loại reo ban đêm, còn lại chờ đến sáng', levelsNone: 'Không gì reo ban đêm', levelsWhy: 'Loại đang bật sẽ reo điện thoại vào mọi giờ. Loại tắt được báo sau bảy giờ sáng.', phone: 'Cần kết nối điện thoại của bạn trước', join: 'Điện thoại', mends: 'Ai phụ trách khi máy không tự sửa được', mender: 'Trợ lý được thử trước', nobody: 'Không có trợ lý',
    remedies: 'Hướng dẫn xử lý', waitsFor: 'Đang chờ',
  },
)
type T = ReturnType<typeof useT>
type Does = ReturnType<typeof useWatch>['does']
const many = (says: string, n: number) => count(n, says).replace(/^\S+ /, '').replace('{n}', String(n)), fill = (says: string, what: Record<string, string>) => says.replace(/\{(\w+)\}/g, (_, key: string) => what[key] ?? '')
const hour = (at: number) => (daysTo(at) ? `${when(at)} ${clock(at)}` : clock(at)), low = (at: number) => hour(at).replace(/^\p{Lu}/u, (one) => one.toLowerCase())
export default function Watch() {
  const t = useT(), { now, at, load, does, busy } = useWatch(), { all, load: again } = useRuns(), vi = useHouse().lang === 'vi' ? 1 : 0, [open, setOpen] = useState('')
  const offsite = now?.offsite ?? { code: 'NO_TARGET' as const }, offsiteText = useOffsiteText(offsite, at)
  if (!now || !all) return null
  // A job that is wrong stands as a job, where it can be run again. The others say what they are.
  const jobs = all.filter((one) => BAD.has(one.state)), wrong = now.wrong.filter((one) => !one.job || !jobs.some((job) => job.id === one.job)), n = jobs.length + wrong.length, still = standsStill(now.looked, at), min = Math.max(0, Math.round((at - now.looked) / MINUTE))
  const reload = async () => { await Promise.all([load(), again()]) }, fold = (id: string) => ({ open: open === id, onOpen: () => setOpen(open === id ? '' : id) })
  const { copies, outside, things } = now, good = all.filter((one) => !BAD.has(one.state)), late = things.filter((one) => one.late).length
  const remedies = remediesForWatch({ wrong, failedJobs: jobs, copyWrong: copies.wrong, offsiteRed: isOffsiteRed(offsite.code), lateThings: late > 0 })
  return <div className="ws-watch">
    <header data-how={still ? 'still' : n ? 'bad' : undefined}><i>{still ? <Clock aria-hidden="true" /> : n ? <CircleAlert aria-hidden="true" /> : <Check aria-hidden="true" />}</i><div role="status"><b>{still ? fill(t.still, { when: low(now.looked) }) : n ? many(t.bad, n) : t.fine}</b><p>{still ? t.stillLine : <>{fill(t.looked, { when: min ? many(t.ago, min) : t.just })} {n ? t.hear : null}</>}</p></div></header>
    {wrong.length ? <ul className="ws-watch-wrong ws-brokens">{wrong.map((one, n) => <Fault key={one.id} one={one} first={!n} busy={busy === `seen ${one.id}`} onSeen={() => void does(`seen ${one.id}`, (watch) => watch.seen([one.id]))} />)}</ul> : null}
    {jobs.length ? <div className="ws-runs"><Runs all={jobs} load={reload} /></div> : null}
    {remedies.length ? <Remedies items={remedies} vi={vi} t={t} /> : null}
    <ul className="ws-watch-rest">
      <Fold icon={Activity} title={t.runs} line={many(t.runsLine, good.length)} {...fold('runs')}><div className="ws-runs"><Runs all={good} load={reload} /></div><p>{t.rules}. <a href={to('rules')}>{t.open}</a></p></Fold>
      <Fold icon={HardDrive} title={t.copies} line={copyLine(copies, t, vi)} bad={!!copies.wrong} {...fold('copies')}><Backup copies={copies} jobs={all} reload={reload} t={t} /></Fold>
      <Fold icon={Cloud} title={offsiteText.title} line={offsiteText.line} bad={isOffsiteRed(offsite.code)} {...fold('offsite')}><OffsiteBody offsite={offsite} jobs={all} reload={reload} /></Fold>
      <Fold icon={Inbox} title={t.things} line={late ? fill(count(late, t.thingsLate).replace(/^\S+ /, ''), { late: String(late), n: String(things.length) }) : things.length ? many(t.thingsMany, things.length) : t.thingsLine} bad={!!late} {...fold('things')}><Things things={things} does={does} busy={busy} t={t} /></Fold>
      {outside.can ? <Fold icon={Radar} title={t.out} line={!outside.on ? t.outOff : fill(outside.why === 'asleep' ? t.outSleeps : outside.ok === false ? t.outQuiet : t.outOn, { host: outside.host ?? '', when: outside.last ? low(outside.last) : '' }).trim()} bad={outside.ok === false} {...fold('outside')}><Outside outside={outside} alive={now.alive} does={does} busy={busy} t={t} /></Fold> : null}
      <Levels fold={fold('levels')} vi={vi} t={t} />
    </ul>
  </div>
}
function Remedies({ items, vi, t }: { items: readonly Remedy[]; vi: 0 | 1; t: T }) {
  return <section className="ws-watch-remedies" aria-label={t.remedies}>
    <ul>{items.map((one) => {
      const alarm = one.kind in ALARM_REMEDIES ? ALARMS[one.kind as keyof typeof ALARM_REMEDIES][1][vi] : t.copies
      return <li key={`${one.kind}:${one.waitsFor}`} data-remedy-kind={one.kind} data-remedy-mender={one.mender}>
        <b>{alarm}</b>
        <p>{one.nextStep[vi]}</p>
        <small>{MENDER_LABELS[one.mender][vi]} · {t.waitsFor}: {WAIT_LABELS[one.waitsFor][vi]}</small>
      </li>
    })}</ul>
  </section>
}
function Fold({ icon: Icon, title, line, bad, open, onOpen, children }: { icon: LucideIcon; title: string; line: string; bad?: boolean; open: boolean; onOpen: () => void; children: ReactNode }) {
  const id = useId()
  return <li data-open={open || undefined}><button type="button" aria-expanded={open} aria-controls={id} onClick={onOpen}><i><Icon aria-hidden="true" /></i><span><b>{title}</b><small data-bad={bad || undefined}>{line}</small></span><ChevronDown aria-hidden="true" /></button>{open ? <section id={id}>{children}</section> : null}</li>
}
function copyLine({ at, size = 0, people, wrong, unread, looked, doubt }: CopySaid, t: T, vi: 0 | 1): string {
  if (at === undefined) return unread ? fill(t.unread, { when: low(looked) }) : wrong === 'never' ? `${t.w_never} ${remedyForCopy(wrong).nextStep[vi]}` : t.copyNone
  const what = { when: hour(at), size: sizeWords(size) }
  const step = wrong ? ` ${remedyForCopy(wrong).nextStep[vi]}` : ''
  return `${fill(wrong ? t[`w_${wrong}`] : people === undefined ? t.copySeen : many(t.copyGood, people), wrong ? { when: low(at), size: what.size } : what)}${unread ? ` ${fill(t.unread, { when: low(looked) })}` : ''}${wrong && doubt !== undefined ? `. ${t.doubt}` : ''}${step}`
}
const MAKES = 'node dist-server/start.js backup'
function Backup({ copies, jobs, reload, t }: { copies: CopySaid; jobs: Run[]; reload: () => Promise<void>; t: T }) {
  const { source } = useBox(), { toast } = useToast(), [busy, setBusy] = useState(false)
  const look = async () => { setBusy(true); try { await source.runs!.now('copies'); await reload() } catch (error) { toast({ type: 'error', title: (error as Error).message }) } finally { setBusy(false) } }
  const make = async () => { setBusy(true); try { await source.watch!.copy(); await reload(); toast({ type: 'success', title: t.copyMade }) } catch (error) { toast({ type: 'error', title: (error as Error).message }) } finally { setBusy(false) } }
  return <>{!copies.many && copies.place ? <Button size="sm" disabled={busy} onClick={() => void make()}>{t.copyMake}</Button> : null}{copies.many ? null : <p>{t.copyHow}</p>}{copies.many ? null : <Line says={MAKES} t={t} />}{copies.place ? <p>{t.place} <code>{copies.place}</code></p> : null}{jobs.some((one) => one.id === 'copies') ? <Button variant="outline" size="sm" disabled={busy} onClick={() => void look()}>{t.copyNow}</Button> : null}</>
}
function Line({ says, t }: { says: string; t: T }) { const { toast } = useToast(); return <div className="ws-watch-line"><code>{says}</code><button type="button" className="ws-quiet" onClick={() => { void navigator.clipboard.writeText(says).then(() => toast({ type: 'success', title: t.copied }), () => undefined) }}><Copy aria-hidden="true" />{t.copy}</button></div> }
function Things({ things, does, busy, t }: { things: Thing[]; does: Does; busy: string; t: T }) {
  const [name, setName] = useState(''), [every, setEvery] = useState<number>(OFTENS[3]), [why, setWhy] = useState<string | null>(null), id = useId()
  const add = async (event: FormEvent) => { event.preventDefault(); if (!name.trim()) return document.getElementById(id)?.focus(); const no = await does('add', (watch) => watch.add(name, every)); setWhy(no); if (!no) setName('') }
  return <><p>{t.thingsWhy}</p>
    {things.length ? <ul className="ws-watch-things">{things.map((one) => <li key={one.id}><span><b>{one.name}</b><small data-bad={one.late || undefined}>{one.late ? fill(t.late, { when: low(one.last! + one.every) }) : one.last ? fill(t.last, { when: low(one.last) }) : t.never}, {t[`e${one.every}` as 'e900000']}</small></span><button type="button" className="ws-quiet" disabled={busy === one.id} aria-label={`${t.end}: ${one.name}`} title={t.end} onClick={() => void does(one.id, (watch) => watch.end(one.id))}><Trash2 aria-hidden="true" /></button><Line says={one.address} t={t} /></li>)}</ul> : null}
    <form noValidate onSubmit={(event) => void add(event)}><label htmlFor={id}>{t.name}<input id={id} className="ws-box" maxLength={60} placeholder={t.like} value={name} onChange={(event) => setName(event.target.value)} /></label><label>{t.often}<Select className="ws-box" value={every} onChange={(event) => setEvery(Number(event.target.value))}>{OFTENS.map((one) => <option key={one} value={one}>{t[`e${one}`]}</option>)}</Select></label><Button type="submit" variant="outline" disabled={busy === 'add'}>{t.add}</Button>{why ? <p role="alert">{why}</p> : null}</form></>
}
function Outside({ outside, alive, does, busy, t }: { outside: Watching['outside']; alive?: string; does: Does; busy: string; t: T }) {
  const [address, setAddress] = useState(''), [why, setWhy] = useState<string | null>(null), id = useId()
  const says = (now: Watching) => (now.outside.ok ? { ok: true, says: t.tried } : { ok: false, says: t.noAnswer }), run = async (does: Promise<string | null>) => { const no = await does; setWhy(no); return !no }
  const asks = alive ? <><p>{t.alive}</p><Line says={alive} t={t} /></> : null
  if (outside.on) return <>{outside.saw ? <Ninety saw={outside.saw} /> : null}<nav><Button variant="outline" size="sm" disabled={!!busy} onClick={() => void run(does('try', (watch) => watch.try(), says))}>{t.try}</Button><button type="button" className="ws-quiet" disabled={!!busy} onClick={() => void run(does('off', (watch) => watch.outside(''), t.offDone))}>{t.off}</button></nav>{why ? <p role="alert">{why}</p> : null}{asks}</>
  return <><p>{t.outWhy} <a href="https://healthchecks.io" target="_blank" rel="noreferrer">healthchecks.io</a>.</p><form noValidate onSubmit={(event) => { event.preventDefault(); if (!address.trim()) return document.getElementById(id)?.focus(); void run(does('on', (watch) => watch.outside(address), says)).then((ok) => { if (ok) setAddress('') }) }}><label htmlFor={id} data-wide="">{t.address}<input id={id} className="ws-box" type="url" inputMode="url" autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="https://" value={address} aria-invalid={why ? true : undefined} onChange={(event) => { setAddress(event.target.value); setWhy(null) }} /></label><Button type="submit" disabled={!!busy}>{t.on}</Button>{why ? <p role="alert">{why}</p> : null}</form>{asks}</>
}
function Levels({ fold, vi, t }: { fold: { open: boolean; onOpen: () => void }; vi: 0 | 1; t: T }) {
  const box = useBox(), house = useHouse(), n = KINDS_OF_ALARM.filter((kind) => levelOf(house, kind) === 'now').length, people = useAll('person'), here = people.filter((one) => !one.agent && !one.left && !one.off), owner = here.find((one) => one.id === house.me && one.access === 'owner') ?? here.find((one) => one.access === 'owner'), agents = menders(box)
  return <Fold icon={BellRing} title={t.levels} line={n ? many(t.levelsLine, n) : t.levelsNone} {...fold}><p>{t.levelsWhy} {t.phone}: <a href={to('settings', 'phone')}>{t.join}</a></p>
    <p>{t.mends}:</p>
    <ul className="ws-watch-levels">{KINDS_OF_ALARM.map((kind) => { const [, name, line] = ALARMS[kind]; return <li key={kind}><span><b>{name[vi]}</b><small>{line[vi]}</small></span><Select className="ws-box" aria-label={`${t.mends}: ${name[vi]}`} value={house.mends?.[kind] ?? owner?.id ?? ''} onChange={(event) => box.patch('house', 'house', { mends: { ...house.mends, [kind]: event.target.value } })}>{here.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}</Select><Switch hideLabel label={name[vi]} checked={levelOf(house, kind) === 'now'} onCheckedChange={(on: boolean) => box.patch('house', 'house', { alarms: { ...house.alarms, [kind]: on ? 'now' : 'morning' } })} /></li> })}</ul>
    {agents.length ? <label className="ws-watch-mender">{t.mender}<Select className="ws-box" value={house.mender ?? ''} onChange={(event) => box.patch('house', 'house', { mender: event.target.value || undefined })}><option value="">{t.nobody}</option>{agents.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}</Select></label> : null}</Fold>
}
