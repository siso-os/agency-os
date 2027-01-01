// origin: siso build. Send it later, see it again: the moments to choose from (the first is when somebody who is away works again), what
// waits in this room as it will read, and everything that waits, on one page.
import { useState, type ReactNode } from 'react'
import { AlarmClock, CalendarOff, Clock, CornerUpLeft, Hash, Pencil, SendHorizontal, X } from 'lucide-react'
import { Button, WhenBox } from '@siso-blocks/bos/ui'
import { useNow } from '@siso-blocks/bos'
import { Who } from '../agents/face.tsx'
import { useAll, useBox, useMe, usePeople } from '../base/box.ts'
import { hrefOf, nameOf } from '../base/links.ts'
import type { Later, Message, Person, Room } from '../base/model.ts'
import { clock, daysTo, go, to, words } from '../base/words.ts'
import { offOn } from '../calendar/free.ts'
import { moments } from '../calendar/moments.ts'
import { say } from '../calendar/say.ts'
import { dayIn, zoneOf } from '../calendar/times.ts'
import { draftAt, keepDraft, namesOut } from './draft.ts'
import { dueOf, goOut, remind, worksFrom } from './later.ts'
import { roomName } from './rooms.ts'
import { Files } from './files.tsx'
import { Words } from './said.tsx'
import './later.css'
import { called } from '../base/called.ts'

const useT = words(
  { hour: 'In an hour', evening: 'This evening', tomorrow: 'Tomorrow', monday: 'Monday', back: 'When {who} is back', starts: 'When {who} starts work', own: 'Another time', set: 'Set', today: 'today', next: 'tomorrow', goes: 'Goes out', again: 'You see it again', now: 'Send now', change: 'Change', out: 'Take away', waiting: 'Waiting', none: 'Nothing waits. The clock beside Send keeps a message until its moment.', said: 'To be sent', seen: 'To see again', off: 'is off, back', then: 'Send it then' },
  { hour: 'Một giờ nữa', evening: 'Tối nay', tomorrow: 'Ngày mai', monday: 'Thứ hai', back: 'Khi {who} đi làm lại', starts: 'Khi {who} vào làm', own: 'Lúc khác', set: 'Đặt', today: 'hôm nay', next: 'ngày mai', goes: 'Gửi', again: 'Nhắc bạn', now: 'Gửi ngay', change: 'Sửa', out: 'Bỏ', waiting: 'Đang chờ', none: 'Không có gì đang chờ. Bấm đồng hồ cạnh nút gửi để hẹn giờ.', said: 'Sẽ gửi', seen: 'Xem lại', off: 'nghỉ, đi làm lại', then: 'Gửi lúc đó' },
)
const first = (one: Person | undefined, lang?: 'en' | 'vi') => called(one, lang)
/** "tomorrow 09:00", and further off with its day. */
function useMoment() { const t = useT(); return (at: number) => { const far = daysTo(at); return `${far === 0 ? t.today : far === 1 ? t.next : say(at, { weekday: 'short', day: 'numeric', month: 'short' })} ${clock(at)}` } }
/** People this would reach at a bad moment: away, or not at work where they are. */
export function useAwayNow(ids: string[]): { one: Person; off: boolean; from: number }[] {
  const box = useBox(), people = usePeople(), now = useNow(60_000); useAll('leave')
  return [...new Set(ids)].flatMap((id) => { const one = people.get(id); if (!one || one.agent || one.left || id === box.me) return []; const from = worksFrom(box, one, now); return from && from > now + 60_000 ? [{ one, off: offOn(box, one, dayIn(now, zoneOf(box))), from }] : [] })
}
/** The moments, as a list to press. */
export function Moments({ who = [], onPick }: { /** Who it is for: when they work again comes first. */ who?: string[]; onPick: (due: number, back?: string) => void }) {
  const box = useBox(), t = useT(), now = useNow(60_000), away = useAwayNow(who), moment = useMoment(), [own, setOwn] = useState(false), local = (at: number) => new Date(at - new Date(at).getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
  if (own) return <form className="ws-when-own" onSubmit={(event) => { event.preventDefault(); const at = new Date(String(new FormData(event.currentTarget).get('at'))).getTime(); if (at > Date.now()) onPick(at) }}><WhenBox autoFocus required name="at" className="ws-box" aria-label={t.own} min={local(now)} defaultValue={local(moments(now).find(([id]) => id === 'tomorrow')![1])} /><Button type="submit" size="sm">{t.set}</Button></form>
  return <>
    {away.map(({ one, off, from }) => <button key={one.id} type="button" className="ws-when-back" onClick={() => onPick(from, one.id)}><Who person={one} size={24} /><span>{(off ? t.back : t.starts).replace('{who}', first(one, box.one('house', 'house')?.lang))}</span><small>{moment(from)}</small></button>)}
    {moments(now).map(([id, at]) => <button key={id} type="button" onClick={() => onPick(at)}><span>{t[id]}</span><small>{clock(at)}</small></button>)}
    <button type="button" onClick={() => setOwn(true)}><span>{t.own}</span></button>
  </>
}
/** When it goes, and why then. */
function Due({ one }: { one: Later }) {
  const box = useBox(), t = useT(), moment = useMoment(), now = useNow(60_000); useAll('leave')
  const who = one.back ? box.one('person', one.back) : undefined, due = dueOf(box, one, now)
  return <span className="ws-goes">{one.of ? <AlarmClock aria-hidden="true" /> : <Clock aria-hidden="true" />}{one.of ? t.again : t.goes} {moment(Math.max(due, now))}{who ? <em>{t.back.replace('{who}', first(who, box.one('house', 'house')?.lang)).replace(/^./, (one) => one.toLocaleLowerCase())}</em> : null}</span>
}
function Doing({ one, room }: { one: Later; room: Room }) {
  const box = useBox(), t = useT()
  const change = () => { keepDraft(draftAt(box.me, room.id, one.under), { ...namesOut(one.words, nameOf(box)), files: one.files }); box.drop('later', one.id); go('talk', room.id, one.under) }
  return <span className="ws-later-do">{one.of ? null : <><button type="button" className="ws-quiet" onClick={() => goOut(box, one)}><SendHorizontal aria-hidden="true" />{t.now}</button><button type="button" className="ws-quiet" onClick={change}><Pencil aria-hidden="true" />{t.change}</button></>}<button type="button" className="ws-quiet" aria-label={t.out} title={t.out} onClick={() => box.drop('later', one.id)}><X aria-hidden="true" /></button></span>
}
export const useWaiting = (): Later[] => { const box = useBox(); return useAll('later').filter((one) => one.by === box.me).sort((a, z) => dueOf(box, a) - dueOf(box, z)) }
/** What you said that is not out yet: at the end of the room, as it will stand there. */
export function Waiting({ room, under }: { room: Room; under?: string }) {
  const me = useMe(), people = [...usePeople().values()], mine = useWaiting().filter((one) => one.room === room.id && one.under === under && !one.of)
  return mine.length ? <li className="ws-unsaid"><ol>{mine.map((one) => <li key={one.id}><Who person={me} size={36} /><div>{one.words ? <Words text={one.words} people={people} /> : null}{one.files?.length ? <Files ids={one.files} /> : null}<footer><Due one={one} /><Doing one={one} room={room} /></footer></div></li>)}</ol></li> : null
}
/** Under a message you asked to see again. */
export function Again({ message }: { message: Message }) {
  const box = useBox(), t = useT(), one = useAll('later').find((each) => each.of === message.id && each.by === box.me)
  return one ? <p className="ws-again"><Due one={one} /><button type="button" aria-label={t.out} onClick={() => box.drop('later', one.id)}><X aria-hidden="true" /></button></p> : null
}
/** The moments to be reminded of a message. */
export const Remind = ({ message, onDone }: { message: Message; onDone: () => void }) => { const box = useBox(); return <Moments who={[message.by]} onPick={(due, back) => { remind(box, message, due, back); onDone() }} /> }
/** Who is not there now, and one press to have it wait for them. */
export function NotNow({ who, ready, onLater }: { who: string[]; ready: boolean; onLater: (due: number, back: string) => void }) {
  const box = useBox(), t = useT(), moment = useMoment(), off = useAwayNow(who).filter((each) => each.off), last = [...off].sort((a, z) => z.from - a.from)[0]
  return last ? <p className="ws-write-off" role="status"><CalendarOff aria-hidden="true" /><span>{off.map(({ one, from }) => `${first(one, box.one('house', 'house')?.lang)} ${t.off} ${moment(from)}`).join(', ')}</span>{ready ? <button type="button" onClick={() => onLater(last.from, last.one.id)}><Clock aria-hidden="true" />{t.then}</button> : null}</p> : null
}
/** Everything that waits, whichever room it is for. */
export default function LaterPage({ menu }: { menu?: ReactNode }) {
  const box = useBox(), t = useT(), me = useMe(), people = usePeople(), all = useWaiting(), list = [...people.values()]
  const heap = (label: string, some: Later[]) => some.length ? <section><h2>{label}</h2><ul className="ws-later-list">{some.map((one) => { const room = box.one('room', one.room); return room ? <li key={one.id}><Who person={one.of ? people.get(box.one('message', one.of)?.by ?? '') : me} size={36} /><div><a href={one.of ? hrefOf(box, { of: 'room', id: room.id, at: one.of }) : to('talk', room.id, one.under)}>{one.under ? <CornerUpLeft aria-hidden="true" /> : room.kind === 'direct' ? null : <Hash aria-hidden="true" />}{roomName(room, box.me, people)}</a><Words text={one.words} people={list} />{one.files?.length ? <Files ids={one.files} /> : null}<footer><Due one={one} /><Doing one={one} room={room} /></footer></div></li> : null })}</ul></section> : null
  return <section className="ws-talk-main ws-later" aria-label={t.waiting}><header>{menu}<Clock aria-hidden="true" /><div><h1>{t.waiting}</h1></div></header><div className="ws-room-pane">{all.length ? <>{heap(t.said, all.filter((one) => !one.of))}{heap(t.seen, all.filter((one) => one.of))}</> : <p className="ws-none">{t.none}</p>}</div></section>
}
