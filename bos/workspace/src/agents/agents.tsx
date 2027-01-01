// origin: siso build. The agents module: every agent of the business in one place. The first page gives work, answers what needs a yes, says what
// runs, for whom and what it costs, and which "done" somebody can check.
import { useState } from 'react'
import { ArrowUp, ChevronDown, Hand, KeyRound, Play, Plus, ShieldCheck, SlidersHorizontal, Square } from 'lucide-react'
import { Button } from '@siso-blocks/bos/ui'
import { useNow } from '@siso-blocks/bos'
import { useAll, useBox, useHouse, useMe, useOne } from '../base/box.ts'
import { Nothing } from '../base/nothing.tsx'
import { newId, type Deed, type Job, type Person, type Tone } from '../base/model.ts'
import { TONE } from '../base/glyph.tsx'
import { PickList, Pop } from '../base/pop.tsx'
import { go, to, when, words } from '../base/words.ts'
import { NowAt } from '../live/here.tsx'
import { cents, major, minor } from '../money/sums.ts'
import { mayAnswer, mayAnswerJob } from '../hands/answer.ts'
import { isOwner } from '../base/line.ts'
import { openLearn, recordLearnAct } from '../learn/door.tsx'
import { AgentPage } from './agent.tsx'
import { isAgencyOnlyAgent, isShopWorkspace } from './monday.ts'
import { DeedAsk, DeedPage, Deeds } from './deed.tsx'
import { Doors } from './doors.tsx'
import { AgentFace } from './face.tsx'
import { Hidden } from './hidden.tsx'
import { Costs } from './costs.tsx'
import { AgentRules } from './may.tsx'
import { Hours } from './hours.tsx'
import { Ask, JobPage, Stood, send } from './job.tsx'
import { giveJob, jobMood, moodOf, stop } from './jobs.ts'
import { PROOFS, type Proof } from './proof.ts'
import { costIn, hasUnknownCost, monthAt, purseOf, usesIn } from './purse.ts'
import { Money } from './purse.tsx'
import { ShopJobsPanel } from '../shop-jobs/door.tsx'
import { useTerms } from './terms.ts'
import './agents.css'

const useT = words(
  { agents: 'Agents', costs: 'What AI costs and brings', may: 'What agents may do', doors: 'Ways into the house', lessons: '6 lessons on running agents', hours: 'h', min: 'min', what: 'What should be done?', how: 'Write it the way you would to a person', give: 'Give it', who: 'Who does it', asks: 'Needs a yes', running: 'Working now', waiting: 'Waiting to start', waitsYes: 'Waits for a yes', done: 'Finished', stopped: 'Stopped', team: 'The team', month: 'this month', add: 'Add an agent', name: 'Name', role: 'What it looks after', budget: 'Most it may spend in a month', make: 'Add it', none: 'No agents yet', noneWhy: 'An agent takes work the way a person does, and asks before it does anything you cannot take back.', stop: 'Stop', quiet: 'Nothing here yet. Give the first job above.', idle: 'Nothing runs now.', of: 'of', over: 'over its limit', did: 'What they did', things: 'thing|things in the last day', halt: 'Stop all of them', still: 'Every agent stands still', stillWhy: 'What they ask for is refused until you let them go on.', letgo: 'Let them go on', stWorking: 'Working', stThinking: 'Thinking', stAsking: 'Waiting for you', stStuck: 'Stopped', stOff: 'Off', for: 'for {name}', every: 'Show all {n}', fewer: 'Show fewer', terms: 'Limit and proof', most: 'Most it may cost', needs: 'What shows that it is done', fits: 'What fits the work', upTo: 'up to {sum}', set: 'Set', costUnknown: 'Cost not known' },
  { agents: 'Trợ lý', costs: 'AI tốn gì, mang lại gì', may: 'Trợ lý được tự làm gì', doors: 'Các lối vào', lessons: '6 bài dùng trợ lý', hours: 'giờ', min: 'phút', what: 'Cần làm việc gì?', how: 'Viết như khi nhờ một người', give: 'Giao', who: 'Ai làm', asks: 'Cần đồng ý', running: 'Đang làm', waiting: 'Chờ bắt đầu', waitsYes: 'Chờ đồng ý', done: 'Đã xong', stopped: 'Đã dừng', team: 'Đội trợ lý', month: 'tháng này', add: 'Thêm trợ lý', name: 'Tên', role: 'Phụ trách việc gì', budget: 'Chi tối đa mỗi tháng', make: 'Thêm', none: 'Chưa có trợ lý', noneWhy: 'Trợ lý nhận việc như một người, và hỏi bạn trước khi làm điều không thể rút lại.', stop: 'Dừng', quiet: 'Chưa có gì. Hãy giao việc đầu tiên ở trên.', idle: 'Hiện không có việc nào đang làm.', of: 'trên', over: 'vượt mức', did: 'Đã làm gì', things: 'việc trong một ngày qua', halt: 'Dừng tất cả', still: 'Mọi trợ lý đang đứng yên', stillWhy: 'Mọi yêu cầu của họ bị từ chối cho đến khi bạn cho làm tiếp.', letgo: 'Cho làm tiếp', stWorking: 'Đang làm', stThinking: 'Đang nghĩ', stAsking: 'Chờ bạn duyệt', stStuck: 'Bị dừng', stOff: 'Đã tắt', for: 'cho {name}', every: 'Xem cả {n}', fewer: 'Thu gọn', terms: 'Mức chi và bằng chứng', most: 'Chi tối đa cho việc này', needs: 'Điều gì cho thấy đã xong', fits: 'Tuỳ theo việc', upTo: 'tối đa {sum}', set: 'Đặt', costUnknown: 'Chưa rõ chi phí' },
)
/** So many lines before the rest waits behind one press: with forty agents the page stays one page. */
const LINES = 8
/** "agents/penny" is an agent, "agents/<deed>" one thing it did, "agents/<job>" a job. */
export default function Agents({ path: [id, ...rest] }: { path: string[] }) {
  const box = useBox(), owns = isOwner(useMe()), shop = isShopWorkspace(box)
  const agents = useAll('person').filter((one) => one.agent && !(shop && isAgencyOnlyAgent(one))), deed = useOne('deed', id), agent = agents.find((one) => one.id === id)
  if (id === 'costs' && owns) return <Costs path={rest} />
  if (id === 'may' && owns) return <AgentRules />
  if (id === 'doors' && owns) return <Doors />
  return agent ? <AgentPage key={id} agent={agent} /> : deed ? <DeedPage key={id} deed={deed} /> : id ? <JobPage key={id} id={id} agents={agents} /> : <Desk agents={agents} />
}

const RANK: Record<string, number> = { stuck: 0, asking: 1, working: 2, thinking: 3 }
function Desk({ agents }: { agents: Person[] }) {
  const box = useBox(), t = useT(), jobs = useAll('job'), house = useHouse(), owner = isOwner(useMe()), now = useNow(30_000), [all, setAll] = useState({ busy: false, team: false }), own = new Set(agents.map((one) => one.id)), deeds = useAll('deed').filter((one) => own.has(one.by)).sort((a, z) => z.at - a.at), wait = deeds.filter((one) => one.state === 'asks' && mayAnswer(box, box.me, one)), did = deeds.filter((one) => one.state !== 'asks'), sorted = (state: Job['state']) => jobs.filter((one) => one.state === state).sort((a, z) => z.at - a.at), asks = sorted('asks').filter((one) => mayAnswerJob(box, box.me, one)), busy = [...sorted('running'), ...sorted('asks').filter((one) => !asks.includes(one)), ...sorted('waiting')], done = [...sorted('done'), ...sorted('stopped')].sort((a, z) => z.at - a.at).slice(0, 12)
  if (!agents.length) return <div className="ws-sheet">{owner ? <ShopJobsPanel /> : null}<Nothing card="owl-docks-helper" scene="night-desk" title={t.none} line={t.noneWhy}><AddAgent main /></Nothing>{owner ? <Hidden /> : null}</div>
  const moods = new Map(agents.map((one) => [one.id, moodOf(box, one, jobs, house.still)])), team = agents.length > LINES ? [...agents].sort((a, z) => (RANK[moods.get(a.id)!] ?? 4) - (RANK[moods.get(z.id)!] ?? 4)) : agents
  const rest = (which: 'busy' | 'team', n: number) => (n > LINES ? <button type="button" className="ws-quiet ws-agents-rest" aria-expanded={all[which]} onClick={() => setAll({ ...all, [which]: !all[which] })}>{all[which] ? t.fewer : t.every.replace('{n}', String(n))}</button> : null)
  return (
    <div className="ws-sheet ws-agents">
      <h1>{t.what}</h1>
      <Give agents={agents} />
      {house.still ? <section className="ws-still" role="status"><Hand aria-hidden="true" /><div><b>{t.still}</b><p>{t.stillWhy}</p></div>{owner ? <Button onClick={() => box.patch('house', 'house', { still: undefined })}><Play aria-hidden="true" />{t.letgo}</Button> : null}</section> : null}
      {asks.length || wait.length ? <section className="ws-block"><h2>{t.asks}</h2><ul className="ws-asks">{asks.map((job, n) => <Ask key={job.id} job={job} link first={!n} />)}{wait.map((one, n) => <DeedAsk key={one.id} deed={one} first={!n && !asks.length} />)}</ul></section> : null}
      <section className="ws-block"><h2><span>{t.running}{busy.length ? <small className="ws-agents-n">{busy.length}</small> : null}</span>{owner && !house.still ? <button type="button" className="ws-quiet ws-halt" onClick={() => { box.patch('house', 'house', { still: true }); recordLearnAct(box, 'agent_off') }}><Hand aria-hidden="true" />{t.halt}</button> : null}</h2>
        {owner ? <Money agent={null} now={now} onSet={(most) => box.patch('house', 'house', { ai: { ...house.ai, most } })} /> : null}
        {busy.length ? <ul className="ws-runs">{(all.busy ? busy : busy.slice(0, LINES)).map((job) => <Run key={job.id} job={job} now={now} />)}</ul> : <p className="ws-none">{t.idle}</p>}{rest('busy', busy.length)}</section>
      <section className="ws-block"><h2>{t.team}</h2><ul className="ws-team" data-still={house.still || undefined}>{(all.team ? team : team.slice(0, LINES)).map((one) => <Mate key={one.id} one={one} mood={moods.get(one.id)!} deeds={deeds} jobs={jobs} now={now} />)}<li>{rest('team', team.length)}<AddAgent /></li></ul></section>
      {owner ? <p className="ws-agents-ways"><a className="ws-do ws-costs-link" data-quiet="" href={to('agents', 'costs')}>{t.costs}</a><a className="ws-do" data-quiet="" href={to('agents', 'may')}><ShieldCheck aria-hidden="true" />{t.may}</a><a className="ws-do" data-quiet="" href={to('agents', 'doors')}><KeyRound aria-hidden="true" />{t.doors}</a><button type="button" className="ws-do" data-quiet="" onClick={() => openLearn('owner')}>{t.lessons}</button></p> : null}
      <section className="ws-block"><h2>{t.done}</h2>{done.length ? <ul className="ws-rows ws-done">{done.map((job) => <li key={job.id}><a href={to('agents', job.id)}><AgentFace person={box.one('person', job.agent)} size={36} state={jobMood(job.state)} /><span><b>{job.title}</b><small>{job.lines.findLast((one) => one.by === job.agent)?.words.split('\n')[0]?.replace(/[*_`#]/g, '') ?? box.one('person', job.agent)?.name}</small></span>{job.state === 'stopped' ? <span className="ws-tag">{t.stopped}</span> : <Stood job={job} />}<small>{job.costUnknown ? (job.cost ? `${minor(job.cost, house.currency, true)} + ${t.costUnknown}` : t.costUnknown) : minor(job.cost, house.currency, true)}</small><time>{when(job.at)}</time></a></li>)}</ul> : <p className="ws-none">{t.quiet}</p>}</section>
      {did.length ? <section className="ws-block"><h2>{t.did}</h2><Deeds deeds={did.slice(0, 200)} face most={6} /></section> : null}
      {owner ? <ShopJobsPanel /> : null}
      {owner ? <Hidden /> : null}
    </div>
  )
}

/** One job that goes: whose it is, what it does this minute, for whom, and what it cost of what it may. One press opens it, another ends it. */
function Run({ job, now }: { job: Job; now: number }) {
  const box = useBox(), t = useT(), { currency } = useHouse(), agent = box.one('person', job.agent), step = job.steps.find((one) => one.state === 'now') ?? job.steps.find((one) => one.state !== 'done'), done = job.steps.filter((one) => one.state === 'done').length, past = Math.max(1, Math.round((now - (job.lines[0]?.at ?? job.at)) / 60_000)), sum = (n: number) => minor(n, currency, true), most = job.most ?? (job.state === 'running' && job.kept ? job.cost + job.kept : undefined)
  return <li data-state={job.state}><a href={to('agents', job.id)}><AgentFace person={agent} size={36} state={jobMood(job.state)} /><span><b>{job.title}</b><small>{agent?.name} {t.for.replace('{name}', box.one('person', job.by)?.name ?? '?')} · {job.state === 'waiting' ? t.waiting : job.state === 'asks' ? t.waitsYes : step?.words ?? t.stWorking}</small></span>{job.steps.length ? <i role="img" aria-label={`${done} ${t.of} ${job.steps.length}`}>{job.steps.map((one) => <i key={one.id} data-is={one.state} />)}</i> : <i />}<span className="ws-run-sum"><b>{job.costUnknown ? (job.cost ? `${sum(job.cost)} + ${t.costUnknown}` : t.costUnknown) : sum(job.cost)}</b>{most ? <small>{t.of} {sum(most)}</small> : null}</span><time>{past < 90 ? `${past} ${t.min}` : `${Math.round(past / 60)} ${t.hours}`}</time></a><button type="button" className="ws-run-stop" aria-label={`${t.stop}: ${job.title}`} title={t.stop} onClick={() => stop(box, job)}><Square aria-hidden="true" /></button></li>
}
function Mate({ one, mood, deeds, jobs, now }: { one: Person; mood: ReturnType<typeof moodOf>; deeds: Deed[]; jobs: Job[]; now: number }) {
  const box = useBox(), t = useT(), house = useHouse(), month = monthAt(box, now), purse = purseOf(box, one.id, month), spent = purse?.spent ?? (jobs.reduce((sum, job) => sum + (job.agent === one.id ? costIn(box, job, month) : 0), 0) + usesIn(box, one.id, month).reduce((sum, use) => sum + use.cents, 0)), unknown = purse?.costUnknown ?? hasUnknownCost(box, one.id, month), over = !!purse && (spent > purse.most || purse.left === 0), pct = (n: number) => (purse && purse.most > 0 ? Math.min(100, (n / purse.most) * 100) : n > 0 ? 100 : 0)
  const [label, tone]: [string, Tone] | [] = mood === 'stuck' ? [t.stStuck, 'crit'] : one.off ? [t.stOff, 'neutral'] : mood === 'asking' ? [t.stAsking, 'warn'] : mood === 'working' ? [t.stWorking, 'action'] : mood === 'thinking' ? [t.stThinking, 'neutral'] : []
  return <li data-off={one.off || undefined}><a href={to('agents', one.id)}><AgentFace person={one} size={40} state={mood} /><span><span className="ws-team-name"><b>{one.name}</b>{label ? <span className="ws-tag ws-team-state" style={tone === 'neutral' ? undefined : TONE[tone!]}>{label}</span> : null}</span><small>{one.role}</small><NowAt who={one.id} /></span></a><a href={to('agents', one.id)} tabIndex={-1} aria-label={one.name}><Hours deeds={deeds.filter((deed) => deed.by === one.id)} now={now} label={t.things} /></a><div data-over={over || undefined}><span><b>{unknown ? (spent > 0 ? `${minor(spent, house.currency, true)} + ${t.costUnknown}` : t.costUnknown) : minor(spent, house.currency, true)}</b><small>{purse ? `${t.of} ${minor(purse.most, house.currency, true)} ${spent > purse.most ? t.over : t.month}` : t.month}</small></span>{purse ? <i><i style={{ inlineSize: `${purse.most === 0 ? 100 : pct(spent)}%` }} />{purse.kept ? <i data-kept="" style={{ inlineSize: `${pct(purse.kept)}%` }} /> : null}</i> : null}</div></li>
}

function Give({ agents }: { agents: Person[] }) {
  const box = useBox(), t = useT(), said = useTerms(), { currency } = useHouse(), [text, setText] = useState(''), [who, setWho] = useState(agents[0]!.id), [most, setMost] = useState<number>(), [needs, setNeeds] = useState<Proof>(), agent = agents.find((one) => one.id === who) ?? agents[0]!
  const give = () => { if (!text.trim()) return; const job = giveJob(box, agent.id, text, undefined, { most, needs }); setText(''); go('agents', job.id) }
  return (
    <form className="ws-give" onSubmit={(event) => { event.preventDefault(); give() }}>
      <textarea rows={2} value={text} placeholder={t.how} aria-label={t.what} onChange={(event) => setText(event.target.value)} onKeyDown={(event) => send(event, give)} />
      <footer><Pop label={t.who} trigger={<button type="button" className="ws-give-who"><AgentFace person={agent} size={24} />{agent.name}<ChevronDown aria-hidden="true" /></button>}>{(close) => <PickList label={t.who} find={agents.length > 6} chosen={[agent.id]} items={agents.map((one) => ({ id: one.id, label: one.name, line: one.role, mark: <AgentFace person={one} size={24} /> }))} onPick={(id) => { setWho(id); close() }} />}</Pop>
        <Pop label={t.terms} trigger={<button type="button" className="ws-give-terms" aria-label={t.terms} data-on={most || needs ? '' : undefined}><SlidersHorizontal aria-hidden="true" /><span>{[most ? t.upTo.replace('{sum}', minor(most, currency, true)) : '', needs ? said[needs] : ''].filter(Boolean).join(' · ') || t.terms}</span></button>}>{(close) => <div className="ws-field-form"><label><small>{t.most}, {currency}</small><input type="number" min={0} step="any" inputMode="decimal" className="ws-box" placeholder="2" defaultValue={most ? major(most, currency) : ''} onChange={(event) => setMost(cents(event.target.value, currency) || undefined)} aria-label={t.most} /></label><small>{t.needs}</small><PickList label={t.needs} find={false} chosen={[needs ?? '']} items={[{ id: '', label: t.fits }, ...PROOFS.map((one) => ({ id: one, label: said[one] }))]} onPick={(id) => { setNeeds(PROOFS.find((one) => one === id)); close() }} /></div>}</Pop>
        <button type="submit" className="ws-send" disabled={!text.trim()} aria-label={t.give}><ArrowUp aria-hidden="true" /></button></footer>
    </form>
  )
}
/** `main`: the one thing to do on the page. */
function AddAgent({ main }: { main?: boolean }) {
  const box = useBox(), t = useT(), house = useHouse()
  return <Pop label={t.add} trigger={<button type="button" className={main ? 'ws-do' : 'ws-quiet'}><Plus aria-hidden="true" /><span>{t.add}</span></button>}>{(close) => <form className="ws-field-form" onSubmit={(event) => { event.preventDefault(); const form = new FormData(event.currentTarget), name = String(form.get('name') ?? '').trim(), rawBudget = String(form.get('budget') ?? '').trim(), most = rawBudget === '' ? undefined : cents(rawBudget, house.currency); if (!name) return; box.put('person', { id: newId(), name, role: String(form.get('role') ?? '').trim(), team: t.agents, email: '', access: 'member', agent: true, boss: box.me, budget: most, trust: { on: Date.now() } }); close() }}><input autoFocus required name="name" className="ws-box" placeholder={t.name} aria-label={t.name} /><input name="role" className="ws-box" placeholder={t.role} aria-label={t.role} /><label><small>{t.budget}, {house.currency}</small><input name="budget" type="number" min={0} step="any" inputMode="decimal" className="ws-box" placeholder="100" aria-label={t.budget} /></label><footer><Button size="sm" type="submit">{t.make}</Button></footer></form>}</Pop>
}
