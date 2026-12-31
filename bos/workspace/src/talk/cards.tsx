// origin: siso build. What a message carries, live: tick it, answer it, say yes to it where it was said. Underneath, what became of it
// since. And a question to everybody, with who took what.
import { Suspense, type ReactNode } from 'react'
import { ArrowRight, Check, Lock, X } from 'lucide-react'
import { Button, SkeletonText } from '@siso-blocks/bos/ui'
import { AgentFace } from '../agents/face.tsx'
import { answer, jobMood } from '../agents/jobs.ts'
import { useAll, useBox, useHouse, useOne, usePeople } from '../base/box.ts'
import { claimSays, visitSays } from '../after/far.ts'
import type { Bill, Claim, Coming, Errand, Job, Message, Round, Row, Table } from '../base/model.ts'
import { Glyph } from '../base/glyph.tsx'
import { late } from '../base/late.ts'
import { hrefOf, nameOf, rowName } from '../base/links.ts'
import { Faces, Ground, Tag } from '../base/parts.tsx'
import { clock, count, to, words } from '../base/words.ts'
import { Answer } from '../calendar/answer.tsx'
import { say, upFirst } from '../calendar/say.ts'
import { dayIn, timeBy, zoneOf } from '../calendar/times.ts'
import { doneIn } from '../checks/rounds.ts'
import { opening } from '../docs/door.ts'
import { mayAnswerJob } from '../hands/answer.ts'
import { agreeBill } from '../money/agree.ts'
import { billSum, minor } from '../money/sums.ts'
import { answers as mayAnswer, payOf } from '../base/line.ts'
import { Value } from '../tables/fields.tsx'
import { TaskRow, rowWork } from '../mine/task-row.tsx'
import { doneOf, empty } from '../fields/values.ts'
import { takeVote } from './make.ts'
import { called, stands } from './stands.ts'
import './cards.css'

const Receipt = late(() => import('./receipt.tsx'))
const ScreenCard = late(() => import('./asked.tsx').then((all) => ({ default: all.ScreenCard }))), DeedCard = late(() => import('./asked.tsx').then((all) => ({ default: all.DeedCard })))
const ThanksCard = late(() => import('../wins/thanks.tsx').then((all) => ({ default: all.ThanksCard })))
const LiveCard = late(() => import('../numbers/card.tsx').then((all) => ({ default: all.LiveCard })))
type On = NonNullable<Message['carries']>
const useT = words(
  { gone: 'Not here any more, or not for you to see', done: 'Done', again: 'Not done yet', yes: 'Yes', no: 'No', agree: 'Yes', agreed: 'agreed your bill', goOn: 'Yes', due: 'Due', votes: 'vote|votes', shut: 'Close it', closed: 'Closed', now: 'right after', min: 'min later', hours: 'h later', days: 'day later|days later' },
  { gone: 'Không còn nữa, hoặc bạn không được xem', done: 'Xong', again: 'Chưa xong', yes: 'Đồng ý', no: 'Không', agree: 'Duyệt', agreed: 'đã duyệt khoản chi của bạn', goOn: 'Đồng ý', due: 'Hạn', votes: 'phiếu', shut: 'Chốt', closed: 'Đã chốt', now: 'ngay sau đó', min: 'phút sau', hours: 'giờ sau', days: 'ngày sau' },
)
export function Carried({ message }: { message: Message }) {
  const box = useBox(), t = useT(), on = message.carries!, of = <K extends On['of']>(kind: K) => (on.of === kind ? on.id : null)
  const doc = useOne('doc', of('doc')), row = useOne('row', of('row')), table = useOne('table', row?.table), bill = useOne('bill', of('bill')), job = useOne('job', of('job')), round = useOne('round', of('round')), card = useOne('card', of('card')), screen = useOne('screen', of('screen')), deed = useOne('deed', of('deed')), thanks = useOne('thanks', of('thanks')), claim = useOne('claim', of('claim')), errand = useOne('errand', of('errand')); useAll('day')
  if (on.of === 'file') return null
  if (doc && !doc.bin) return <a className="ws-carried" href={hrefOf(box, on)}><Ground cover={doc.cover} icon={doc.icon ?? 'FileText'} at={doc.coverAt} deep /><span><b><Glyph icon={doc.icon} size={16} />{doc.title}</b><small>{opening(doc.body, 110, nameOf(box))}</small></span></a>
  if (row && !row.bin && table) return <RowCard row={row} table={table} since={<Since message={message} />} />
  if (card) return <div className="ws-carry-number"><Suspense fallback={<SkeletonText lines={4} />}><LiveCard id={card.id} /></Suspense></div>
  if (screen) return <Suspense fallback={<SkeletonText lines={5} />}><ScreenCard screen={screen} /></Suspense>
  if (deed) return <Suspense fallback={<SkeletonText lines={4} />}><DeedCard deed={deed} /></Suspense>
  if (thanks) return <div className="ws-carry-thanks"><Suspense fallback={<SkeletonText lines={5} />}><ThanksCard one={thanks} /></Suspense></div>
  if (on.of === 'day' && timeBy(box, on.id)) return <DayCard id={on.id} />
  if (bill) return <BillCard bill={bill} since={<Since message={message} />} />
  if (job?.on?.at) return <Suspense fallback={<SkeletonText lines={4} />}><Receipt job={job} /></Suspense>
  if (job) return <JobCard job={job} since={<Since message={message} />} />
  if (round) return <RoundCard round={round} since={<Since message={message} />} />
  if (claim || errand) return <AfterCard claim={claim} errand={errand} since={<Since message={message} />} />
  return <p className="ws-carry-gone"><Lock aria-hidden="true" />{t.gone}</p>
}
/** What it was when it was said, what it is, and how long that took. */
function Since({ message }: { message: Message }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), on = message.carries!, now = stands(box, on), was = message.as && now && now.key !== message.as ? called(box, on, message.as, lang) : undefined, is = now && called(box, on, now.key, lang)
  if (!was || !is) return null
  const passed = Math.max(0, now.at - message.at) / 60_000
  return <small className="ws-carry-since"><s>{was.label}</s><ArrowRight aria-hidden="true" /><b>{is.label}</b>{passed < 1 ? t.now : passed < 60 ? `${Math.round(passed)} ${t.min}` : passed < 2880 ? `${Math.round(passed / 60)} ${t.hours}` : count(Math.round(passed / 1440), t.days)}</small>
}
function Live({ of, mark, title, href, tag, children, act, foot }: { of: string; mark: ReactNode; title: ReactNode; href: string; tag?: ReactNode; children?: ReactNode; act?: ReactNode; foot?: ReactNode }) {
  return <article className="ws-carry" data-of={of}><div>{mark}<div><a className="ws-reach" href={href}>{title}</a>{children}</div>{tag}</div>{foot}{act ? <footer>{act}</footer> : null}</article>
}
/** What came back broken, or somebody who goes there. */
function AfterCard({ claim, errand, since }: { claim?: Claim | undefined; errand?: Errand | undefined; since: ReactNode }) {
  const { lang } = useHouse(), said = claim ? claimSays(lang, claim.state) : visitSays(lang, errand!.state)
  return <Live of={claim ? 'claim' : 'errand'} href={to('after', claim ? 'claim' : 'visit', (claim ?? errand!).id)} title={claim ? claim.what : errand!.about || errand!.who} foot={since} mark={<Glyph icon="Wrench" size={18} tile />} tag={<Tag choice={{ id: 'state', label: said.label, tone: said.tone }} dot />}><p>{claim ? claim.words : errand!.place}</p></Live>
}
function RowCard({ row, table, since }: { row: Row; table: Table; since: ReactNode }) {
  const box = useBox(), done = doneOf(table), name = rowName(box, row.id), state = done?.field
  const shown = table.fields.slice(1).filter((one) => one.id !== state?.id && !['long', 'link', 'file', 'sum', 'picture'].includes(one.type) && !empty(row.values[one.id])).sort((a, z) => Number(z.type === 'person') - Number(a.type === 'person') || Number(z.type === 'date') - Number(a.type === 'date')).slice(0, 3)
  const fields = shown.length ? <dl>{shown.map((one) => <dd key={one.id}><Value table={table} row={row} field={one} plain /></dd>)}</dl> : null
  const task = rowWork(box, table, row)
  if (!done) return <Live of="row" href={task.href} title={name} foot={since} mark={<Glyph icon={table.icon} size={18} tile />}>{fields}</Live>
  return <article className="ws-carry" data-of="row"><div>
    <TaskRow one={task}>
      <div><a className="ws-reach" href={task.href}><span className="ws-task-name">{name}</span></a>{fields}</div>
      <Tag choice={state?.options?.find(option => option.id === row.values[state.id])} dot />
    </TaskRow>
  </div>{since}</article>
}
function DayCard({ id }: { id: string }) {
  const box = useBox(), day = timeBy(box, id)!, asked = day.people.includes(box.me) && day.by !== box.me && day.end > Date.now(), says = (is: Coming) => day.people.filter((one) => day.says?.[one] === is), coming = [...says('yes'), ...says('maybe')], unsaid = day.people.filter((one) => !day.says?.[one])
  return <Live of="day" href={to('calendar', id)} title={day.title} act={asked ? <Answer day={day} /> : null}
    mark={<time className="ws-carry-date" dateTime={dayIn(day.start, zoneOf(box))}><small>{say(day.start, { month: 'short' }).replace('Tháng', 'Th')}</small><b>{new Date(day.start).getDate()}</b></time>}>
    <p>{upFirst(say(day.start, { weekday: 'long' }))}{day.all ? '' : `, ${clock(day.start)} – ${clock(day.end)}`}{day.place ? ` · ${day.place}` : ''}</p>
    <span className="ws-carry-people">{coming.length ? <Faces ids={coming} size={24} most={6} /> : null}{unsaid.length ? <span className={coming.length ? 'ws-carry-asked' : undefined}><Faces ids={unsaid} size={24} most={6} /></span> : null}</span>
  </Live>
}
function BillCard({ bill, since }: { bill: Bill; since: ReactNode }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), now = stands(box, { of: 'bill', id: bill.id })!, is = called(box, { of: 'bill', id: bill.id }, now.key, lang), mine = now.key === 'open' && mayAnswer(box, bill.by, payOf(bill, box)).includes(box.me)
  return <Live of="bill" href={to('money', bill.id)} title={minor(billSum(bill).all, bill.currency)} foot={since} tag={is ? <Tag choice={{ id: now.key, ...is }} dot /> : null} mark={<Glyph icon={bill.way === 'in' ? 'Banknote:ok' : 'Receipt:warn'} size={18} tile />} act={mine ? <Button size="sm" onClick={() => agreeBill(box, bill, t.agreed)}><Check aria-hidden="true" />{t.agree}</Button> : null}>
    <p>{bill.who} · {bill.number}{bill.state === 'sent' ? ` · ${t.due.toLowerCase()} ${say(Date.parse(`${bill.due}T12:00`), { day: 'numeric', month: 'short' })}` : ''}</p>
  </Live>
}
function JobCard({ job, since }: { job: Job; since: ReactNode }) {
  const box = useBox(), t = useT(), people = usePeople(), { lang } = useHouse(), agent = people.get(job.agent), is = called(box, { of: 'job', id: job.id }, job.state, lang), last = job.lines.findLast((one) => one.by === job.agent), done = job.steps.filter((one) => one.state === 'done').length, asks = job.state === 'asks' && job.ask && mayAnswerJob(box, box.me, job)
  return <Live of="job" href={to('agents', job.id)} title={job.title} foot={since} tag={is ? <Tag choice={{ id: job.state, ...is }} dot /> : null} mark={<AgentFace person={agent} size={40} state={jobMood(job.state)} />}
    act={asks ? <><Button size="sm" onClick={() => answer(box, job, true, t.goOn)}><Check aria-hidden="true" />{t.yes}</Button><button type="button" className="ws-quiet" onClick={() => answer(box, job, false, t.no)}><X aria-hidden="true" />{t.no}</button></> : null}>
    <p>{job.state === 'asks' ? job.ask?.words : (job.steps.find((one) => one.state === 'now')?.words ?? last?.words.split('\n')[0] ?? agent?.name)}</p>
    {job.steps.length && job.state !== 'done' ? <i className="ws-carry-bar" aria-label={`${done}/${job.steps.length}`}><i style={{ transform: `scaleX(${done / job.steps.length})` }} /></i> : null}
  </Live>
}
function RoundCard({ round, since }: { round: Round; since: ReactNode }) {
  const box = useBox(), list = box.one('list', round.list), done = doneIn(round), all = round.steps.length
  return <Live of="round" href={hrefOf(box, { of: 'round', id: round.id })} title={list?.name ?? '…'} foot={since} mark={<Glyph icon={list?.icon} or="ListTodo" size={18} tile />} tag={<em>{done}/{all}</em>}><i className="ws-carry-bar"><i style={{ transform: `scaleX(${done / Math.max(1, all)})` }} /></i></Live>
}
/** A question to everybody: how much each answer has, and whose faces those are. */
export function Vote({ message }: { message: Message }) {
  const box = useBox(), t = useT(), { options, shut, many } = message.vote!, who = options.map((_, n) => message.marks[`vote.${n}`] ?? []), most = Math.max(...who.map((one) => one.length)), all = new Set(who.flat()).size
  return (
    <div className="ws-vote" data-shut={shut ? '' : undefined}>
      <ul role={many ? 'group' : 'radiogroup'} aria-label={message.words}>{options.map((one, n) => { const some = who[n]!, mine = some.includes(box.me); return <li key={one}><button type="button" role={many ? 'checkbox' : 'radio'} aria-checked={mine} disabled={!!shut} data-first={(most > 0 && some.length === most) || undefined} onClick={() => takeVote(box, message, n)}><i aria-hidden="true" style={{ transform: `scaleX(${all ? some.length / all : 0})` }} /><span aria-hidden="true">{mine ? <Check /> : null}</span><b>{one}</b><Faces ids={some} size={22} most={4} /><em>{some.length}</em></button></li> })}</ul>
      <p>{shut ? `${t.closed} · ` : ''}{count(all, t.votes)}{!shut && message.by === box.me && all ? <button type="button" onClick={() => box.patch('message', message.id, { vote: { ...message.vote!, shut: Date.now() } })}>{t.shut}</button> : null}</p>
    </div>
  )
}
