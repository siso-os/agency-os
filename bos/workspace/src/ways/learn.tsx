// origin: siso build. A course: its pages in their order and the questions at the end, one filled button that goes to what comes next, and for whoever leads
// somebody how far they are. The address says where one is: ways/course/<id>, then /<page>, /ask or /set.
import { useState } from 'react'
import { ArrowRight, Check, ChevronRight, GraduationCap, ListChecks } from 'lucide-react'
import { Button, useToast } from '@siso-blocks/bos/ui'
import { Ground as ArtGround, MachinedObject } from '../base/art.tsx'
import { Who } from '../agents/face.tsx'
import { useAll, useBox, useMe, useOne } from '../base/box.ts'
import type { Doc } from '../base/model.ts'
import { nameOf } from '../base/links.ts'
import { Top } from '../base/list.tsx'
import { NotHere, Nothing } from '../base/nothing.tsx'
import { go, to } from '../base/words.ts'
import { Sheet } from '../docs/sheet.tsx'
import { Bar } from '../base/page-bar.tsx'
import { useKeep } from '../goods/use.ts'
import { opening, type Block } from '../docs/door.ts'
import { runs } from '../people/stay-may.ts'
import { fill } from '../profit/say.ts'
import { dayKey, dayWords } from '../fields/values.ts'
import { farOf, isCourse, onIt, wentOf, wrongIn, type Far } from './course.ts'
import { finish, readPart } from './learn.ts'
import { useLearn } from './learn-say.ts'
import { CourseSet } from './learn-set.tsx'
import { useWrong } from './use-wrong.ts'
import { mayWrite } from './ways.ts'
import './ways.css'
import './learn.css'

const count = (words: string, n: number) => fill(words.split('|')[n === 1 ? 0 : 1]!, { n })
export default function Learn({ id, at }: { id: string; at?: string | undefined }) {
  const box = useBox(), l = useLearn(), me = useMe(), doc = useOne('doc', id); useAll('stay'); useAll('doc')
  if (!isCourse(doc)) return <NotHere title={l.gone} line={l.goneLine} back={['ways']} backLabel={l.back} />
  const far = farOf(box, me.id, doc), part = far.parts.find((one) => one.id === at)
  if (at === 'set' && mayWrite(box, me, doc)) return <CourseSet doc={doc} />
  if (at === 'ask') return <Ask doc={doc} far={far} />
  return part ? <Part doc={doc} part={part} far={far} /> : <Whole doc={doc} far={far} />
}
const upTo = (doc: Doc) => ({ at: ['ways', 'course', doc.id], label: doc.title })
/** What comes next: the first page that is not read, else the questions. */
const onward = (doc: Doc, far: Far) => go('ways', 'course', doc.id, far.next?.id ?? 'ask')

function Whole({ doc, far }: { doc: Doc; far: Far }) {
  const box = useBox(), l = useLearn(), me = useMe(), { toast } = useToast(), asks = doc.course!.asks, may = mayWrite(box, me, doc), went = wentOf(box, me.id, doc.id), all = onIt(box, doc).filter(({ person }) => person.id !== me.id && runs(box, me.id, person.id))
  const drop = () => { box.patch('doc', doc.id, { bin: Date.now() }); toast({ type: 'info', title: l.dropped, action: { label: l.undo, onClick: () => { box.undo() } } }); go('ways') }
  return (
    <div className="ws-sheet wy-page wl-page">
      <Bar title={doc.title} say={l.more} back={{ at: ['ways'], label: l.back }} act={far.is === 'done' || !far.of ? undefined : { icon: <ArrowRight aria-hidden="true" />, label: far.is === 'new' ? l.begin : l.goOn, run: () => onward(doc, far) }} more={may ? [{ id: 'set', label: l.change, onSelect: () => go('ways', 'course', doc.id, 'set') }, { id: 'intro', label: l.intro, onSelect: () => go('docs', doc.id) }, { id: 'drop', label: l.drop, onSelect: drop }] : undefined} />
      {far.of ? <div className="wl-cover"><ArtGround name="dusk-tide" /><span><MachinedObject name="book" size={76} quiet={far.is === 'new'} /></span><span><b>{doc.title}</b><small>{fill(l.of, { n: far.n, m: far.of })} · {far.is === 'done' ? l.done : l.far}</small></span></div> : null}
      {doc.body.length ? <Sheet blocks={doc.body as Block[]} /> : null}
      {far.of ? <Top figure={fill(l.of, { n: far.n, m: far.of })} says={far.is === 'done' ? l.done : l.far} line={far.is === 'done' ? l.doneLine : undefined} /> : <Nothing scene="road-map" title={l.none}>{may ? <Button size="sm" onClick={() => go('ways', 'course', doc.id, 'set')}>{l.change}</Button> : null}</Nothing>}
      {far.of ? <ol className="wl-parts">
        {far.parts.map((one, n) => <Line key={one.id} href={to('ways', 'course', doc.id, one.id)} n={n + 1} done={far.is === 'done' || !!went?.read[one.id]} now={far.next?.id === one.id} top={one.title} under={opening(one.body, 90, nameOf(box))} />)}
        {asks.length ? <Line href={to('ways', 'course', doc.id, 'ask')} n={far.parts.length + 1} done={far.is === 'done'} now={far.is !== 'done' && !far.next} top={l.questions} under={count(l.q, asks.length)} /> : null}
      </ol> : null}
      {all.length ? <section><h2>{l.others}</h2><ul className="wl-who">{all.map(({ person, far: one }) => <li key={person.id}><a href={to('people', person.id)}><Who person={person} size={40} /><span><b>{person.name}</b><small>{one.is === 'done' ? fill(l.isDone, { d: dayWords(dayKey(one.done!)) }) : one.is === 'new' ? l.isNew : one.next?.title ?? l.questions}</small></span></a><em data-is={one.is}>{one.is === 'done' ? <Check aria-hidden="true" /> : fill(l.of, { n: one.n, m: one.of })}</em></li>)}</ul></section> : null}
      <p className="wl-note">{l.only}</p>
    </div>
  )
}
function Line({ href, n, done, now, top, under }: { href: string; n: number; done: boolean; now: boolean; top: string; under: string }) {
  return <li data-is={done ? 'done' : now ? 'now' : undefined}><a href={href} aria-current={now ? 'step' : undefined}><i>{done ? <Check aria-hidden="true" /> : n}</i><span><b>{top}</b><small>{under}</small></span><ChevronRight aria-hidden="true" /></a></li>
}
function Part({ doc, part, far }: { doc: Doc; part: Doc; far: Far }) {
  const box = useBox(), l = useLearn(), n = far.parts.indexOf(part), read = far.is === 'done' || !!wentOf(box, box.me, doc.id)?.read[part.id]
  const on = () => { if (!read) readPart(box, doc, part.id); const now = farOf(box, box.me, doc), after = far.parts[n + 1]; if (now.is === 'done') go('ways', 'course', doc.id, ...(read && after ? [after.id] : [])); else go('ways', 'course', doc.id, read && after ? after.id : now.next?.id ?? 'ask') }
  return (
    <div className="ws-sheet wy-page wl-page">
      <Bar title={part.title} say={l.more} back={upTo(doc)} act={{ icon: read ? <ArrowRight aria-hidden="true" /> : <Check aria-hidden="true" />, label: !read ? l.read : far.is === 'done' && n === far.parts.length - 1 ? l.course : n === far.parts.length - 1 ? l.questions : l.next, run: on }} />
      <article className="wl-read"><small>{fill(l.page, { n: n + 1, m: far.parts.length })}</small><Sheet blocks={part.body as Block[]} /></article>
    </div>
  )
}
/** All of them on one page. What is not right says which page tells it, and can be answered again as often as it takes. */
function Ask({ doc, far }: { doc: Doc; far: Far }) {
  const box = useBox(), l = useLearn(), asks = doc.course!.asks, over = far.is === 'done', [kept, setPicks] = useKeep<Record<string, number>>(`picks ${doc.id}`), picks = kept ?? {}, [wrong, setWrong] = useState<string[]>([]), [bare, setBare] = useState(false), left = asks.filter((one) => picks[one.id] === undefined), { form, see } = useWrong()
  const check = () => { if (left.length) { setBare(true); return see() } const no = wrongIn(asks, picks); setWrong(no.map((one) => one.id)); if (no.length) see(); else { finish(box, doc, picks); setPicks(undefined) } }
  if (over) return <div className="ws-sheet wy-page wl-page"><Bar title={l.questions} say={l.more} back={upTo(doc)} act={{ icon: <GraduationCap aria-hidden="true" />, label: l.course, run: () => go('ways', 'course', doc.id) }} /><Nothing scene="all-done" title={l.done} line={l.doneLine} /></div>
  return (
    <div className="ws-sheet wy-page wl-page">
      <Bar title={l.questions} say={l.more} back={upTo(doc)} act={far.next ? { icon: <ArrowRight aria-hidden="true" />, label: far.next.title, run: () => onward(doc, far) } : { icon: <ListChecks aria-hidden="true" />, label: l.check, run: check }} />
      {far.next ? <p className="wl-note">{l.first}</p> : null}
      <form ref={form} className="wl-asks" onSubmit={(event) => event.preventDefault()}>
        {asks.map((one) => { const no = wrong.includes(one.id), page = no ? far.parts.find((each) => each.id === one.part) : undefined; return <fieldset key={one.id} disabled={!!far.next} data-no={no || undefined}><legend>{one.words}</legend>
          {one.options.map((option, n) => <label key={n}><input type="radio" name={one.id} checked={picks[one.id] === n} onChange={() => { setPicks({ ...picks, [one.id]: n }); setWrong(wrong.filter((id) => id !== one.id)) }} /><span>{option}</span></label>)}
          {no ? <p role="alert">{page ? <>{l.look} <a href={to('ways', 'course', doc.id, page.id)}>{page.title}</a></> : l.wrong}</p> : bare && picks[one.id] === undefined ? <p role="alert">{l.left}</p> : null}</fieldset> })}
      </form>
    </div>
  )
}
