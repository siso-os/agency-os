// origin: siso build. The floor for whoever leads it: how many wait, the longest of them, how many were answered in time today, by account and by person.
// People stand in the order of their names. One press takes the longest wait off somebody.
import { useMemo, type ReactNode } from 'react'
import { Hand } from 'lucide-react'
import { Button, useToast } from '@siso-blocks/bos/ui'
import { Face } from '@siso-blocks/bos'
import { Who } from '../agents/face.tsx'
import { Rolling } from '../base/art.tsx'
import { useBox, useHouse, usePeople } from '../base/box.ts'
import { called } from '../base/called.ts'
import type { Thread } from '../base/model.ts'
import { Head } from '../base/parts.tsx'
import { PickList, Pop } from '../base/pop.tsx'
import { go, to } from '../base/words.ts'
import { help, sortTo } from './acts.ts'
import { desksOf } from './fields.ts'
import { floorOf, type Sum } from './floor.ts'
import { useDesk } from './use-now.ts'
import { forLong, put, useT, type T } from './words.ts'

const Share = ({ sum, t }: { sum: Sum; t: T }) => <span className="cv-share" title={sum.due ? put(t.inTime, { n: sum.inTime, m: sum.due }) : t.noneToday}>{sum.due ? <><b>{sum.inTime}/{sum.due}</b><i aria-hidden="true"><s style={{ inlineSize: `${sum.inTime / sum.due * 100}%` }} /></i></> : <b>–</b>}</span>
export function FloorPage({ nav }: { nav: ReactNode }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), { toast } = useToast(), people = usePeople(), { now, beat } = useDesk(), floor = useMemo(() => floorOf(box, now), [box, now, beat]), { all } = floor
  const waits = (sum: Sum) => <small data-late={sum.late > 0 || undefined}>{sum.n ? `${sum.n === 1 ? t.waitOne : put(t.wait, { n: sum.n })}, ${put(t.oldest, { time: forLong(now - sum.since!, lang) })}` : t.noWait}</small>
  const take = (one: Thread) => { help(box, one); toast({ type: 'success', title: put(t.helped, { who: one.who.name }) }); go('inbox', one.id) }
  return (
    <div className="ws-sheet cv-page"><Head title={t.title}>{nav}</Head>
      <section className="cv-now">
        <h2 data-open={all.late > 0 || undefined}>{all.n ? <><b><Rolling value={all.n} plain={all.n} /></b><span>{all.n === 1 ? t.waitNowOne : t.waitNow}</span></> : <span>{t.none}</span>}</h2>
        <p>{all.n ? `${put(t.longest, { time: forLong(now - all.since!, lang) })} ` : ''}{all.due ? `${put(t.inTime, { n: all.inTime, m: all.due })}.` : `${t.noneToday}.`}</p>
      </section>
      {floor.loose.length ? <section><h3>{floor.loose.length === 1 ? t.looseOne : put(t.loose, { n: floor.loose.length })}</h3><ul className="cv-rows">{floor.loose.slice(0, 8).map((one) => <li key={one.id}><Face name={one.who.name} size={40} /><span><b><a href={to('inbox', one.id)}>{one.who.name}</a></b><small>{put(t.waits, { time: forLong(now - one.since!, lang) })}</small></span><Pop label={t.sort} align="end" trigger={<Button size="sm" variant="secondary">{t.sort}</Button>}>{(close) => <PickList label={t.sort} items={desksOf(box).map((each) => ({ id: each.id, label: each.name, mark: <Face name={each.name} size={28} /> }))} onPick={(id) => { sortTo(box, one, id); close() }} />}</Pop></li>)}</ul></section> : null}
      <div className="cv-two">
        <section><h3>{t.perPerson}<small>{t.inTimeShort}</small></h3><ul className="cv-rows">{floor.people.map(({ person, desks, sum, first, did }) => <li key={person.id}><Who person={people.get(person.id)} size={40} /><span><b>{person.name}</b>{sum.n ? waits(sum) : <small>{desks.map((one) => one.name).join(', ') || t.noWait}</small>}{did ? <small>{did.answered === 1 ? put(t.didOne, { m: did.passed }) : put(t.did, { n: did.answered, m: did.passed })}</small> : null}</span>{first && person.id !== box.me ? <Button size="sm" variant="secondary" onClick={() => take(first)}><Hand aria-hidden="true" />{put(t.help, { name: called(person) })}</Button> : null}<Share sum={sum} t={t} /></li>)}</ul></section>
        <section><h3>{t.perAccount}<small>{t.inTimeShort}</small></h3><ul className="cv-rows">{floor.desks.map(({ desk, who, sum }) => <li key={desk.id}><Face name={desk.name} size={40} /><span><b><a href={to('cover', 'account', desk.id)}>{desk.name}</a></b>{sum.n ? waits(sum) : <small>{who ? called(who) : t.nobodyHas}, {put(t.promiseSoon, { n: desk.hours.soon })}</small>}</span>{who ? <Who person={people.get(who.id)} size={24} /> : null}<Share sum={sum} t={t} /></li>)}</ul></section>
      </div>
    </div>
  )
}
