// origin: siso build. The help button, for any page. One press calls whoever is there; ten are still one call. It says who has seen it and when somebody is
// there, and says so when there is no line. The drill looks like what it is.
import { Check, LifeBuoy, Phone, RotateCcw, WifiOff } from 'lucide-react'
import { Button } from '@siso-blocks/bos/ui'
import { Who } from '../agents/face.tsx'
import { useAll, useBox, useHouse, usePeople } from '../base/box.ts'
import { called } from '../base/called.ts'
import type { Incident } from '../base/model.ts'
import { Pop } from '../base/pop.tsx'
import { clock } from '../base/words.ts'
import { did, onDuty, press, stateOf, usually } from './acts.ts'
import { useHelp } from './use-help.ts'
import { listed, policeIn, put, useT } from './words.ts'
import './care.css'

const MINUTE = 60_000, pageNow = () => (typeof location === 'undefined' ? '' : location.hash)
/** Whom a press reaches, by first names. */
export function useReach() { const box = useBox(), people = usePeople(), { lang } = useHouse(), now = Date.now(); useAll('duty'); const { all, on } = onDuty(box, now, box.me), ids = on ? all.slice(0, on) : all; return { ids, names: listed(ids.map((id) => called(people.get(id))), lang), many: ids.length } }

/** `wide`: with what happens when it is pressed. Left out it is one button, and what follows opens beside it. */
export function HelpButton({ wide, drill }: { wide?: boolean; drill?: boolean }) {
  const box = useBox(), t = useT(), { one, now, lost } = useHelp(drill), reach = useReach(), wait = usually(useAll('incident')), call = () => { press(box, { drill, page: pageNow() }) }
  const calls = (size?: 'lg') => <Button size={size} variant={drill ? 'secondary' : 'default'} className={size ? 'ca-call' : undefined} data-drill={drill || undefined} disabled={!reach.many} onClick={call}><LifeBuoy aria-hidden="true" />{drill ? t.drill : size ? t.help : t.helpShort}</Button>
  if (wide) return one ? <Called one={one} now={now} lost={lost} /> : <div className="ca-rest">{calls('lg')}<p>{reach.many ? <>{put(reach.many === 1 ? t.reachOne : t.reach, { names: reach.names })} {wait && !drill ? put(t.usual, { n: wait }) : drill ? t.drillLine : ''}</> : t.nobody}</p></div>
  return one ? <Pop label={t.title} align="end" quietFocus className="ca-pop" trigger={<Button variant="outline"><LifeBuoy aria-hidden="true" />{put(t[stateOf(one).is === 'calling' ? 'calling' : stateOf(one).is === 'seen' ? 'seen' : stateOf(one).is === 'there' ? 'there' : 'coming'], { name: called(box.one('person', stateOf(one).step?.by)) })}</Button>}><Called one={one} now={now} lost={lost} /></Pop> : calls()
}

/** After the press, for whoever pressed. */
export function Called({ one, now, lost }: { one: Incident; now: number; lost?: string }) {
  const box = useBox(), t = useT(), { lang, zone } = useHouse(), people = usePeople(), { is, step } = stateOf(one), by = called(people.get(step?.by ?? '')), away = (step?.until ?? 0) - now, late = is === 'coming' && away < 0, many = one.steps.filter((each) => each.did === 'called' || each.did === 'again').length, slip = one.steps.some((each) => each.did === 'mistake'), police = one.drill ? undefined : policeIn(zone)
  const names = listed(one.called.map((id) => called(people.get(id))), lang), gone = !!lost
  const title = gone ? (lost === 'line' ? t.notGone : t.refused) : is === 'calling' ? `${t.calling} ${names}` : put(t[is === 'closed' ? 'there' : is], { name: by })
  const line = gone ? (lost === 'line' ? t.notGoneLine : lost) : slip ? t.mistaken : is === 'calling' ? put(one.called.length === 1 ? t.toldOne : t.told, { names }) : is === 'coming' ? (late ? put(t.overdue, { name: by }) : put(t.inMin, { n: Math.max(1, Math.round(away / MINUTE)), time: clock(step!.until!) })) : is === 'seen' ? t.seenLine : t.thereLine
  return (
    <section className="ca-called" data-is={gone ? 'lost' : is} data-drill={one.drill || undefined} aria-live="polite">
      {one.drill ? <p className="ca-drill">{t.drillOn}</p> : null}
      <header><span className="ca-ring" aria-hidden="true">{gone ? <WifiOff /> : is === 'there' ? <Check /> : <LifeBuoy />}</span><div><h2 data-late={gone || late || undefined}>{title}</h2><p>{line}</p></div></header>
      <ul>{one.called.map((id) => { const person = people.get(id), own = one.steps.filter((each) => each.by === id), last = own.findLast((each) => each.did === 'there' || each.did === 'coming' || each.did === 'seen'); return (
        <li key={id}><Who person={person} size={40} /><span><b>{person?.name}</b><small>{!last ? (gone ? t.calling : t.isTold) : last.did === 'there' ? t.isThere : last.did === 'coming' ? put(t.comes, { time: clock(last.until ?? last.at) }) : t.hasSeen}</small></span>
          {person?.phone ? <a className="ca-ring-up" data-now={gone || late || undefined} href={`tel:${person.phone.replace(/[^\d+]/g, '')}`} aria-label={put(t.call, { name: person.name })} title={put(t.call, { name: person.name })}><Phone aria-hidden="true" /></a> : <small>{t.noNumber}</small>}</li>) })}
        {police ? <li><span className="ca-badge" aria-hidden="true">{police}</span><span><b>{t.police}</b><small>{t.stay}</small></span><a className="ca-ring-up" href={`tel:${police}`} aria-label={police}><Phone aria-hidden="true" /></a></li> : null}</ul>
      <footer>{is === 'there' ? null : <Button variant="outline" onClick={() => press(box, { drill: one.drill, page: pageNow() })}><RotateCcw aria-hidden="true" />{t.again}</Button>}{slip ? null : <Button variant="ghost" onClick={() => did(box, one, 'mistake')}>{t.mistake}</Button>}{many > 1 ? <small>{put(t.called, { n: many })}</small> : null}</footer>
    </section>
  )
}
