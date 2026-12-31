// origin: siso build. The first days of somebody new on one page: how far it is, what is next and whose move that is, every step with who did it, what they
// filled in, what they may see, and what became of the invitation. The one who is new sees the same list, with their own part to fill in.
import { useState } from 'react'
import { ArrowLeft, Check, Lock, RotateCcw, ShieldAlert } from 'lucide-react'
import { Button, DateBox, useToast } from '@siso-blocks/bos/ui'
import { useNow } from '@siso-blocks/bos'
import { Who } from '../agents/face.tsx'
import { useAll, useBox, useHouse, useOne, usePeople } from '../base/box.ts'
import { Do } from '../base/do.tsx'
import { Glyph } from '../base/glyph.tsx'
import { Top } from '../base/list.tsx'
import type { Person, Stay } from '../base/model.ts'
import { Nothing } from '../base/nothing.tsx'
import { Head } from '../base/parts.tsx'
import { PickList, Pop } from '../base/pop.tsx'
import { to } from '../base/words.ts'
import { pays } from '../pay/run.ts'
import { fill } from '../profit/say.ts'
import { useToday } from '../profit/use.ts'
import { mayGive } from '../roles/api.ts'
import { dayKey, dayWords } from '../fields/api.ts'
import { linkState } from './asking.ts'
import { InviteLink } from './invite.tsx'
import { useJoins } from './joins.ts'
import { isOwner } from '../base/line.ts'
import { NextPress, Reopen, nextSays, stepSays, tickStep } from './next.tsx'
import { deedNow, isFilled, nextOf, standOf, waitsFor, type Stood } from './stay.ts'
import { runs, wrongTick } from './stay-may.ts'
import { opensWhat, stepsFor } from './ways-in.ts'
import { firstName } from './who.tsx'
import { farOf } from '../ways/course.ts'
import './joins.css'

export default function Start({ person }: { person: Person }) {
  const box = useBox(), t = useJoins(), house = useHouse(), stay = useAll('stay').find((one) => one.id === person.id), boss = runs(box, box.me, person.id), mine = box.me === person.id, back = <a data-up="" className="ws-quiet jn-up" href={to('people', person.id)}><ArrowLeft aria-hidden="true" />{person.name}</a>
  if (stay?.steps.length && (boss || mine)) return <Days person={person} stay={stay} boss={boss} mine={mine} back={back} />
  const begin = () => { const now = Date.now(), more = { steps: stepsFor(house), at: now }; if (stay) box.patch('stay', person.id, more); else box.put('stay', { id: person.id, trail: [], by: box.me, ...more }) }
  return <div className="ws-sheet jn-page">{back}<Nothing scene={boss ? 'moving-in' : 'road-map'} title={t.first} line={boss ? t.beginLine : t.notYours}>{boss && !person.left ? <Do icon={<Check aria-hidden="true" />} label={t.begin} onClick={begin} /> : null}</Nothing></div>
}
function Days({ person, stay, boss, mine, back }: { person: Person; stay: Stay; boss: boolean; mine: boolean; back: React.ReactNode }) {
  const box = useBox(), t = useJoins(), people = usePeople(), today = useToday(); useAll('letter'); useAll('terms'); useAll('shift')
  const all = standOf(stay), done = all.filter((one) => one.is === 'done').length, next = nextOf(box, stay, box.me), name = (id: string) => firstName(people.get(id)), whose = next ? waitsFor(box, stay, next.step) : [], first = stay.first
  const parts = [{ id: 'saw', sum: all.filter((one) => one.done?.did === 'saw').length, tone: 'ok' as const }, { id: 'said', sum: all.filter((one) => one.done?.did === 'done').length, tone: 'info' as const }, { id: 'left', sum: all.length - done, tone: 'neutral' as const }]
  return (
    <div className="ws-sheet jn-page">
      {back}
      <Head title={mine ? t.yours : `${t.first}, ${firstName(person)}`} line={first ? fill(first > today ? t.starts : t.started, { d: dayWords(first, true) }) : t.noDay}>{next ? <NextPress key={next.step.id} stay={stay} person={person} at={next} big /> : null}</Head>
      <Top figure={fill(t.done, { n: done, m: all.length })} says={next ? <>{t.next}: <b>{stepSays(t, next.step)}</b></> : t.all} line={next ? <span className="jn-whose">{whose.slice(0, 2).map((id) => <Who key={id} person={people.get(id)} size={26} />)}{nextSays(t, box.me, whose, name)}</span> : null}><div className="jn-bar" aria-hidden="true">{parts.filter((one) => one.sum).map((one) => <i key={one.id} data-is={one.id} style={{ flexGrow: one.sum }} />)}</div></Top>
      <ol className="jn-steps">{all.map((one) => <Line key={one.step.id} at={one} stay={stay} person={person} boss={boss} quiet={one.step.id === next?.step.id} />)}</ol>
      <Form stay={stay} mine={mine} person={person} />
      <div className="jn-side">
        <Sees person={person} mine={mine} />
        {boss && !mine ? <Invitation person={person} stay={stay} /> : null}
        {boss ? <section><h2>{t.day}</h2><p><DateBox className="ws-box" aria-label={t.day} value={first ?? ''} onChange={(event) => { const day = event.target.value; if (day) box.together(() => { box.patch('stay', stay.id, { first: day, at: Date.now() }); if (isOwner(box.one('person', box.me))) box.patch('person', person.id, { since: day }) }) }} /></p></section> : null}
      </div>
    </div>
  )
}
/** Seen by the system is a filled tick; said by a person is an open one, with their name. */
function Line({ at, stay, person, boss, quiet }: { at: Stood; stay: Stay; person: Person; boss: boolean; /** Its press stands at the head of the page. */ quiet: boolean }) {
  const box = useBox(), t = useJoins(), people = usePeople(), { step, is, done, back, held } = at, letter = useOne('letter', step.paper?.letter), course = useOne('doc', step.course), far = course ? farOf(box, person.id, course) : undefined, name = (id: string) => firstName(people.get(id)), day = (when: number) => dayWords(dayKey(when)), can = is === 'next' && !(step.sees === 'form' && box.me === person.id) && !wrongTick(box, stay, deedNow(step.id, 'done', box.me), box.me)
  const says = done ? fill(done.did === 'saw' ? t.seen : done.by === box.me ? t.saidMine : t.said, { who: name(done.by), d: day(done.at) }) : held.length ? fill(t.held, { step: held[0]!.paper?.title ?? held[0]!.words })   : far ? `${fill(t.done, { n: far.n, m: far.of })} · ${nextSays(t, box.me, waitsFor(box, stay, step), name)}` : letter ? fill(letter.opened ? t.opened : t.sent, { d: day(letter.opened?.last ?? letter.at) }) : nextSays(t, box.me, waitsFor(box, stay, step), name)
  const mark = done ? <Check aria-hidden="true" /> : is === 'held' ? <Lock aria-hidden="true" /> : null
  return (
    <li data-is={done ? done.did : is}>
      {can ? <button type="button" className="jn-mark" aria-label={fill(t.tickIt, { step: step.words })} title={t.tick} onClick={() => tickStep(box, stay.id, step.id)}><i /></button> : <span className="jn-mark"><i>{mark}</i></span>}
      <span><b>{stepSays(t, step)}</b><small>{says}</small>{back && !done ? <small data-back="">{fill(t.reopen, { who: name(back.by), why: back.why ?? '' })}</small> : null}</span>
      {done && boss ? <Reopen stay={stay} step={step}><button type="button" className="ws-quiet" aria-label={`${t.again}: ${step.words}`}><RotateCcw aria-hidden="true" /><span>{t.again}</span></button></Reopen> : is === 'next' && !quiet ? <NextPress stay={stay} person={person} at={at} /> : null}
    </li>
  )
}
function Form({ stay, mine, person }: { stay: Stay; mine: boolean; person: Person }) {
  const box = useBox(), t = useJoins(), { toast } = useToast(), fields = stay.steps.filter((one) => standOf(stay).find((each) => each.step.id === one.id)?.is !== 'held').flatMap((one) => one.fill ?? []), [draft, setDraft] = useState<Record<string, string>>({}), read = pays(box, box.me)
  if (!fields.length || (!mine && !Object.keys(stay.answers ?? {}).length)) return null
  const value = (id: string) => draft[id] ?? String(stay.answers?.[id]?.value ?? '')
  if (!mine) return <section className="jn-told"><h2>{t.form}</h2><dl>{fields.map((one) => <div key={one.id}><dt>{one.words}</dt><dd>{one.hush && !read ? <small><Lock aria-hidden="true" />{fill(t.only, { who: firstName(person) })}</small> : isFilled(one, stay.answers?.[one.id]) ? String(stay.answers![one.id]!.value) : <small>{t.open}</small>}</dd></div>)}</dl></section>
  return (
    <form className="jn-form" onSubmit={(event) => {
      event.preventDefault(); const now = Date.now(), had = box.one('stay', stay.id)!.answers ?? {}, next = Object.fromEntries(Object.entries(draft).filter(([id, text]) => text.trim() !== String(had[id]?.value ?? '')).map(([id, text]) => [id, { value: text.trim(), by: box.me, at: now }]))
      if (Object.keys(next).length) { box.patch('stay', stay.id, { answers: { ...had, ...next }, at: now }); toast({ type: 'success', title: t.saved }) }
      setDraft({})
    }}>
      <h2>{t.formMine}</h2>
      {fields.map((one) => { const text = value(one.id), short = !!one.hush && !!text.trim() && !isFilled(one, { value: text, by: box.me, at: 0 }); return <label key={one.id}><span>{one.words}</span><input className="ws-box" autoComplete="off" inputMode={one.ask === 'number' ? 'decimal' : undefined} value={text} aria-invalid={short || undefined} onChange={(event) => setDraft({ ...draft, [one.id]: event.target.value })} /><small data-short={short || undefined}>{short ? t.account : one.help ?? ''}</small></label> })}
      <footer><Button type="submit" disabled={!Object.keys(draft).length}>{t.send}</Button></footer>
    </form>
  )
}
/** In a sentence what is open to them from the first day, and the press that changes it. */
export function Sees({ person, mine }: { person: Person; mine?: boolean }) {
  const box = useBox(), t = useJoins(), { lang } = useHouse(), roles = useAll('role'), now = useOne('person', person.id) ?? person, says = opensWhat(box, now, lang), can = !mine && roles.some((one) => mayGive(box, box.one('person', box.me)!, now, [one.id]))
  return <section className="jn-sees" data-open={says.open || undefined}><h2>{t.sees}</h2><p>{says.open ? <><ShieldAlert aria-hidden="true" />{t.everything}</> : says.words}</p>{can ? <Pop label={t.give} trigger={<button type="button" className="ws-do" data-quiet="">{t.give}</button>}><PickRole chosen={now.roles ?? []} onPick={(ids) => box.patch('person', person.id, { roles: ids.length ? ids : undefined })} only={(id) => mayGive(box, box.one('person', box.me)!, now, [id])} /></Pop> : null}</section>
}
export function PickRole({ chosen, onPick, only }: { chosen: string[]; onPick: (ids: string[]) => void; only?: (id: string) => boolean }) {
  const t = useJoins(), roles = [...useAll('role')].sort((a, z) => a.order - z.order).filter((one) => !only || only(one.id) || chosen.includes(one.id))
  return <PickList label={t.give} find={roles.length > 6} chosen={chosen} onPick={(id) => onPick(chosen.includes(id) ? chosen.filter((one) => one !== id) : [...chosen, id])} items={roles.map((one) => ({ id: one.id, label: one.name, mark: <Glyph icon={one.icon} size={18} /> }))} />
}
/** Sent, opened, used, run out or called back. */
export function Invitation({ person, stay }: { person: Person; stay: Stay }) {
  const box = useBox(), t = useJoins(), now = useNow(60_000), { link } = stay, is = linkState(link, now), owner = isOwner(box.one('person', box.me)), at = link ? (is === 'used' ? link.used : is === 'off' ? link.off : is === 'over' ? link.until : is === 'opened' ? link.opened : link.at) : undefined
  if (!box.source.invite && !link) return null
  return <section data-is={is}><h2>{t.invitation}</h2><p>{fill(t[`i_${is}`], { d: at ? dayWords(dayKey(at)) : '' })}{link && (is === 'sent' || is === 'opened') ? <small>{fill(t.till, { d: dayWords(dayKey(link.until)) })}</small> : null}</p>{owner && box.source.invite && is !== 'used' && is !== 'none' ? <footer><InviteLink person={person} trigger={<button type="button" className="ws-do" data-quiet="">{t.sendAgain}</button>} />{is === 'sent' || is === 'opened' ? <button type="button" className="ws-quiet" onClick={() => void box.source.uninvite?.(person.id)}>{t.callBack}</button> : null}</footer> : null}</section>
}
