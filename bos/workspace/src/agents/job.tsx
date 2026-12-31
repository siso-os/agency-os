// origin: siso build. One job as a page: the talk with its steps, and beside it who allowed it, what it read, what it changed, what it cost and
// what there is to show for it. On a phone the two are one press apart.
import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { ArrowLeft, ArrowUp, BadgeCheck, Bot, Check, ChevronDown, CircleCheck, CircleDashed, CircleHelp, Eye, LoaderCircle, Plus, RotateCw, Square, Undo2, X } from 'lucide-react'
import { Button, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse, useMe, useOne, usePeople } from '../base/box.ts'
import { Waiting } from '../base/art.tsx'
import { Glyph, TONE } from '../base/glyph.tsx'
import { hrefOf, nameOf, type On } from '../base/links.ts'
import type { Job, Kind, Person, Tone } from '../base/model.ts'
import { NotHere } from '../base/nothing.tsx'
import { PickList, Pop } from '../base/pop.tsx'
import { go, to, when, words } from '../base/words.ts'
import { deedSays } from '../hands/told.ts'
import { isSent, jobWaits, mayAnswerJob } from '../hands/answer.ts'
import { minor } from '../money/sums.ts'
import { may } from '../base/line.ts'
import { WaitsFor } from '../people/who.tsx'
import { AgentFace, Who } from './face.tsx'
import { Line } from './line.tsx'
import { ORDER, answer, jobMood, looked, stop, tell } from './jobs.ts'
import { canBack, deedsOf, groundsOf, hasOf, jobBack, needOf, standsOf, type Ground } from './proof.ts'
import { overran } from './purse.ts'
import { useTerms } from './terms.ts'
import './agents.css'

const useT = words(
  { all: 'All jobs', new: 'New job', gone: 'That job is not here any more', who: 'Who does it', yes: 'Yes', no: 'No', again: 'Try again', see: 'Open', okWords: 'Yes, go on.', noWords: 'No, leave that.', stop: 'Stop', write: 'Say something to', send: 'Send', steps: 'Steps', asks: 'Needs a yes', running: 'Working', waiting: 'Waiting to start', done: 'Finished', stopped: 'Stopped',
    allowed: 'Who allowed it', gave: 'asked for it', rule: 'made the rule that started it: {rule}', yesTo: 'said yes', money: 'let it cost {sum} more', aloneOne: '1 thing on its own, as it may', aloneMany: '{n} things on its own, as it may',
    read: 'What it read', changed: 'What it changed', nothing: 'Nothing yet', sent: 'sent, stays', was: 'taken back', about: 'About', cost: 'What it cost', costUnknown: 'Cost not known', upTo: 'of {sum} it may cost', aside: '{sum} put aside for it', over: '{sum} more than it was given', seenBy: '{name} looked at it', needs: 'Shows that it is done', missing: 'not there yet', look: 'I looked, it is done', saysLine: 'It says so itself. What was asked for is not here: {what}.', seenLine: 'It is here: {what}.', talk: 'Talk', trail: 'What it did', more: '{n} more', less: 'Fewer' },
  { all: 'Tất cả', new: 'Việc mới', gone: 'Việc này không còn ở đây', who: 'Ai làm', yes: 'Duyệt', no: 'Không', again: 'Thử lại', see: 'Mở', okWords: 'Duyệt.', noWords: 'Không, bỏ qua việc đó.', stop: 'Dừng', write: 'Nhắn cho', send: 'Gửi', steps: 'Các bước', asks: 'Cần duyệt', running: 'Đang làm', waiting: 'Chờ bắt đầu', done: 'Đã xong', stopped: 'Đã dừng',
    allowed: 'Ai cho phép', gave: 'đã giao việc', rule: 'đã đặt quy tắc: {rule}', yesTo: 'đã duyệt', money: 'đã cho chi thêm {sum}', aloneOne: '1 việc tự làm, trong quyền được giao', aloneMany: '{n} việc tự làm, trong quyền được giao',
    read: 'Đã đọc gì', changed: 'Đã đổi gì', nothing: 'Chưa có gì', sent: 'đã gửi, giữ nguyên', was: 'đã rút lại', about: 'Về', cost: 'Chi phí', costUnknown: 'Chưa rõ chi phí', upTo: 'trên mức {sum}', aside: 'đang giữ {sum}', over: 'vượt {sum} so với mức được giao', seenBy: '{name} đã xem lại', needs: 'Bằng chứng là đã xong', missing: 'chưa có', look: 'Tôi đã xem, xong rồi', saysLine: 'Trợ lý tự nói vậy. Chưa có thứ cần thiết: {what}.', seenLine: 'Đã có: {what}.', talk: 'Trao đổi', trail: 'Đã làm gì', more: 'thêm {n}', less: 'Thu gọn' },
)
const STATE: Record<Job['state'], Tone> = { asks: 'warn', running: 'action', waiting: 'neutral', done: 'ok', stopped: 'neutral' }
export const send = (event: KeyboardEvent<HTMLTextAreaElement>, run: () => void) => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); run() } }

export function Ask({ job, link, first = true }: { job: Job; link?: boolean; first?: boolean }) {
  const box = useBox(), t = useT(), agent = box.one('person', job.agent)
  return <li><AgentFace person={agent} size={40} state="asking" /><div><b>{link ? <a href={to('agents', job.id)}>{job.ask?.words}</a> : job.ask?.words}</b>{job.ask?.detail ? <p>{job.ask.detail}</p> : null}{link ? <small>{agent?.name} · {job.title}</small> : null}</div>{mayAnswerJob(box, box.me, job) ? <footer><button type="button" className="ws-quiet" onClick={() => answer(box, job, false, t.noWords)}><X aria-hidden="true" />{job.ask?.to ? t.stop : t.no}</button>{job.ask?.to ? <><Button size="sm" variant="outline" onClick={() => answer(box, job, true, t.okWords)}><RotateCw aria-hidden="true" />{t.again}</Button><Button size="sm" variant={first ? 'default' : 'outline'} render={<a href={job.ask.to} />} nativeButton={false}>{job.ask.toLabel ?? t.see}</Button></> : <Button size="sm" variant={first ? 'default' : 'outline'} onClick={() => answer(box, job, true, t.okWords)}><Check aria-hidden="true" />{t.yes}</Button>}</footer> : <WaitsFor who={jobWaits(box, job)} />}</li>
}
const mark = (state: Job['steps'][number]['state'], live: boolean) => (state === 'done' ? <CircleCheck aria-hidden="true" /> : state === 'now' && live ? <LoaderCircle aria-hidden="true" /> : <CircleDashed aria-hidden="true" />)
/** Done, and how much of that somebody can check: two different words, and two colours. */
export function Stood({ job }: { job: Job }) {
  const box = useBox(), t = useTerms(), stands = standsOf(box, job); if (!stands) return null
  return <span className="ws-tag ws-stood" data-is={stands} style={TONE[stands === 'seen' ? 'ok' : 'warn']}>{stands === 'seen' ? <BadgeCheck aria-hidden="true" /> : <CircleHelp aria-hidden="true" />}{t[stands]}</span>
}

export function JobPage({ id, agents }: { id: string; agents: Person[] }) {
  const box = useBox(), t = useT(), me = useMe(), people = usePeople(), job = useOne('job', id), jobs = useAll('job'), [said, setSaid] = useState(''), [side, setSide] = useState(false), foot = useRef<HTMLDivElement>(null)
  if (!job) return <NotHere title={t.gone} back={['agents']} backLabel={t.all} />
  const agent = people.get(job.agent), write = () => { if (!said.trim()) return; tell(box, job, said); setSaid(''); queueMicrotask(() => foot.current?.scrollIntoView({ block: 'end' })) }
  return (
    <div className="ws-docs ws-talk ws-job-page" data-side={side || undefined}>
      <nav className="ws-tree" aria-label={t.all}><div className="ws-tree-head"><a className="ws-tree-all" href={to('agents')}><Bot aria-hidden="true" />{t.all}</a><a className="ws-tree-new" href={to('agents')} aria-label={t.new} title={t.new}><Plus aria-hidden="true" /></a></div>
        {ORDER.map((state) => { const list = jobs.filter((one) => one.state === state).sort((a, z) => z.at - a.at).slice(0, 20); return list.length ? <section key={state} className="ws-rooms"><h2>{t[state]}</h2><ul>{list.map((one) => <li key={one.id}><a href={to('agents', one.id)} aria-current={one.id === id ? 'page' : undefined}><AgentFace person={people.get(one.agent)} size={24} state={jobMood(one.state)} /><span>{one.title}</span></a></li>)}</ul></section> : null })}</nav>
      <section className="ws-talk-main">
        <header><a data-up="" className="ws-quiet ws-job-back" href={to('agents')} aria-label={t.all}><ArrowLeft aria-hidden="true" /></a><AgentFace person={agent} size={32} state={jobMood(job.state)} /><div><h1>{job.title}</h1><p>{agent?.name} · {job.state === 'done' ? <Stood job={job} /> : <span style={TONE[STATE[job.state]]}>{t[job.state]}</span>}</p></div>{job.state === 'running' || job.state === 'waiting' ? <Button size="sm" variant="outline" onClick={() => stop(box, job)}><Square aria-hidden="true" />{t.stop}</Button> : null}</header>
        <div className="ws-job-turn" role="group" aria-label={job.title}>{([[false, t.talk], [true, t.trail]] as const).map(([on, name]) => <button key={name} type="button" aria-pressed={side === on} onClick={() => setSide(on)}>{name}</button>)}</div>
        <div className="ws-job-body">
          <div className="ws-job-talk">{job.lines.map((one) => <Line key={one.id} line={one} by={people.get(one.by)} mine={one.by === me.id} />)}{job.state === 'running' || job.state === 'waiting' ? <p className="ws-job-wait" role="status"><Waiting name={job.state === 'waiting' ? 'thinking' : 'writing'} size={24} /><span>{agent?.name} · {t[job.state]}</span></p> : null}{job.ask ? <ul className="ws-asks"><Ask job={job} /></ul> : null}<div ref={foot} /></div>
          <form className="ws-give" onSubmit={(event) => { event.preventDefault(); write() }}><textarea rows={1} value={said} placeholder={`${t.write} ${agent?.name ?? ''}`} aria-label={`${t.write} ${agent?.name ?? ''}`} onChange={(event) => setSaid(event.target.value)} onKeyDown={(event) => send(event, write)} /><button type="submit" className="ws-send" disabled={!said.trim()} aria-label={t.send}><ArrowUp aria-hidden="true" /></button></form>
        </div>
      </section>
      <aside className="ws-job-side">
        <Trail job={job} />
        {agents.length > 1 && job.state === 'waiting' ? <Pop label={t.who} trigger={<button type="button" className="ws-quiet">{t.who}<ChevronDown aria-hidden="true" /></button>}>{(close) => <PickList label={t.who} find={agents.length > 6} chosen={[job.agent]} items={agents.map((one) => ({ id: one.id, label: one.name, line: one.role, mark: <AgentFace person={one} size={24} /> }))} onPick={(next) => { box.patch('job', job.id, { agent: next }); close() }} />}</Pop> : null}
      </aside>
    </div>
  )
}

/** So many before the rest waits behind one press. */
const FIRST = 5
function Some<T>({ all, children }: { all: T[]; children: (one: T) => ReactNode }) {
  const t = useT(), [open, setOpen] = useState(false)
  return <><ul>{(open ? all : all.slice(0, FIRST)).map(children)}</ul>{all.length > FIRST ? <button type="button" className="ws-quiet" onClick={() => setOpen(!open)}>{open ? t.less : t.more.replace('{n}', String(all.length - FIRST))}</button> : null}</>
}
function Trail({ job }: { job: Job }) {
  const box = useBox(), t = useT(), said = useTerms(), me = useMe(), { currency, lang } = useHouse(), people = usePeople(), { toast } = useToast()
  useAll('deed')
  const deeds = deedsOf(box, job.id), stands = standsOf(box, job, deeds), need = needOf(job), has = hasOf(box, job, deeds), sum = (n: number) => minor(n, currency, true), over = overran(job), free = may(box, me.id, 'switch', job.agent) ? canBack(box, deeds) : [], made = (job.made ?? []).filter((one) => !deeds.some((deed) => deed.changes.some((each) => each.item === one.id)))
  const back = () => { const how = jobBack(box, job.id); toast({ title: how.left ? said.left : said.gone }) }
  return <>
    {stands ? <section className="ws-job-stands" data-is={stands}><Stood job={job} /><p>{job.looked ? t.seenBy.replace('{name}', people.get(job.looked.by)?.name ?? '?') : (stands === 'seen' ? t.seenLine : t.saysLine).replace('{what}', said[need].toLowerCase())}</p>{job.looked || me.agent ? null : <Button size="sm" variant={stands === 'says' ? 'default' : 'outline'} onClick={() => looked(box, job)}><Eye aria-hidden="true" />{t.look}</Button>}</section> : null}
    <section><h2>{t.allowed}</h2><ul className="ws-grounds">{groundsOf(box, job, deeds).map((one, n) => <GroundLine key={n} one={one} job={job} />)}</ul></section>
    {job.steps.length ? <section><h2>{t.steps}</h2><ol className="ws-steps">{job.steps.map((one) => <li key={one.id} data-is={one.state}>{mark(one.state, job.state === 'running')}<span>{one.words}</span></li>)}</ol></section> : null}
    {job.read?.length || job.on ? <section><h2>{t.read}</h2><Some all={[...(job.on ? [`${job.on.of}/${job.on.id}`] : []), ...(job.read ?? []).filter((one) => one !== `${job.on?.of}/${job.on?.id}`)]}>{(one) => <li key={one}><Thing at={one} /></li>}</Some></section> : null}
    {deeds.length || made.length ? <section><h2>{t.changed}</h2><div className="ws-side-deeds">{deeds.length ? <Some all={deeds}>{(one) => <li key={one.id} data-state={one.state}><a href={to('agents', one.id)}>{deedSays(box, one, lang)}</a>{one.state === 'back' ? <small>{t.was}</small> : isSent(one) ? <small>{t.sent}</small> : null}</li>}</Some> : null}{made.length ? <ul>{made.map((one) => <li key={one.id}><Thing at={`${one.of}/${one.id}`} /></li>)}</ul> : null}</div>{free.length ? <button type="button" className="ws-quiet" onClick={back}><Undo2 aria-hidden="true" />{said.back}</button> : null}</section> : null}
    <section className="ws-job-cost"><h2>{t.cost}</h2><p data-over={over || undefined}><b>{job.costUnknown ? (job.cost ? `${sum(job.cost)} + ${t.costUnknown}` : t.costUnknown) : sum(job.cost)}</b>{job.most ? ` ${t.upTo.replace('{sum}', sum(job.most))}` : ''}</p>{over ? <small data-over="">{t.over.replace('{sum}', sum(over))}</small> : job.state === 'running' && job.kept ? <small>{t.aside.replace('{sum}', sum(job.kept))}</small> : null}</section>
    {stands ? null : <section><h2>{t.needs}</h2><p>{said[need]}{has.includes(need) ? <Check aria-hidden="true" className="ws-job-has" /> : <small> · {t.missing}</small>}</p></section>}
  </>
}
function GroundLine({ one, job }: { one: Ground; job: Job }) {
  const box = useBox(), t = useT(), { currency, lang } = useHouse(), person = box.one('person', one.is === 'alone' ? job.agent : one.who)
  const says = one.is === 'gave' ? t.gave : one.is === 'rule' ? t.rule.replace('{rule}', one.rule?.name || '…') : one.is === 'money' ? t.money.replace('{sum}', minor(job.pass?.cents ?? 0, currency, true)) : one.is === 'yes' ? t.yesTo : one.many === 1 ? t.aloneOne : t.aloneMany.replace('{n}', String(one.many))
  return <li data-is={one.is}><Who person={person} size={28} /><span><b>{person?.name ?? '?'}</b> {one.is === 'rule' && one.rule ? <a href={to('rules', one.rule.id)}>{says}</a> : one.deed ? <>{t.yesTo}: <a href={to('agents', one.deed.id)}>{deedSays(box, one.deed, lang)}</a></> : says}<time>{when(one.at)}</time></span></li>
}
/** The kinds that have a page of their own to open, by the word they are addressed with. */
const OPENS = new Set<string>(['doc', 'row', 'room', 'file', 'person', 'job', 'bill', 'buy', 'order', 'board', 'day', 'thread', 'card', 'screen', 'deed', 'case', 'department'])
/** Something a job read or made, by its name, as a way there. */
function Thing({ at }: { at: string }) {
  const box = useBox(), cut = at.indexOf('/'), of = at.slice(0, cut) as Kind, id = at.slice(cut + 1), one = box.one(of, id) as { icon?: string; name?: string; title?: string; who?: { name?: string } | string; bin?: number } | undefined, table = of === 'row' ? box.one('table', box.one('row', id)?.table) : undefined
  const name = (of === 'row' || of === 'doc' || of === 'person' || of === 'thread' ? nameOf(box)(of, id) : '') || one?.title || one?.name || (typeof one?.who === 'string' ? one.who : one?.who?.name) || at
  const face = <><Glyph icon={one?.icon ?? table?.icon ?? ({ room: 'MessageCircle', thread: 'Inbox', person: 'UserRound', day: 'CalendarDays', bill: 'ReceiptText', order: 'Package', file: 'Paperclip' } as Record<string, string>)[of]} size={16} /><span>{name}</span></>
  return one && (OPENS.has(of) || of === 'table') ? <a href={of === 'table' ? to('tables', id) : hrefOf(box, { of, id } as On)}>{face}</a> : <span className="ws-job-thing">{face}</span>
}
