// origin: siso build. Chat on a phone: the faces you write to, then every talk, the newest first, with what was said last in it.
import { RoomAction } from './room-action.tsx'
import { BellOff, Clock, Hash, LockKeyhole, Pencil, SquarePen, UserPlus } from 'lucide-react'
import { CatchButton } from './catch-button.tsx'
import { useMemo } from 'react'
import { Who } from '../agents/face.tsx'
import { useAll, useBox, useMe, usePeople } from '../base/box.ts'
import { TONE, TONES } from '../base/glyph.tsx'
import { nameOf } from '../base/links.ts'
import type { Message, Room } from '../base/model.ts'
import { Pop } from '../base/pop.tsx'
import { go, to, when, words } from '../base/words.ts'
import { useLive, useSpots } from '../live/live.ts'
import { PickPerson } from '../tables/fields.tsx'
import { Talking } from '../voice/bits.tsx'
import { draftAt, namesOut, useHasDraft } from './draft.ts'
import { useWaiting } from './later.tsx'
import { directRoom, insideOf, isQuiet, roomName, unreadIn } from './rooms.ts'
import { NewRoom } from './talk.tsx'
import './all.css'
import { called } from '../base/called.ts'

const useT = words(
  { muted: 'Muted', write: 'Write', someone: 'Write to someone', room: 'New room', you: 'You', later: 'Waiting', others: 'Rooms you are not in', half: 'Not sent yet', file: 'A file', nothing: 'Nothing said yet', new: 'new' },
  { muted: 'Đã tắt báo', write: 'Viết', someone: 'Nhắn cho ai đó', room: 'Phòng mới', you: 'Bạn', later: 'Đang chờ', others: 'Phòng bạn chưa vào', half: 'Chưa gửi', file: 'Một tệp', nothing: 'Chưa có tin nào', new: 'mới' },
)
/** Whether somebody is here now: from the lines that are open, or, with nobody connected, from what the person has set. */
const useHere = () => { const inside = useSpots(), here = useLive().on; return (id: string, set?: string) => (here ? (set === 'busy' || set === 'off' ? set : inside.some((one) => one.who === id) ? 'here' : 'away') : set) }

function Line({ room, last }: { room: Room; last?: Message }) {
  const box = useBox(), t = useT(), people = usePeople(), at = useHere(), other = room.kind === 'direct' ? people.get(room.people.find((id) => id !== box.me) ?? '') : undefined, quiet = isQuiet(room, box.me)
  const inside = insideOf(box, room).includes(box.me), fresh = inside ? unreadIn(box, room) : 0, half = useHasDraft(draftAt(box.me, room.id)), by = last && !other ? (last.by === box.me ? t.you : called(people.get(last.by), box.one('house', 'house')?.lang)) : last?.by === box.me ? t.you : undefined
  const said = last ? namesOut(last.words, nameOf(box)).words || (last.files?.length ? box.one('file', last.files[0]!)?.name ?? t.file : last.carries ? nameOf(box)(last.carries.of, last.carries.id) : '') : room.about ?? t.nothing
  const link = <a href={to('talk', room.id)}>
      {other ? <span className="ws-here" data-now={at(other.id, other.presence)}><Who person={other} size={50} /></span> : <span className="ws-all-room" style={TONE[TONES[1 + [...room.id].reduce((n, one) => n + one.charCodeAt(0), 0) % (TONES.length - 1)]!]}>{room.closed ? <LockKeyhole aria-hidden="true" /> : <Hash aria-hidden="true" />}</span>}
      <b>{roomName(room, box.me, people)}</b>
      <span className="ws-all-when">{quiet ? <BellOff aria-label={t.muted} size={14} /> : null}{last ? <time>{when(last.at)}</time> : null}</span>
      <p>{half ? <em><Pencil aria-hidden="true" />{t.half}</em> : <>{by ? <span>{by}: </span> : null}{said}</>}</p>{fresh ? <i data-quiet={quiet || undefined}>{fresh}<span className="sr-only"> {t.new}</span></i> : null}
    </a>
  return (
    <li data-fresh={(fresh > 0 && !quiet) || undefined}>
      <RoomAction room={room}>{link}</RoomAction>
      <Talking room={room.id} />
    </li>
  )
}
export default function AllTalks() {
  useAll('notice')
  const box = useBox(), t = useT(), me = useMe(), people = usePeople(), at = useHere(), rooms = useAll('room'), messages = useAll('message'), waits = useWaiting().length
  const last = useMemo(() => { const found = new Map<string, Message>(); for (const one of messages) if (!one.under && one.at >= (found.get(one.room)?.at ?? 0)) found.set(one.room, one); return found }, [messages])
  const time = (one: Room) => last.get(one.id)?.at ?? 0, mine = rooms.filter((one) => (one.kind === 'direct' ? one.people.includes(me.id) && last.has(one.id) : insideOf(box, one).includes(me.id))).sort((a, z) => time(z) - time(a) || a.order - z.order), others = rooms.filter((one) => one.kind === 'room' && !one.closed && !mine.includes(one)), spoken = (id: string) => time(rooms.find((one) => one.kind === 'direct' && one.people.includes(id) && one.people.includes(me.id)) ?? ({ id: '' } as Room))
  const faces = [...people.values()].filter((one) => one.id !== me.id && !one.left).sort((a, z) => Number(at(z.id, z.presence) === 'here') - Number(at(a.id, a.presence) === 'here') || spoken(z.id) - spoken(a.id)).slice(0, 24)
  return (
    <div className="ws-all">
      <header><CatchButton/><Pop label={t.write} align="end" className="ws-all-new" trigger={<button type="button" className="ws-do" aria-label={t.write}><SquarePen aria-hidden="true" /><span>{t.write}</span></button>}>{(close) => <><PickPerson label={t.someone} chosen={[]} onPick={(id) => { close(); go('talk', directRoom(box, id).id) }} /><h3>{t.room}</h3><NewRoom onDone={close} /></>}</Pop></header>
      <ul className="ws-all-faces" aria-label={t.someone}>{faces.map((one) => <li key={one.id}><button type="button" onClick={() => go('talk', directRoom(box, one.id).id)}><span className="ws-here" data-now={at(one.id, one.presence)}><Who person={one} size={58} /></span>{called(one, box.one('house', 'house')?.lang)}</button></li>)}
        {box.source.invite ? <li><a href={to('people')}><span className="ws-all-more"><UserPlus aria-hidden="true" /></span></a></li> : null}</ul>
      <ul className="ws-all-list">{waits ? <li><a href={to('talk', 'later')}><span className="ws-all-room" style={TONE.neutral}><Clock aria-hidden="true" /></span><b>{t.later}</b><i data-quiet="">{waits}</i></a></li> : null}{mine.map((one) => <Line key={one.id} room={one} last={last.get(one.id)} />)}</ul>
      {others.length ? <><h2>{t.others}</h2><ul className="ws-all-list">{others.map((one) => <Line key={one.id} room={one} last={last.get(one.id)} />)}</ul></> : null}
    </div>
  )
}
