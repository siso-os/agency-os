// origin: siso build. One case on a page of its own: the next thing to do, what happened as a line of time, what is left to do from a list that is ready, and
// what was written, kept with its time. Closed by a person, with a sentence.
import { useState } from 'react'
import { Ban, Camera, Check, Copy, Flag, UserCheck, LifeBuoy, MessageCircle, ShieldAlert, type LucideIcon } from 'lucide-react'
import { Button, Textarea, useToast } from '@siso-blocks/bos/ui'
import { Who } from '../agents/face.tsx'
import { useAll, useBox, useHouse, useMe, usePeople } from '../base/box.ts'
import { called } from '../base/called.ts'
import type { CareTask, Incident } from '../base/model.ts'
import { NotHere } from '../base/nothing.tsx'
import { Opened } from '../base/opened.tsx'
import { clock, go, when } from '../base/words.ts'
import { TASKS, did, stateOf, tasksDone } from './acts.ts'
import { Called } from './help.tsx'
import { useHelp } from './use-help.ts'
import { didSays, forLong, policeIn, put, todoSays, useT } from './words.ts'

const ICON: Record<CareTask, LucideIcon> = { block: Ban, proof: Camera, platform: Flag, police: ShieldAlert, after: UserCheck }
export function CasePage({ id }: { id: string | undefined }) {
  const t = useT(), { lang } = useHouse(), people = usePeople(), one = useAll('incident').find((each) => each.id === id), { now } = useHelp(), who = one && people.get(one.who)
  const what = !one ? '' : one.drill ? t.drillOn : one.how === 'signs' ? t.inTalk : one.how === 'button' ? t.pressed : t.wrote
  return <Opened open={!!id} onClose={() => go('care')} wide={!!one} title={who?.name ?? t.case} description={one ? `${what}, ${one.closed ? when(one.at) : forLong(now - one.at, lang)}` : ''}>{one ? <Case key={one.id} one={one} now={now} /> : id ? <NotHere bare title={t.gone} onBack={() => go('care')} backLabel={t.title} /> : null}</Opened>
}
function Case({ one, now }: { one: Incident; now: number }) {
  const box = useBox(), t = useT(), { toast } = useToast(), { lang } = useHouse(), me = useMe(), people = usePeople(), [words, setWords] = useState(''), { lost } = useHelp(one.drill)
  const nameOf = (id: string) => called(people.get(id)), them = nameOf(one.who), mine = one.who === me.id, has = one.proof?.length ?? 0
  const lines = one.steps.map((each) => ({ ...each, says: didSays(each.did, lang, { name: nameOf(each.by), time: each.until ? clock(each.until) : '', words: each.words }) }))
  const text = () => [`${people.get(one.who)?.name}, ${new Date(one.at).toLocaleString(lang)}`, '', ...lines.map((each) => `${new Date(each.at).toLocaleString(lang)}  ${each.says}${each.words && each.did !== 'signs' ? `: ${each.words}` : ''}`), ...(has ? ['', put(t.proof, { name: them }), ...one.proof!.map((each) => `${new Date(each.at).toLocaleString(lang)}  ${each.from}: ${each.words}`)] : [])].join('\n')
  const copy = () => void navigator.clipboard.writeText(text()).then(() => toast({ title: t.copied }), () => undefined), add = () => { if (!words.trim()) return; did(box, one, 'wrote', { words: words.trim() }); setWords('') }
  return (
    <div className="ca-case">
      <div className="ca-main">
        {mine && one.how === 'button' && !one.closed ? <Called one={one} now={now} lost={lost} /> : <Next one={one} />}
        <section><h3>{t.line}</h3><ol className="ca-line">{lines.map((each) => <li key={each.id} data-did={each.did}><i aria-hidden="true" /><time dateTime={new Date(each.at).toISOString()}>{clock(each.at)}</time><span><b>{each.says}</b>{each.words && each.did !== 'signs' ? <span>{each.words}</span> : null}</span></li>)}</ol>
          {one.closed ? null : <form className="ca-add" onSubmit={(event) => { event.preventDefault(); add() }}><Who person={me} size={32} /><input className="ws-box" aria-label={t.write} placeholder={t.write} value={words} onChange={(event) => setWords(event.target.value)} />{words.trim() ? <Button type="submit" variant="secondary">{t.add}</Button> : null}</form>}</section>
      </div>
      <aside className="ca-side">
        {one.drill ? null : <Todo one={one} />}
        {has ? <section><h3>{put(t.proof, { name: them })}</h3><ul className="ca-proof">{one.proof!.map((each) => <li key={each.id}><q>{each.words}</q><small>{each.from}, {clock(each.at)}</small></li>)}</ul><p className="ca-small">{t.proofLine}</p>{one.thread && box.one('thread', one.thread) ? <Button variant="outline" onClick={() => go('inbox', one.thread)}><MessageCircle aria-hidden="true" />{t.openTalk}</Button> : null}</section> : null}
        <Button variant="ghost" onClick={copy}><Copy aria-hidden="true" />{t.copy}</Button>
      </aside>
    </div>
  )
}
/** What is next for whoever looks: come, be there, close it. One filled button at a time. */
function Next({ one }: { one: Incident }) {
  const box = useBox(), t = useT(), me = useMe(), people = usePeople(), [ends, setEnds] = useState(false), [words, setWords] = useState(''), { is, step } = stateOf(one), by = called(people.get(step?.by ?? '')), own = one.steps.filter((each) => each.by === me.id).map((each) => each.did), comes = own.includes('coming') || own.includes('there'), press = one.how === 'button'
  if (one.closed) return <section className="ca-next"><h2>{t.closed}</h2><p>{step?.words}</p><small>{by}, {when(one.closed)}, {clock(one.closed)}</small></section>
  const title = is === 'calling' ? t.nobodyYet : put(is === 'coming' ? t.coming : is === 'there' ? (one.who === me.id ? t.there : t.isThere) : t.seen, { name: by }), end = (event: React.FormEvent) => { event.preventDefault(); if (words.trim()) did(box, one, 'closed', { words: words.trim() }) }
  return (
    <section className="ca-next" data-drill={one.drill || undefined}>
      <h2 data-late={(is === 'calling' && !one.drill) || undefined}>{is === 'there' && one.who !== me.id ? `${by}: ${title}` : title}</h2>
      {step?.until && is === 'coming' ? <p>{put(t.comes, { time: clock(step.until) })}</p> : null}
      {one.who === me.id && press ? <p>{t.theyClose}</p>
        : ends ? <form onSubmit={end}><Textarea rows={2} autoFocus aria-label={t.endAsk} placeholder={t.endAsk} value={words} onChange={(event) => setWords(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) end(event) }} /><div><Button type="submit" disabled={!words.trim()}><Check aria-hidden="true" />{t.end}</Button><Button type="button" variant="ghost" onClick={() => setEnds(false)}>{t.back}</Button></div><small>{t.endLine}</small></form>
        : press && !comes ? <><p>{t.how}</p><div>{[5, 10, 20].map((n, at) => <Button key={n} variant={at ? 'secondary' : 'default'} onClick={() => did(box, one, 'coming', { until: Date.now() + n * 60_000 })}>{at ? put(t.min, { n }) : `${t.iCome}, ${put(t.min, { n })}`}</Button>)}</div></>
        : press && !own.includes('there') ? <div><Button size="lg" onClick={() => did(box, one, 'there')}><LifeBuoy aria-hidden="true" />{t.iAm}</Button></div>
        : !press && !own.includes('seen') ? <div><Button size="lg" onClick={() => did(box, one, 'seen')}><UserCheck aria-hidden="true" />{t.iLook}</Button><Button size="lg" variant="ghost" onClick={() => setEnds(true)}>{t.end}</Button></div>
        : <div><Button size="lg" onClick={() => setEnds(true)}><Check aria-hidden="true" />{t.end}</Button></div>}
    </section>
  )
}
/** Ready before anybody has to think: each is ticked by whoever did it, and stands in the line with their name. */
function Todo({ one }: { one: Incident }) {
  const box = useBox(), t = useT(), { lang, zone } = useHouse(), people = usePeople(), had = tasksDone(one), police = policeIn(zone), all = one.how === 'button' ? (['police', 'after'] as const) : TASKS
  return <section><h3>{t.todo}</h3><ul className="ca-todo">{all.map((task) => { const [name, how] = todoSays(task, lang, called(people.get(one.who))), step = had.get(task), Icon = ICON[task]; return (
    <li key={task} data-done={!!step || undefined}><button type="button" role="checkbox" aria-checked={!!step} disabled={!!step || !!one.closed} onClick={() => did(box, one, task)}><i>{step ? <Check aria-hidden="true" /> : <Icon aria-hidden="true" />}</i><span><b>{name}</b><small>{step ? `${called(people.get(step.by))}, ${clock(step.at)}` : how}</small></span></button>{task === 'police' && !step && police ? <a href={`tel:${police}`}>{police}</a> : null}</li>) })}</ul></section>
}
