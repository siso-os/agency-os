// origin: siso build. My shift: who waits for me and for how long, what the shift before left, and my accounts. Made for one hand.
import { useMemo, type ReactNode } from 'react'
import { ArrowRight, Check, CheckCheck, MessageCircle } from 'lucide-react'
import { Button } from '@siso-blocks/bos/ui'
import { Face } from '@siso-blocks/bos'
import { Who } from '../agents/face.tsx'
import { useBox, useHouse, usePeople } from '../base/box.ts'
import { called } from '../base/called.ts'
import type { Handover } from '../base/model.ts'
import { Nothing } from '../base/nothing.tsx'
import { Head } from '../base/parts.tsx'
import { go, to } from '../base/words.ts'
import { zoneOf } from '../base/clock.ts'
import { waited } from '../inbox/threads.ts'
import { SHORT, clockOf, sayDay } from '../rota/say.ts'
import { tick } from './acts.ts'
import { heldBy, holderOf, slotOf } from './fields.ts'
import { ownerOf, waitingOf } from './floor.ts'
import { NOTE, forMe, leftFor, overId, unread } from './over.ts'
import { doorsOf, partsOf, shiftsOf, type At } from './shifts.ts'
import { useDesk } from './use-now.ts'
import { forLong, listed, put, shiftName, useT } from './words.ts'

const LAST = 45 * 60_000
export function Mine({ nav }: { nav: ReactNode }) {
  const box = useBox(), t = useT(), house = useHouse(), { lang } = house, people = usePeople(), { now, at, beat } = useDesk(), zone = zoneOf(box)
  const { mine, waits, left, next, own } = useMemo(() => {
    const own = heldBy(box, at, box.me), all = waitingOf(box.all('thread'), now).filter((one) => ownerOf(box, one, at)?.id === box.me)
    return { mine: [...own, ...[...new Set(all.map((one) => one.desk!))].filter((id) => !own.some((one) => one.id === id)).map((id) => box.one('desk', id)!).filter(Boolean)], own, waits: all, left: leftFor(box, box.me, at), next: partsOf(box, at.day, 8).find((one) => one.from > now && box.all('desk').some((desk) => slotOf(box, one.day, one.shift, desk.id)?.who === box.me)) }
  }, [box, at.day, at.shift, now, beat])
  const first = waits[0], ends = at.until - now < LAST, sent = box.one('handover', overId(at.day, at.shift, box.me))?.sent, shift = shiftsOf(house).find((one) => one.id === at.shift), beside = [...new Set(box.all('desk').map((one) => holderOf(box, at, one.id)).filter((one) => !!one && one.id !== box.me))]
  if (!mine.length && !left.length) return <div className="ws-sheet cv-page"><Head title={t.title}>{nav}</Head><Nothing under scene={at.shift === 'night' || at.shift === 'late' ? 'night-desk' : 'call-floor'} title={t.notOn} line={next ? put(t.nextOn, { when: `${sayDay(next.day, SHORT, lang)}, ${clockOf(next.from, zone)}` }) : t.noNext}>{next ? null : <Button variant="secondary" onClick={() => go('rota', 'mine')}>{t.nextOn.replace(/[:].*/, '')}</Button>}</Nothing></div>
  return (
    <div className="ws-sheet cv-page"><Head title={t.title}>{nav}</Head>
      <section className="cv-now">
        <p>{shiftName(shift, lang)}, {put(t.until_, { time: clockOf(at.until, zone) })}</p>
        <h2 data-open={(first && waits.some((one) => waited(one, doorsOf(box, box.one('desk', one.desk)!), now) >= 1)) || undefined}>{waits.length ? <><b>{waits.length}</b><span>{waits.length === 1 ? t.waitForMeOne : t.waitForMe}</span></> : <span>{t.calm}</span>}</h2>
        {first ? <p>{put(t.firstFor, { time: forLong(now - first.since!, lang) })}</p> : null}
        <div className="cv-does">{first ? <Button size="lg" variant={ends && !sent ? 'secondary' : 'default'} onClick={() => go('inbox', first.id)}><MessageCircle aria-hidden="true" />{put(t.answer, { name: called(first.who) })}</Button> : null}{own.length ? <Button size="lg" variant={(ends || !first) && !sent ? 'default' : 'secondary'} onClick={() => go('cover', 'me', 'over')}>{sent ? <Check aria-hidden="true" /> : <ArrowRight aria-hidden="true" />}{sent ? t.sent : t.over}</Button> : null}</div>
      </section>
      <div className="cv-two" data-one={!left.length || undefined}>{left.length ? <div className="cv-mine-left">{left.map((one) => <Left key={one.id} one={one} at={at} />)}</div> : null}<div>
      {mine.length ? <section><h3>{t.myAccounts}</h3><ul className="cv-rows">{mine.map((desk) => { const some = waits.filter((one) => one.desk === desk.id), last = some[0], late = some.some((one) => waited(one, doorsOf(box, desk), now) >= 1); return <li key={desk.id}><a href={last ? to('inbox', last.id) : to('cover', 'account', desk.id)}><Face name={desk.name} size={40} /><span><b>{desk.name}</b><small data-late={late || undefined}>{some.length ? `${some.length === 1 ? t.waitOne : put(t.wait, { n: some.length })}, ${put(t.oldest, { time: forLong(now - last!.since!, lang) })}` : t.noWait}</small></span>{some.length ? <i className="cv-count" data-late={late || undefined}>{some.length}</i> : null}<ArrowRight aria-hidden="true" /></a></li> })}</ul></section> : null}
      {beside.length ? <p className="cv-beside"><span className="ws-faces">{beside.slice(0, 4).map((one) => <Who key={one!.id} person={people.get(one!.id)} size={28} />)}</span>{t.withYou}: {listed(beside.map((one) => called(one)), lang)}</p> : null}
      </div></div>
    </div>
  )
}
/** What the shift before left: each piece is ticked once it is read, and folds away when all of it is. */
function Left({ one, at }: { one: Handover; at: At }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), from = usePeople().get(one.from), items = forMe(box, one, box.me, at), rest = unread(box, one, box.me, at), had = one.read?.[box.me] ?? {}, when = clockOf(one.sent!, zoneOf(box)), toRead = items.length + (one.note.trim() ? 1 : 0)
  if (!toRead) return null
  const title = <><Who person={from} size={36} /><span><b>{put(t.leftYou, { name: called(from) })}</b><small>{rest.length ? put(t.sentAt, { time: when }) : t.readAll}</small></span></>
  const list = <ul>{items.map((item) => { const thread = box.one('thread', item.thread); return <li key={item.id} data-read={!!had[item.id] || undefined}><Tick on={!!had[item.id]} label={`${t.isRead}: ${thread?.who.name ?? ''}`} onTick={(on) => tick(box, one, item.id, on)} /><span><b><a href={to('inbox', item.thread)}>{thread?.who.name ?? '…'}</a> <small>{box.one('desk', item.desk)?.name}</small></b>{item.promised ? <span><em>{t.promised}</em> {item.promised}</span> : item.waits ? <span>{put(t.waits, { time: forLong(one.sent! - item.waits, lang) })}</span> : null}{item.said ? <q>{item.said}</q> : null}</span></li> })}
    {one.note.trim() ? <li data-read={!!had[NOTE] || undefined}><Tick on={!!had[NOTE]} label={`${t.isRead}: ${t.watch}`} onTick={(on) => tick(box, one, NOTE, on)} /><span><b>{t.watch}</b><span>{one.note}</span></span></li> : null}</ul>
  return <section className="cv-left">{rest.length ? <><h3>{title}</h3>{list}</> : <details><summary>{title}<CheckCheck aria-hidden="true" /></summary>{list}</details>}</section>
}
const Tick = ({ on, label, onTick }: { on: boolean; label: string; onTick: (on: boolean) => void }) => <button type="button" role="checkbox" className="cv-tick" aria-checked={on} aria-label={label} onClick={() => onTick(!on)}><i><Check aria-hidden="true" /></i></button>
