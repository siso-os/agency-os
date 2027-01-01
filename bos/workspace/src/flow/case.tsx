// origin: a partner's page of one case, its logic taken over and drawn in our hand. Where it stands and what is asked of whoever looks, on the left with
// every step before and after it; what happened, and who did it, on the right.
import { useState, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, Check, CircleX, Ellipsis, Hand, Undo2, X } from 'lucide-react'
import { Button, DateBox, useToast } from '@siso-blocks/bos/ui'
import { useNow } from '@siso-blocks/bos'
import { same } from '../base/merge.ts'
import { Line } from '../checks/round.tsx'
import '../checks/checks.css'
import { useBox, useHouse, useMe, useOne, usePeople } from '../base/box.ts'
import type { Answer, Case, CaseDeed, Step } from '../base/model.ts'
import { NotHere } from '../base/nothing.tsx'
import { EditName, Faces, Head } from '../base/parts.tsx'
import { Pop } from '../base/pop.tsx'
import { clock, to, when } from '../base/words.ts'
import { Who } from '../agents/face.tsx'
import { hrefOf, nameOf, rowName } from '../base/links.ts'
import { Hatches } from '../hatch/from.tsx'
import { HandTo } from '../people/hand.tsx'
import { isAbove, isOwner } from '../base/line.ts'
import { fill as fillIn } from '../profit/say.ts'
import { act, fill, finish, sayAnswer, take } from './acts.ts'
import { byWhen, inWhen } from './flow.tsx'
import { formOf, isLate, mayFill, missing, peopleFor, stagesOf, standOf, waitsFor, whoseMove, type Turn, type Wrong } from './run.ts'
import { longSays, useT, whoSays, type Said } from './say.ts'
import { called } from '../base/called.ts'

const wrongSays = (t: Said, wrong: Wrong) => (wrong === 'theirs' || wrong === 'agent' ? t.theirs : wrong === 'taken' || wrong === 'gone' || wrong === 'over' ? t.taken : wrong === 'own' ? t.ownYes : t.wrong)
/** What was answered, on one line. */
const answerSays = (step: Step, answer: Answer | undefined): ReactNode => (step.ask === 'photo' && typeof answer?.value === 'string' ? <img src={answer.value} alt={step.words} /> : step.ask === 'tick' || !answer ? null : sayAnswer(step, answer))

export default function CasePage({ id }: { id: string }) {
  const box = useBox(), t = useT(), me = useMe(), people = usePeople(), one = useOne('case', id), flow = useOne('flow', one?.flow), now = useNow(30_000), { toast } = useToast()
  if (!one) return <NotHere title={t.gone} back={['flow']} backLabel={t.title} />
  const stand = standOf(one), tell = (wrong: Wrong | undefined) => { if (wrong) toast({ type: 'info', title: wrongSays(t, wrong) }) }, may = one.by === me.id || isOwner(me), ended = stand.ended
  return (
    <div className="ws-sheet fl-page" data-one="">
      <Head title={t.title} />
      <header className="fl-head">
        <a data-up="" className="ws-quiet" href={to('flow')}><ArrowLeft aria-hidden="true" />{t.title}</a>
        <div><h1><EditName value={one.name} label={t.about} placeholder={t.about} readOnly={!may} onChange={(name) => { if (name.trim()) box.patch('case', id, { name: name.trim() }) }} /></h1>
          {stand.state === 'on' && may ? <Pop label={t.more} align="end" trigger={<button type="button" className="ws-tool" aria-label={t.more}><Ellipsis aria-hidden="true" /></button>}>{(close) => <WhyForm words={t.stopWhy} yes={t.stop} icon={<CircleX aria-hidden="true" />} onSay={(why) => { if (!window.confirm(t.confirmDecision)) return; close(); tell(act(box, id, { did: 'stop', why }, t.wasStopped)) }} />}</Pop> : null}</div>
        <p>{flow ? <a href={to('flow', 'way', flow.id)}>{flow.name}</a> : null}{flow && !same(flow.steps,one.steps) ? <small className="ws-pill">{t.earlier}</small> : null} · {t.begunBy} {people.get(one.by)?.name} · {inWhen(one.made, when(one.made))}{one.on ? <> · {t.about2} <a href={hrefOf(box, one.on)}>{one.on.of === 'order' ? box.one('order', one.on.id)?.number : nameOf(box)(one.on.of, one.on.id)}</a></> : null}</p>
      </header>
      <div className="fl-split">
        <ol className="fl-steps">
          {stagesOf(one.steps).flatMap((stage, n) => stage.map((step) => {
            const turn = stand.open.find((each) => each.step.id === step.id), given = stand.given[step.id], last = one.trail.findLast((deed) => deed.step === step.id && (deed.did === 'done' || deed.did === 'yes')), was = !turn && (n < stand.stage || stand.state === 'done' || (n === stand.stage && !!last))
            return <li key={step.id} data-is={turn ? (isLate(turn, now) ? 'late' : 'now') : was ? 'done' : undefined} aria-current={turn ? 'step' : undefined}>
              <i aria-hidden="true">{was ? <Check /> : n + 1}</i>
              <div><header><h2>{step.words}</h2>{was && last ? <span className="fl-by"><Who person={people.get(last.by)} size={24} />{called(people.get(last.by), box.one('house', 'house')?.lang)}, {inWhen(last.at)}</span> : turn ? null : <span className="fl-by">{whoSays(box, t, step.who)}{step.hours ? ` · ${longSays(step.hours, box.one('house', 'house')!.lang)}` : ''}</span>}</header>
                {step.help && turn ? <p>{step.help}</p> : null}
                {turn ? <Open one={one} turn={turn} now={now} tell={tell} /> : was && given ? <Given fill={step.fill} answers={given.answers} /> : null}</div>
            </li>
          }))}
          {ended ? <li data-is={stand.state} className="fl-end"><i aria-hidden="true">{stand.state === 'done' ? <Check /> : <CircleX />}</i><div><header><h2>{stand.state === 'done' ? t.doneAll : t.offAll}</h2><span className="fl-by">{byWhen(ended.at)}</span></header>{ended.why ? <p>{ended.why}</p> : null}</div></li> : null}
        </ol>
        <aside><h2>{t.happened}</h2><ul className="fl-trail">{[...one.trail].reverse().map((deed) => <Deed key={deed.id} one={one} deed={deed} />)}<li><Who person={people.get(one.by)} size={26} /><span><b>{called(people.get(one.by), box.one('house', 'house')?.lang)}</b> {t.began}<time dateTime={new Date(one.made).toISOString()}>{when(one.made)}</time></span></li></ul><Hatches on={{ of: 'case', id }} name={one.name} {...(one.on?.of === 'row' && box.one('row', one.on.id) ? { who: rowName(box, one.on.id) } : {})} /></aside>
      </div>
    </div>
  )
}
function Deed({ one, deed }: { one: Case; deed: CaseDeed }) {
  const box = useBox(), t = useT(), people = usePeople(), step = one.steps.find((each) => each.id === deed.step)?.words, from = called(people.get(deed.from ?? ''), box.one('house', 'house')?.lang), first = called(people.get(deed.by), box.one('house', 'house')?.lang)
  const says = { late: deed.to ? fillIn(t.passed, { who:people.get(deed.to)?.name ?? '…' }) : t.reminder, take: t.took, over: from ? `${t.tookOver} ${from}:` : t.took, free: t.gave, hand: fillIn(t.passed, { who: called(people.get(deed.to ?? ''), box.one('house', 'house')?.lang) ?? '…' }), done: t.did, yes: t.saidYes, no: t.saidNo, stop: t.stopped }[deed.did]
  return <li data-did={deed.did}><Who person={people.get(deed.by)} size={26} /><span><b>{deed.did === 'late' ? t.automatic : first}</b> {says}{step ? <> <em>{step}</em></> : null}{deed.why ? <q>{deed.why}</q> : null}<time dateTime={new Date(deed.at).toISOString()}>{when(deed.at)}{/:/.test(when(deed.at)) ? '' : ` ${clock(deed.at)}`}</time></span></li>
}
function Given({ fill, answers }: { fill: Step[]; answers: Record<string, Answer> }) {
  const some = fill.filter((step) => step.ask !== 'tick' && answers[step.id] !== undefined)
  return some.length ? <dl className="fl-given">{some.map((step) => <div key={step.id}><dt>{step.words}</dt><dd>{answerSays(step, answers[step.id])}</dd></div>)}</dl> : null
}
/** The step that is open: for whoever may do it with its form and its button, for the others who has it and until when. */
function Open({ one, turn, now, tell }: { one: Case; turn: Turn; now: number; tell: (wrong: Wrong | undefined) => void }) {
  const box = useBox(), t = useT(), me = useMe(), people = usePeople(), { lang } = useHouse(), [saying, setSaying] = useState(false), waits = waitsFor(box, one, turn), mine = waits.includes(me.id), answers = formOf(one, turn), left = missing(turn.step, answers), may = mayFill(box, one, turn, me), back = turn.back
  const done = lang === 'vi' ? 'đã xong' : 'is finished', over = !!turn.holds && turn.holds !== me.id && !turn.step.yes && (isOwner(me) || peopleFor(box, one, turn.step).includes(me.id) || isAbove(box, me.id, turn.holds))
  // Somebody always has the next move, also when anybody may take the step.
  const move = !turn.step.yes && !turn.holds && waits.length > 1 ? whoseMove(box, one, turn) : undefined, passes = !turn.step.yes && (may || over) ? <Pop label={t.hand} align="end" trigger={<Button type="button" variant="outline"><ArrowRight aria-hidden="true" />{t.hand}</Button>}>{(close) => <HandTo label={t.hand} not={turn.holds ? [turn.holds] : []} why onGive={(to_, why) => { close(); tell(act(box, one.id, { did: 'hand', step: turn.step.id, to: to_, ...(turn.holds ? { from: turn.holds } : {}), why }, t.handed, t.handedOn)) }} />}</Pop> : null
  const due = turn.due === undefined ? null : <time data-late={isLate(turn, now) || undefined} dateTime={new Date(turn.due).toISOString()}>{isLate(turn, now) ? t.overdue : t.due} {inWhen(turn.due)}</time>
  return (
    <div className="fl-open">
      <p className="fl-who">{waits.length < 5 ? <Faces ids={waits} size={26} names={waits.length === 1} /> : <span>{t.anyone}</span>}{turn.holds ? <span>{t.holds}</span> : move ? <span>{fillIn(t.move, { who: move === me.id ? me.name : people.get(move)?.name ?? '…' })}, {t.waitsTake}</span> : null}{due}</p>
      {back ? <blockquote><b>{called(people.get(back.by), box.one('house', 'house')?.lang)} {t.sentBack}</b>{back.why}</blockquote> : null}
      {turn.step.yes ? <>
        {one.by === me.id || turn.asked === me.id || !mine && !(isOwner(me) && turn.asked !== me.id) ? (turn.asked === me.id ? <p className="fl-quiet">{t.ownYes}</p> : null)
          : saying ? <WhyForm words={t.noWhy} yes={t.sendNo} icon={<X aria-hidden="true" />} onBack={() => setSaying(false)} onSay={(why) => { if (!window.confirm(t.confirmDecision)) return; setSaying(false); tell(act(box, one.id, { did: 'no', attempt:turn.n, stage:turn.stage, step: turn.step.id, why }, t.wasStopped)) }} />
            : <footer><Button onClick={() => window.confirm(t.confirmDecision) && tell(act(box, one.id, { did: 'yes', attempt:turn.n, stage:turn.stage, step: turn.step.id }, done))}><Check aria-hidden="true" />{t.yes}</Button><Button variant="outline" onClick={() => setSaying(true)}><X aria-hidden="true" />{t.no}</Button></footer>}
      </> : <>
        {turn.step.fill.length ? <div className="ws-round fl-form"><ol>{turn.step.fill.map((step) => step.format === 'date' ? <li key={step.id}><label>{step.words} <DateBox disabled={!may} value={String(answers[step.id]?.value ?? '')} onChange={e=>fill(box,one.id,turn,step.id,e.target.value)} /></label></li> : <Line key={step.id} fixed={!may} step={step} answer={answers[step.id]} onSay={(value, note) => fill(box, one.id, turn, step.id, value, note)} />)}</ol></div> : null}
        {may ? <footer>{left.length && Object.keys(answers).length ? <small>{t.empty} {left.map((step) => step.words).join(', ')}</small> : null}<Button disabled={left.length > 0} onClick={() => tell(finish(box, one.id, turn, done))}><Check aria-hidden="true" />{t.finish}</Button>{turn.holds ? (turn.holds === me.id ? <Button variant="outline" onClick={() => tell(act(box, one.id, { did: 'free', step: turn.step.id }))}><Undo2 aria-hidden="true" />{t.free}</Button> : null) : <Button variant="outline" onClick={() => tell(take(box, one.id, turn.step.id))}><Hand aria-hidden="true" />{t.take}</Button>}{passes}</footer>
          : over ? <footer><Pop label={t.over} trigger={<Button type="button" variant="outline"><Hand aria-hidden="true" />{t.over}</Button>}>{(close) => <WhyForm words={t.overWhy} yes={t.over} icon={<Hand aria-hidden="true" />} onSay={(why) => { close(); tell(act(box, one.id, { did: 'over', step: turn.step.id, from: turn.holds, why }, t.tookYours)) }} />}</Pop>{passes}</footer> : null}
      </>}
    </div>
  )
}
/** One line of why, and the button that says it. */
export function WhyForm({ words, yes, icon, onSay, onBack }: { words: string; yes: string; icon: ReactNode; onSay: (why: string) => void; onBack?: () => void }) {
  const t = useT(), [why, setWhy] = useState('')
  return <form className="fl-why" onSubmit={(event) => { event.preventDefault(); if (why.trim()) onSay(why.trim()) }}><textarea className="ws-box" rows={2} autoFocus aria-label={words} placeholder={words} value={why} onChange={(event) => setWhy(event.target.value)} /><div><Button type="submit" disabled={!why.trim()}>{icon}{yes}</Button>{onBack ? <Button type="button" variant="ghost" onClick={onBack}>{t.back}</Button> : null}</div></form>
}
