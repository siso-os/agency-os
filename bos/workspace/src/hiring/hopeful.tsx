// origin: siso build. Somebody who applied: what they wrote and sent, what each of us thinks, the words between us, and the next step. Only whoever chooses sees this page.
import { useState, type ReactNode } from 'react'
import { ArrowRight, CalendarPlus, Mail, Phone, Star, Trash2, Undo2, X } from 'lucide-react'
import { Face } from '@siso-blocks/bos'
import { ConfirmDialog, MoreMenu } from '@siso-blocks/bos/desk'
import { Button, Field, Textarea, TimeBox, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse, useMe } from '../base/box.ts'
import { Fill } from '../base/fill.tsx'
import { isOwner } from '../base/line.ts'
import { fill } from '../base/money-say.ts'
import { DayFill, Keep, Says } from '../base/says.tsx'
import { go, promised, to, when } from '../base/words.ts'
import { dayAt, dayKey } from '../fields/values.ts'
import { Files } from '../talk/files.tsx'
import { addHopeful, endWith, hire, markOf, meet, sayYes, toStep, writeTo } from './acts.ts'
import type { Hopeful, LetterIs, Opening } from './kinds.ts'
import { beforeOf, goesOn, isGoing, nextStep, starsOf, stepOf } from './jobs.ts'
import { Letter } from './letter.tsx'
import { useHireT } from './words.ts'

type Doing = 'write' | 'no' | 'meet' | 'tell' | 'hire'
const HOW_LONG = [15, 30, 45, 60, 90, 120]

export function Applied({ one, opening, mails }: { one: Hopeful; opening: Opening; mails: boolean }) {
  const t = useHireT(), box = useBox(), house = useHouse(), me = useMe(), { toast } = useToast(), all = useAll('hopeful'), going = isGoing(one), next = nextStep(opening, one), at = opening.steps.indexOf(stepOf(opening, one)), day = box.one('day', one.day), before = beforeOf(all, one), goes = goesOn(house, one), owner = isOwner(me)
  const [doing, setDoing] = useState<Doing>(), [sure, setSure] = useState(false)
  const undo = { action: { label: t.back, onClick: () => { box.undo() } } }
  const step = (id: string, name: string) => { toStep(box, opening, one, id); toast({ type: 'success', title: fill(t.movedTo, { name: one.name, step: name }), ...undo }) }
  const over = (is: 'no' | 'away', letter?: Parameters<typeof writeTo>[2]) => { endWith(box, one, is, letter ? { letter } : {}); setDoing(undefined); toast({ type: 'success', title: fill(is === 'no' ? t.saidNow : t.awayNow, { name: one.name }), ...(letter && !letter.hand ? {} : undo) }) }
  const again = () => box.patch('hopeful', one.id, { end: undefined })
  const letter = (is: LetterIs, start?: number) => <Letter key={`${is} ${start ?? ''}`} opening={opening} one={one} is={is} mails={mails} {...(start === undefined ? {} : { when: start })} onSend={(words) => { writeTo(box, one, words); setDoing(undefined); toast({ type: 'success', title: words.hand ? t.noted : t.waits_ }) }} />
  const told = !one.end ? '' : one.end.is === 'yes' ? (one.person ? t.hired : t.toHire) : one.end.is === 'no' ? t.saidNo : t.saidAway
  return (
    <div className="hr-one">
      <div className="hr-main">
        <ol className="hr-way" aria-label={t.steps}>{opening.steps.map((each, n) => <li key={each.id} data-is={n < at || one.end?.is === 'yes' ? 'done' : n === at && going ? 'here' : undefined}><button type="button" aria-current={n === at && going ? 'step' : undefined} disabled={!going || n === at} onClick={() => step(each.id, each.name)}>{each.name}</button></li>)}</ol>
        {going ? <div className="hr-acts">
          {next ? <Button onClick={() => step(next.id, next.name)}>{fill(t.next, { step: next.name })}<ArrowRight aria-hidden="true" /></Button> : <Button aria-expanded={doing === 'hire'} onClick={() => setDoing('hire')}>{t.toHire}</Button>}
          <Button variant="outline" aria-expanded={doing === 'meet'} onClick={() => setDoing(doing === 'meet' ? undefined : 'meet')}><CalendarPlus aria-hidden="true" />{t.meet}</Button>
          <Button variant="outline" aria-expanded={doing === 'write'} onClick={() => setDoing(doing === 'write' ? undefined : 'write')}><Mail aria-hidden="true" />{t.writeThem}</Button>
          <Button variant="outline" aria-expanded={doing === 'no'} onClick={() => setDoing(doing === 'no' ? undefined : 'no')}><X aria-hidden="true" />{t.no}</Button>
          <MoreMenu label={one.name} items={[next && { id: 'hire', label: t.toHire, icon: <ArrowRight />, onSelect: () => setDoing('hire') }, { id: 'away', label: t.away, icon: <Undo2 />, onSelect: () => over('away') }, { id: 'drop', label: t.drop_, icon: <Trash2 />, separated: true, onSelect: () => setSure(true) }]} />
        </div> : <div className="hr-acts">
          <b data-end={one.end!.is}>{told}{one.end!.is === 'yes' ? '' : ` · ${promised(dayKey(one.end!.at))}`}</b>
          {one.person ? <Button variant="outline" onClick={() => { go('people', one.person!, 'start') }}>{t.toThem}</Button> : one.end!.is === 'yes' && owner ? <Button onClick={() => setDoing('hire')}>{t.hire}</Button> : null}
          {one.person ? null : <Button variant="outline" onClick={again}><Undo2 aria-hidden="true" />{t.again}</Button>}
          {one.person ? null : <MoreMenu label={one.name} items={[{ id: 'write', label: t.writeThem, icon: <Mail />, onSelect: () => setDoing('write') }, { id: 'drop', label: t.drop_, icon: <Trash2 />, separated: true, onSelect: () => setSure(true) }]} />}
        </div>}
        {doing === 'write' ? <section className="hr-doing">{letter('free')}</section>
          : doing === 'tell' && day ? <section className="hr-doing">{letter('meet', day.start)}</section>
          : doing === 'no' ? <section className="hr-doing"><Letter opening={opening} one={one} is="no" mails={mails} onSend={(words) => over('no', words)} least={{ says: t.noLetter, run: () => over('no') }} /></section>
          : doing === 'meet' ? <Meeting onPut={(start, minutes, people) => { meet(box, opening, one, start, minutes, people); setDoing(one.email ? 'tell' : undefined) }} />
          : doing === 'hire' ? <Hiring one={one} opening={opening} owner={owner} onDone={() => setDoing(undefined)} /> : null}
        {day && going && day.end > Date.now() ? <p className="hr-meets"><CalendarPlus aria-hidden="true" /><a href={to('calendar')}>{fill(t.meets, { day: when(day.start) })}</a></p> : null}

        <section><h2>{t.what_}</h2>{one.words ? <blockquote>{one.words}</blockquote> : <p className="hr-quiet">{t.noWords}</p>}
          {Object.keys(one.answers ?? {}).length ? <dl className="hr-answers">{opening.asks.flatMap((ask) => { const said = one.answers?.[ask.id]; return said ? [<div key={ask.id}><dt>{ask.words}</dt><dd>{ask.as === 'yes' ? (said === 'yes' ? '✓ ' : '– ') + (house.lang === 'vi' ? (said === 'yes' ? 'Có' : 'Không') : said === 'yes' ? 'Yes' : 'No') : said}</dd></div>] : [] })}</dl> : null}
        </section>
        {one.files?.length ? <section><h2>{t.papers}</h2><div className="hr-files"><Files ids={one.files} /></div></section> : null}
        <Thoughts key={one.id} one={one} />
        {one.letters?.length ? <section><h2>{t.letters}</h2><ul className="hr-letters">{[...one.letters].reverse().map((each) => <li key={each.id}><details><summary><b>{each.head}</b><small data-bad={each.not || undefined}>{each.not ? (each.not === 'address' ? t.bad : t.stopped) : each.hand ? fill(t.byHand, { day: promised(dayKey(each.at)) }) : each.went ? fill(t.sent, { day: promised(dayKey(each.went)) }) : t.waits_}</small></summary><p>{each.words}</p></details></li>)}</ul></section> : null}
      </div>
      <aside className="hr-side">
        {one.email ? <Line icon={<Mail />}><a href={`mailto:${one.email}`}>{one.email}</a></Line> : null}
        {one.phone ? <Line icon={<Phone />}><a href={`tel:${one.phone.replace(/[^\d+]/g, '')}`}>{one.phone}</a></Line> : null}
        <p>{[one.by ? fill(t.added, { who: box.one('person', one.by)?.name ?? '', day: promised(dayKey(one.at)) }) : fill(t.applied, { day: promised(dayKey(one.at)) }), one.came ? fill(t.through, { came: one.came }) : ''].filter(Boolean).join(' ')}</p>
        {before.slice(0, 3).map((each) => <p key={each.id}><a href={to('hiring', 'who', each.id)}>{fill(t.before, { job: box.one('opening', each.opening)?.title ?? '…', day: promised(dayKey(each.at)) })}</a></p>)}
        {one.keep ? <p>{t.keepOn}</p> : null}{goes ? <p>{fill(t.goes, { day: promised(dayKey(goes)) })}</p> : null}
        <p>{t.noAgent}</p>
      </aside>
      <ConfirmDialog open={sure} onOpenChange={setSure} title={fill(t.dropAsk_, { name: one.name })} description={t.dropWhy} confirmLabel={t.dropGo} variant="danger" onConfirm={() => { box.drop('hopeful', one.id); go('hiring', opening.id) }} />
    </div>
  )
}
const Line = ({ icon, children }: { icon: ReactNode; children: ReactNode }) => <p className="hr-line">{icon}{children}</p>

/** What each of us thinks: from one to five, and why. */
function Thoughts({ one }: { one: Hopeful }) {
  const t = useHireT(), box = useBox(), me = useMe(), mine = one.marks?.[me.id], [why, setWhy] = useState(mine?.words ?? ''), stars = starsOf(one), others = Object.entries(one.marks ?? {}).filter(([id]) => id !== me.id)
  const give = (n: number) => markOf(box, one, n === mine?.stars ? 0 : n, why), keep = () => { if (mine && why.trim() !== (mine.words ?? '')) markOf(box, one, mine.stars, why) }
  return (
    <section className="hr-team"><h2>{t.team}{stars === undefined ? null : <small>{fill(t.starsOf, { n: Math.round(stars * 10) / 10 })}</small>}</h2>
      <div className="hr-stars" role="group" aria-label={t.mine}>{[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" aria-label={fill(t.starsOf, { n })} aria-pressed={mine?.stars === n} data-on={n <= (mine?.stars ?? 0) || undefined} onClick={() => give(n)}><Star aria-hidden="true" /></button>)}</div>
      {mine ? <Field label={t.why}>{(control) => <Textarea {...control} rows={2} value={why} maxLength={2000} placeholder={t.whyHint} onChange={(event) => setWhy(event.target.value)} onBlur={keep} />}</Field> : null}
      {others.length ? <ul>{others.map(([id, mark]) => <li key={id}><Face name={box.one('person', id)?.name ?? '?'} size={32} /><span><b>{box.one('person', id)?.name}</b> <small>{fill(t.starsOf, { n: mark.stars })}</small>{mark.words ? <p>{mark.words}</p> : null}</span></li>)}</ul> : null}
    </section>
  )
}
/** An hour with them, said as a sentence. */
function Meeting({ onPut }: { onPut: (start: number, minutes: number, people: string[]) => void }) {
  const t = useHireT(), box = useBox(), me = useMe(), people = useAll('person').filter((one) => !one.agent && !one.left && one.access !== 'guest'), [day, setDay] = useState(() => dayKey(Date.now() + 2 * 86_400_000)), [time, setTime] = useState('10:00'), [long, setLong] = useState(30), [who, setWho] = useState<string[]>([me.id]), [h = 0, m = 0] = time.split(':').map(Number)
  return (
    <section className="hr-doing"><Says small>
      <DayFill label={t.when} said={promised(day)} day={day} least={dayKey(Date.now())} onPick={setDay} />{', '}
      <TimeBox className="ws-fill" aria-label={t.when} required value={time} onChange={(event) => { if (event.target.value) setTime(event.target.value) }} />{', '}
      <Fill label={t.how} said={fill(t.min, { n: long })} items={HOW_LONG.map((n) => ({ id: String(n), label: fill(t.min, { n }) }))} chosen={[String(long)]} onPick={(id) => setLong(Number(id))} />{', '}{t.with}{' '}
      <Keep><Fill label={t.withWho} said={who.map((id) => box.one('person', id)?.name).filter(Boolean).join(', ') || '…'} items={people.map((one) => ({ id: one.id, label: one.name }))} chosen={who} onPick={(id) => setWho(who.includes(id) ? who.filter((each) => each !== id) : [...who, id])} />.</Keep>
    </Says><footer><Button onClick={() => onPut(dayAt(day) + (h * 60 + m) * 60_000, long, who)}><CalendarPlus aria-hidden="true" />{t.put}</Button></footer></section>
  )
}
/** They start. An owner lets them in; whoever else chose them says yes, and an owner is asked. */
function Hiring({ one, opening, owner, onDone }: { one: Hopeful; opening: Opening; owner: boolean; onDone: () => void }) {
  const t = useHireT(), box = useBox(), { toast } = useToast(), [first, setFirst] = useState(one.end?.first), others = useAll('hopeful').filter((each) => each.opening === opening.id && each.id !== one.id && isGoing(each)).length
  const yes = () => { if (!owner) { sayYes(box, one, first); onDone(); return } const person = hire(box, opening, one, first ? { first } : {}); onDone(); toast({ type: 'success', title: fill(t.hiredNow, { name: person.name }), action: { label: t.open, onClick: () => { go('people', person.id, 'start') } } }) }
  return (
    <section className="hr-doing"><Says small>{t.first}{': '}<Keep><DayFill label={t.firstAsk} said={first ? promised(first) : t.openDay} {...(first ? { day: first } : {})} onPick={setFirst} />.</Keep></Says>
      {others ? <p className="hr-quiet"><b>{fill(t.left, { n: others })}.</b> {t.leftLine}</p> : null}
      <footer><Button onClick={yes}>{owner ? t.hire : t.toHire}</Button></footer></section>
  )
}
/** Somebody we heard of ourselves. */
export function AddWho({ opening, onDone }: { opening: Opening; onDone: (id: string) => void }) {
  const t = useHireT(), box = useBox(), [said, setSaid] = useState({ name: '', email: '', phone: '', came: '', words: '' }), set = (key: keyof typeof said) => (event: { target: { value: string } }) => setSaid({ ...said, [key]: event.target.value })
  return (
    <form className="hr-new" onSubmit={(event) => { event.preventDefault(); if (said.name.trim()) onDone(addHopeful(box, opening, said).id) }}>
      <Field label={t.who}>{(control) => <input {...control} className="ws-box" autoFocus required maxLength={80} value={said.name} onChange={set('name')} />}</Field>
      <div className="hr-pair"><Field label={t.mail}>{(control) => <input {...control} className="ws-box" type="email" maxLength={120} value={said.email} onChange={set('email')} />}</Field><Field label={t.phone}>{(control) => <input {...control} className="ws-box" type="tel" maxLength={40} value={said.phone} onChange={set('phone')} />}</Field></div>
      <Field label={t.came}>{(control) => <input {...control} className="ws-box" maxLength={40} placeholder={t.cameHint} value={said.came} onChange={set('came')} />}</Field>
      <Field label={t.words}>{(control) => <Textarea {...control} rows={3} maxLength={4000} value={said.words} onChange={set('words')} />}</Field>
      <Button type="submit" disabled={!said.name.trim()}>{t.addGo}</Button>
    </form>
  )
}
