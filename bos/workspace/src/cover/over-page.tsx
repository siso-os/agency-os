// origin: siso build. Handing over: written by itself, put right by whoever goes home, and not to be sent while something that was promised has nobody.
import { useMemo } from 'react'
import { ArrowRight, Check, ChevronDown, UserPlus } from 'lucide-react'
import { Button, Textarea } from '@siso-blocks/bos/ui'
import { Face } from '@siso-blocks/bos'
import { Award, Moment } from '../base/art.tsx'
import { useBox, useHouse, usePeople } from '../base/box.ts'
import { called } from '../base/called.ts'
import type { Handover, HandoverItem } from '../base/model.ts'
import { Opened } from '../base/opened.tsx'
import { PickList, Pop } from '../base/pop.tsx'
import { go, to } from '../base/words.ts'
import { zoneOf } from '../base/clock.ts'
import { works } from '../base/line.ts'
import { clockOf } from '../rota/say.ts'
import { changeItem, draftOf, keepDraft, sendOver } from './acts.ts'
import { floorOf } from './floor.ts'
import { loose } from './over.ts'
import { useDesk } from './use-now.ts'
import { forLong, listed, put, useT } from './words.ts'

/** From so many answers on it says something that all of them were in time. */
const PERFECT = 5
export function Over({ open }: { open: boolean }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), people = usePeople(), { now, at, beat } = useDesk(), one = useMemo(() => (open ? draftOf(box, at, now) : undefined), [box, open, at.day, at.shift, now, beat]), names = one?.to.map((id) => called(people.get(id))) ?? []
  return <Opened open={open} onClose={() => go('cover', 'me')} title={names.length ? put(t.overTo, { names: listed(names, lang) }) : t.overNobody} description={one?.sent ? undefined : t.overLine}>{one ? one.sent ? <Sent one={one} /> : <Draft one={one} now={now} /> : null}</Opened>
}
function Draft({ one, now }: { one: Handover; now: number }) {
  const box = useBox(), t = useT(), without = loose(box, one.open).length
  return <div className="cv-over">
    {one.open.length ? <ul>{one.open.map((item) => <Item key={item.id} one={one} item={item} now={now} />)}</ul> : <p className="ws-none">{t.nothingOpen}</p>}
    <label className="cv-note"><b>{t.note}</b><Textarea rows={3} value={one.note} placeholder={t.noteHint} onChange={(event) => { const note = event.target.value; box.quietly(() => keepDraft(box, { ...one, note })) }} /></label>
    <footer className="ds-foot" data-stick="">{without ? <p role="status">{without === 1 ? t.promiseLooseOne : put(t.promiseLoose, { n: without })}</p> : null}<Button disabled={without > 0} onClick={() => sendOver(box, one)}><ArrowRight aria-hidden="true" />{t.send}</Button></footer>
  </div>
}
function Item({ one, item, now }: { one: Handover; item: HandoverItem; now: number }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), people = usePeople(), thread = box.one('thread', item.thread), owner = people.get(item.owner ?? ''), needs = !!item.promised && !item.kept && !owner
  return <li data-kept={item.kept || undefined}>
    <Face name={thread?.who.name ?? '?'} size={40} />
    <div><b><a href={to('inbox', item.thread)}>{thread?.who.name ?? '…'}</a> <small>{box.one('desk', item.desk)?.name}{item.waits ? `, ${put(t.waits, { time: forLong(now - item.waits, lang) }).toLowerCase()}` : ''}</small></b>
      {item.promised ? <label><em>{t.promised}</em><textarea className="cv-text" rows={1} value={item.promised} onChange={(event) => { const promised = event.target.value; box.quietly(() => changeItem(box, one, item.id, { promised })) }} /></label> : null}
      {item.said ? <p><em>{t.said}</em> {item.said}</p> : null}
    </div>
    <div className="cv-owner">{item.promised ? <button type="button" className="ws-quiet" aria-pressed={!!item.kept} onClick={() => changeItem(box, one, item.id, { kept: !item.kept })}><Check aria-hidden="true" />{t.kept}</button> : null}
      {item.kept ? null : <Pop label={t.owner} align="end" trigger={<button type="button" className="cv-who" data-needs={needs || undefined} aria-label={`${t.owner}: ${owner?.name ?? t.nobody}`}>{owner ? <Face name={owner.name} src={owner.photo} size={24} /> : <UserPlus aria-hidden="true" />}<span>{owner ? called(owner) : t.pick}</span><ChevronDown aria-hidden="true" /></button>}>{(close) => <PickList label={t.owner} items={[...people.values()].filter((each) => works(each) && !each.agent).sort((a, z) => Number(one.to.includes(z.id)) - Number(one.to.includes(a.id)) || a.name.localeCompare(z.name)).map((each) => ({ id: each.id, label: each.name, line: each.role, mark: <Face name={each.name} src={each.photo} size={28} /> }))} chosen={item.owner ? [item.owner] : []} onPick={(owner) => { changeItem(box, one, item.id, { owner }); close() }} />}</Pop>}</div>
  </li>
}
function Sent({ one }: { one: Handover }) {
  const box = useBox(), t = useT(), own = floorOf(box, one.sent!).people.find((each) => each.person.id === one.from)?.sum, all = !!own && own.due >= PERFECT && own.inTime === own.due
  return <div className="cv-sent">{all ? <Award name="perfect-shift" size={96} /> : <Moment name="shift-handed-over" size={120} />}<h2>{all ? t.perfect : t.sent}</h2><p>{t.sentLine}</p><small>{put(t.sentAt, { time: clockOf(one.sent!, zoneOf(box)) })}</small><Button variant="secondary" onClick={() => go('cover', 'me')}>{t.back}</Button></div>
}
