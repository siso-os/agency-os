// origin: siso build. Who comes and who goes, above everybody else: those who ask to come in, those who are new with the one next step each, and whose last day is near.
import { LogIn, X } from 'lucide-react'
import { useToast } from '@siso-blocks/bos/ui'
import { Face } from '@siso-blocks/bos'
import { Who } from '../agents/face.tsx'
import { useAll, useBox, usePeople } from '../base/box.ts'
import { Do } from '../base/do.tsx'
import { to } from '../base/words.ts'
import { fill } from '../profit/say.ts'
import { dayKey, dayWords } from '../fields/api.ts'
import { asksOf } from './asking.ts'
import { useJoins } from './joins.ts'
import { NextPress, nextSays, stepSays, toStart } from './next.tsx'
import { callOff } from './leaving.ts'
import { doneIn, isNew, nextOf, waitsFor } from './stay.ts'
import { bringIn } from './ways-in.ts'
import { firstName } from './who.tsx'
import './joins.css'

export function ComeAndGo() {
  const box = useBox(), t = useJoins(), { toast } = useToast(), stays = useAll('stay'), people = usePeople(), here = (id: string) => { const one = people.get(id); return one && !one.left ? one : undefined }
  const asks = asksOf(box), fresh = stays.filter((one) => isNew(one) && here(one.id)).sort((a, z) => (a.first ?? '9') < (z.first ?? '9') ? -1 : 1), going = stays.filter((one) => one.leaves && here(one.id)).sort((a, z) => (a.leaves!.on < z.leaves!.on ? -1 : 1)), name = (id: string) => firstName(people.get(id))
  if (!asks.length && !fresh.length && !going.length) return null
  const letIn = (id: string, asked: { name: string; email: string }) => { bringIn(box, { ...asked, team: box.one('house', 'house')?.joins?.team, boss: box.me }, id); toast({ type: 'success', title: fill(t.letIn, { who: asked.name }), action: { label: t.undo, onClick: () => { box.undo() } } }) }
  return (
    <div className="jn-band">
      {asks.length ? <section><h2>{t.asks}</h2><ul>{asks.map(({ id, asks: one }) => <li key={id}><Face name={one!.name} size={44} /><span><b>{one!.name}</b><small>{one!.email} · {fill(t.wants, { d: dayWords(dayKey(one!.at)) })}</small></span><span><button type="button" className="ws-quiet" onClick={() => { box.drop('stay', id); toast({ type: 'info', title: t.noTo, action: { label: t.undo, onClick: () => { box.undo() } } }) }}><X aria-hidden="true" />{t.no}</button><Do data-quiet="" icon={<LogIn aria-hidden="true" />} label={t.yes} onClick={() => letIn(id, one!)} /></span></li>)}</ul></section> : null}
      {fresh.length ? <section><h2>{t.news}</h2><ul>{fresh.map((stay) => { const person = here(stay.id)!, next = nextOf(box, stay, box.me)!, whose = next ? waitsFor(box, stay, next.step) : []; return <li key={stay.id}><a href={toStart(stay.id)}><Who person={person} size={44} /><span><b>{person.name}</b><small>{next ? <>{stepSays(t, next.step)}. {nextSays(t, box.me, whose, name)}</> : null}</small></span><em>{fill(t.done, { n: doneIn(stay), m: stay.steps.length })}</em></a>{next ? <NextPress stay={stay} person={person} at={next}/> : null}</li> })}</ul></section> : null}
      {going.length ? <section><ul>{going.map((stay) => { const person = here(stay.id)!; return <li key={stay.id}><a href={to('people', stay.id, 'leaving')}><Who person={person} size={44} /><span><b>{person.name}</b><small>{fill(t.leaving, { d: dayWords(stay.leaves!.on, true) })}</small></span></a><button type="button" className="ws-quiet" onClick={() => callOff(box, stay.id)}><X aria-hidden="true" />{t.callBack}</button></li> })}</ul></section> : null}
    </div>
  )
}
