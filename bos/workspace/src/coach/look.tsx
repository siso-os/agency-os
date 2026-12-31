// origin: siso build. One look at one piece of work: the work on the left, the lines on the right. 1 is yes, 2 is no, J and K go on. Finished, the same page says what came out and what comes of it.
import { useMemo, useState, type ReactNode } from 'react'
import { ArrowRight, Check, ChevronDown, ChevronLeft, ChevronRight, MapPin, Minus, Users, X } from 'lucide-react'
import { Button, Input, KeyHint, useToast } from '@siso-blocks/bos/ui'
import { Who } from '../agents/face.tsx'
import { useHouse, usePeople } from '../base/box.ts'
import { called } from '../base/called.ts'
import type { RubricLine, Score, ScoreLine } from '../base/model.ts'
import { NotHere, Nothing } from '../base/nothing.tsx'
import { Opened } from '../base/opened.tsx'
import { PickList, Pop } from '../base/pop.tsx'
import { go, to } from '../base/words.ts'
import { sayDay } from '../rota/say.ts'
import { agentLook, differ, idOf, isWhole, linesAt, looksAt, openLines, readKey, resultOf, standsOf, type On } from './score.ts'
import { askSecond, finishLook, giveFocus, setLine, startLook } from './acts.ts'
import { clockOf } from './film.ts'
import { ideaFor, lineOfFocus } from './focus.ts'
import { focusOf, mayLook } from './may.ts'
import { nextAfter, picksFor, seconds } from './pick.ts'
import { Theirs } from './read.tsx'
import { useCoach, useKeys, useTop } from './use-coach.ts'
import { Say, Work, type Pins } from './work.tsx'
import { isSays, lower, put, useT, type T } from './words.ts'

const DAY = { weekday: 'long', day: 'numeric', month: 'long' } as const
/** What a piece of work is called wherever it is named. */
export function useTitle() {
  const { box } = useCoach(), t = useT(), people = usePeople()
  return (on: On, who: string) => {
    const name = called(people.get(who)) || '…'
    if (on.of === 'thread') return put(t.withWho, { who: name, name: box.one('thread', on.id)?.who.name ?? t.aTalk })
    if (on.of === 'call') return put(t.callWith, { who: name, name: box.one('call', on.id)?.name || t.aTalk })
    if (on.of === 'practice') return put(t.practised, { who: name, name: box.one('practice', on.id)?.name ?? '…' })
    return put(t.live, { who: name, name: on.name ?? box.one('file', on.id)?.name ?? '…' })
  }
}
const pinsOf = (lines: RubricLine[], marks: Record<string, ScoreLine>): Pins => lines.flatMap((line, n) => { const mark = marks[line.id]; return mark?.at ? [{ n: n + 1, at: mark.at, words: mark.why?.trim() || line.words }] : [] })

export function LookPage({ id }: { id?: string }) {
  const { box, now, beat } = useCoach(), t = useT(), title = useTitle(), at = readKey(id), key = at ? id! : ''
  const picks = useMemo(() => picksFor(box, box.me, now), [box, now, beat]), looks = at ? looksAt(box, key) : []
  if (!at) return <Opened open={false} onClose={() => undefined} title="">{null}</Opened>
  const on: On = looks[0]?.on ?? { of: at.of, id: at.id }, own = at.who === box.me, here = on.of === 'seen' ? looks.length > 0 : !!box.one(on.of, on.id), stands = standsOf(box, looks), mine = looks.find((one) => one.judge === box.me), judges = !own && mayLook(box, box.me, at.who) && (mine ? !mine.done : !stands || !!stands.asks), place = picks.findIndex((one) => one.key === key), rest = picks.filter((one) => one.key !== key), next = nextAfter(picks, key), prev = rest.length ? picks[(place - 1 + picks.length) % picks.length] : undefined
  const open = here && (judges || !!stands || own), back = () => go('coach', own ? 'me' : undefined), turn = own || !rest.length ? null : <span className="co-turn">{place >= 0 ? <small className="co-num">{put(t.of, { n: place + 1, of: picks.length })}</small> : null}<button type="button" className="co-press" aria-label="K" disabled={!prev || prev.key === key} onClick={() => prev && go('coach', prev.key)}><ChevronLeft aria-hidden="true" /></button><button type="button" className="co-press" aria-label={t.keysNext} disabled={!next} onClick={() => next && go('coach', next.key)}><ChevronRight aria-hidden="true" /></button></span>
  const onward = next ? () => go('coach', next.key) : undefined, backward = prev && prev.key !== key ? () => go('coach', prev.key) : undefined
  return <Opened open wide onClose={back} title={open ? title(on, at.who) : t.gone} aside={open ? turn : null}>
    {!open ? <NotHere bare title={t.gone} line={t.goneLine} onBack={back} backLabel={t.title} /> : judges ? <Judge key={key} on={on} who={at.who} mine={mine} onward={onward} backward={backward} /> : <Found key={key} id={key} on={on} who={at.who} score={stands} looks={looks} onward={onward} backward={backward} />}
  </Opened>
}

/** Somebody looks. Every press is kept, so leaving in the middle loses nothing. */
function Judge({ on, who, mine, onward, backward }: { on: On; who: string; mine?: Score; onward?: () => void; backward?: () => void }) {
  const { box } = useCoach(), t = useT(), people = usePeople(), { toast } = useToast(), [chosen, setChosen] = useState<string>(), [begun] = useState(() => Date.now()), rubrics = box.all('rubric').filter((one) => !one.off)
  const rubric = box.one('rubric', mine?.rubric ?? chosen), base = mine ?? startLook(box, on, who, rubric), score = base && { ...base, at: mine ? base.at : begun }
  const lines = useMemo(() => (score ? linesAt(box.one('rubric', score.rubric), score.version) : []), [box, score?.rubric, score?.version])
  const [now, setNow] = useState(0), [aim, setAim] = useState<string>()
  if (!score) return <Nothing scene="reading-room" title={t.noGood} line={t.noGoodLine}><Button onClick={() => go('coach', 'good')}>{t.toGood}</Button></Nothing>
  const marks = score.lines, open = openLines(lines, marks), whole = isWhole(lines, marks), blind = score.how === 'twice', agent = blind ? undefined : agentLook(box, `${on.of}.${on.id}.${who}`), used = agent && agent.rubric === score.rubric && agent.version === score.version ? agent : undefined, them = called(people.get(agent?.judge ?? '')) || '…'
  const from = (n: number, after = marks) => { const k = lines.findIndex((one, i) => i > n && !after[one.id]); return k >= 0 ? k : lines.findIndex((one) => !after[one.id]) }
  const say = (n: number, ok: boolean | undefined) => {
    const line = lines[n]; if (!line) return
    const thought = used?.lines[line.id], part: ScoreLine = ok === false ? { ok, why: marks[line.id]?.why ?? (thought?.ok === false ? thought.why : undefined) ?? line.miss, ...(marks[line.id]?.at ? { at: marks[line.id]!.at } : thought?.ok === false && thought.at ? { at: thought.at } : {}) } : ok ? { ok } : {}
    setLine(box, score, line.id, part); setAim(ok === false && !part.at && on.of !== 'call' && on.of !== 'seen' ? line.id : undefined)
    const next = from(n, { ...marks, [line.id]: part }); setNow(next < 0 ? n : next)
  }
  const put_ = (line: RubricLine, part: Partial<ScoreLine>) => { const { at: _at, ...rest } = marks[line.id] ?? {}; setLine(box, score, line.id, { ...rest, ...('at' in part ? {} : _at ? { at: _at } : {}), ...part }) }
  const onPlace = (at: string) => { const line = lines.find((one) => one.id === aim) ?? (marks[lines[now]?.id ?? '']?.ok === false ? lines[now] : undefined) ?? lines.findLast((one) => marks[one.id]?.ok === false); if (line) { put_(line, { at }); setAim(undefined) } }
  const finish = () => { if (!finishLook(box, box.one('score', score.id) ?? score)) toast({ type: 'error', title: open.length ? t.needWhy : t.skip }) }
  useKeys({ 1: () => say(now, true), 2: () => say(now, false), 0: () => say(now, undefined), ArrowDown: () => setNow(Math.min(lines.length - 1, now + 1)), ArrowUp: () => setNow(Math.max(0, now - 1)), j: onward, k: backward, Enter: whole ? finish : undefined })
  const film = on.of === 'file' || (on.of === 'practice' && box.one('practice', on.id)?.how === 'film'), missed = lines.some((one) => marks[one.id]?.ok === false), waits = lines.find((one) => one.id === aim)
  return <div className="co-look">
    <section className="co-left"><Work on={on} who={who} pins={pinsOf(lines, marks)} aims={!!aim} onPlace={missed ? onPlace : undefined} /></section>
    <section className="co-right">
      {rubrics.length > 1 && !mine ? <Pop label={t.asWhat} trigger={<button type="button" className="co-as"><span>{t.asWhat}</span> <b>{box.one('rubric', score.rubric)?.name}</b><ChevronDown aria-hidden="true" /></button>}>{(close) => <PickList label={t.asWhat} find={rubrics.length > 6} chosen={[score.rubric]} items={rubrics.map((one) => ({ id: one.id, label: one.name, line: put(t.lines, { n: one.lines.length }) }))} onPick={(one) => { setChosen(one); setNow(0); close() }} />}</Pop> : <p className="co-as"><b>{box.one('rubric', score.rubric)?.name}</b></p>}
      {blind ? <p className="co-soft">{t.blind}</p> : null}
      <ol className="co-lines">{lines.map((line, n) => {
        const mark = marks[line.id], thought = used?.lines[line.id], ok = mark?.ok
        return <li key={line.id} data-line={line.id} data-now={n === now || undefined} onFocusCapture={() => setNow(n)}>
          <div className="co-ask"><i className="co-n" data-ok={mark ? (ok === undefined ? 'skip' : ok) : undefined}>{ok ? <Check aria-hidden="true" /> : n + 1}</i><span><b>{line.words}</b>{line.fails ? <small>{t.failsAll}</small> : null}{thought && !mark ? <small data-unsure={thought.unsure || undefined}>{put(thought.unsure ? t.agentMaybe : thought.ok === false ? t.agentNo : t.agentYes, { who: them })}</small> : null}</span>
            <span className="co-yes" role="group" aria-label={line.words}><button type="button" aria-label={t.yes} title={t.yes} aria-pressed={ok === true} data-yes="" onClick={() => say(n, true)}><Check aria-hidden="true" /></button><button type="button" aria-label={t.no} title={t.no} aria-pressed={ok === false} data-no="" onClick={() => say(n, false)}><X aria-hidden="true" /></button><button type="button" aria-label={t.skip} title={t.skip} aria-pressed={!!mark && ok === undefined} onClick={() => say(n, undefined)}><Minus aria-hidden="true" /></button></span></div>
          {ok === false ? <div className="co-why"><Input key={`${line.id}${mark!.why === undefined}`} aria-label={t.whyNot} placeholder={t.whyNot} defaultValue={mark!.why ?? ''} maxLength={300} onBlur={(event) => { if (event.target.value !== mark!.why) put_(line, { why: event.target.value }) }} />
            {mark!.at ? <span className="co-placed"><button type="button" className="co-place" onClick={() => document.getElementById(`co-at-${mark!.at}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' })}><MapPin aria-hidden="true" />{film ? clockOf(Number(mark!.at)) : t.place}</button><button type="button" className="co-press" aria-label={t.noPlace} title={t.noPlace} onClick={() => put_(line, { at: undefined })}><X aria-hidden="true" /></button></span> : waits?.id === line.id ? <small className="co-aim">{film ? t.whereFilm : t.whereIt}</small> : null}</div> : null}
        </li>
      })}</ol>
      <footer className="co-foot"><Button size="lg" disabled={!whole} onClick={finish}><Check aria-hidden="true" />{t.done}</Button>{open.length ? <small>{open.length === 1 ? t.leftOne : put(t.left, { n: open.length })}</small> : null}<span className="co-keys"><KeyHint keys={['1']} />{t.keysYes}<KeyHint keys={['2']} />{t.keysNo}<KeyHint keys={['J']} />{t.keysNext}</span></footer>
    </section>
  </div>
}

/** What came out, for whoever it is about and for whoever leads them. */
function Found({ id, on, who, score, looks, onward, backward }: { id: string; on: On; who: string; score?: Score; looks: Score[]; onward?: () => void; backward?: () => void }) {
  const { box } = useCoach(), t = useT(), [shown, setShown] = useState<string>(), own = who === box.me, lines = score ? linesAt(box.one('rubric', score.rubric), score.version) : [], pins = score ? pinsOf(lines, score.lines) : []
  useKeys({ j: onward, k: backward }); const top = useTop()
  const show = (at: string) => { setShown(at); document.getElementById(`co-at-${at}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }) }
  return <div className="co-look" ref={top}>
    <section className="co-left"><Work on={on} who={who} pins={pins} shown={shown} /></section>
    <section className="co-right">{score ? <><Outcome score={score} lines={lines} t={t} /><Theirs score={score} lines={lines} own={own} onPlace={show} />{own ? null : <After id={id} score={score} looks={looks} onward={onward} />}</> : <div className="co-out"><h2>{t.waits}</h2></div>}</section>
  </div>
}
function Outcome({ score, lines, t }: { score: Score; lines: RubricLine[]; t: T }) {
  const people = usePeople(), it = resultOf(lines, score.lines)
  return <header className="co-out"><h2>{isSays(t, it.is)}</h2><p><span className="co-num">{put(t.rightOf, { n: it.right, of: it.of })}</span>. {put(t.byWho, { who: called(people.get(score.judge)) || '…' })}{score.how === 'again' ? `. ${t.stands}` : ''}</p>{it.failed ? <p>{put(t.failedBy, { line: it.failed.words })}</p> : null}</header>
}

/** For a lead: the one thing to give, and another pair of eyes. */
function After({ id, score, looks, onward }: { id: string; score: Score; looks: Score[]; onward?: () => void }) {
  const { box, now } = useCoach(), t = useT(), { lang } = useHouse(), people = usePeople(), { toast } = useToast(), name = called(people.get(score.who)) || '…', idea = ideaFor(box, score.who, now, score), focus = focusOf(box, score.who), line = focus && lineOfFocus(box, focus), lesson = idea?.lesson ? box.one('doc', idea.lesson) : undefined, others = seconds(box, id, box.me), twin = looks.find((one) => one.how === 'twice'), apart = twin?.done ? differ(score, twin) : [], rubric = box.one('rubric', score.rubric)
  const go_ = onward ? <Button variant={idea ? 'ghost' : 'default'} onClick={onward}>{t.keysNext}<ArrowRight aria-hidden="true" /></Button> : null
  const row = (children: ReactNode) => <p className="co-one">{children}</p>
  return <>
    {idea ? <section className="co-give"><h3>{t.oneThing}</h3><p className="co-soft">{put(t.oneThingLine, { who: name })}</p>
      <Say key={idea.line} label={box.one('rubric', idea.rubric)!.lines.find((one) => one.id === idea.line)!.words} hint={t.whyNot} value={idea.words} does={put(t.give, { who: name })} onSay={(words) => { giveFocus(box, { ...idea, words }); toast({ type: 'success', title: put(t.given, { who: name }), action: { label: t.undo, onClick: () => { box.undo() } } }) }} />
      <p className="co-soft">{put(t.lookBack, { day: sayDay(idea.until, DAY, lang) })}{lesson ? <>. {t.lesson}: <a href={to('docs', lesson.id)}>{lesson.title}</a></> : null}</p></section>
      : focus && line ? row(put(t.already, { who: name, line: lower(line.words) })) : null}
    {twin ? <section className="co-twin"><h3>{twin.done ? (apart.length ? (apart.length === 1 ? t.differOne : put(t.differMany, { n: apart.length })) : t.sameAll) : put(t.secondAsked, { who: called(people.get(twin.judge)) || '…' })}</h3>
      {apart.length ? <><p className="co-soft">{put(t.unclear, { who: name })}</p><ul>{apart.map((one) => { const it = rubric?.lines.find((each) => each.id === one); return <li key={one}><b>{it?.words}</b>{[score, twin].map((each) => <small key={each.id}>{put(t.says, { who: called(people.get(each.judge)) || '…', what: each.lines[one]?.ok ? lower(t.yes) : `${lower(t.no)}. ${each.lines[one]?.why ?? ''}` })}</small>)}</li> })}</ul><Button variant="secondary" size="sm" onClick={() => go('coach', 'good', score.rubric)}>{t.makeClear}</Button></> : null}</section>
      : null}
    <footer className="co-foot">{go_}{!twin && others.length && score.how !== 'again' ? <Pop label={t.second} trigger={<Button variant="ghost"><Users aria-hidden="true" />{t.second}</Button>}>{(close) => <><p className="co-pop">{t.secondLine}</p><PickList label={t.second} find={others.length > 6} items={others.map((one) => ({ id: one.id, label: one.name, line: one.role, mark: <Who person={one} size={24} /> }))} onPick={(one) => { askSecond(box, score, one); close() }} /></>}</Pop> : null}</footer>
  </>
}
/** Has this person begun it already? */
export const begunBy = (scores: Score[], key: string, me: string) => scores.some((one) => one.id === idOf(key, me) && !one.done)
