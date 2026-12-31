// origin: siso build. The talk module: rooms and people at the left, the room in the middle, an answer thread at the right.
// talk/<room>, talk/<room>/<thread>, and either with /at/<message> to stand at one message.
import { CatchButton } from './catch-button.tsx'
import { BarContext } from '../base/bar.ts'
import { createPortal } from 'react-dom'
import { Suspense, useContext, useState } from 'react'
import { RoomAction } from './room-action.tsx'
import { Search, BellOff, Clock, Hash, LockKeyhole, LogOut, PanelLeft, Pencil, Pin, Plus, UserPlus, X } from 'lucide-react'
import { Button, Switch } from '@siso-blocks/bos/ui'
import { Who } from '../agents/face.tsx'
import { useAll, useBox, usePeople } from '../base/box.ts'
import { hrefOf, nameOf } from '../base/links.ts'
import { newId, type Room } from '../base/model.ts'
import { NotHere } from '../base/nothing.tsx'
import { Faces } from '../base/parts.tsx'
import { Pop, byFinger } from '../base/pop.tsx'
import { count, go, to, when, words } from '../base/words.ts'
import { PickPerson } from '../tables/fields.tsx'
import { draftAt, namesOut, useHasDraft } from './draft.ts'
import LaterPage, { useWaiting } from './later.tsx'
import { Talk } from './room.tsx'
import { useLive, useSpots } from '../live/live.ts'
import { TalkHere, Talking } from '../voice/bits.tsx'
import { late } from '../base/late.ts'
import { usePhone } from '../base/turn.ts'
import { Settle } from './settle.tsx'
import { directRoom, insideOf, isQuiet, roomName, seesRoom, unreadIn } from './rooms.ts'
import './talk.css'

const AllTalks = late(() => import('./all.tsx')), Stage = late(() => import('../voice/stage.tsx'))
const useT = words(
  { find:'Find in this conversation', rooms: 'Rooms', gone: 'This room is not here', direct: 'People', others: 'Rooms you are not in', add: 'New room', write: 'Write to someone', make: 'Make the room', name: 'What is it about?', thread: 'Answers', shut: 'Close', pinned: 'Pinned', people: 'person|people', none: 'No rooms yet', half: 'Not sent yet', called: 'Name', about: 'What it is for', only: 'Only for the people in it', muted: 'Muted', quiet: 'Quiet for me', inside: 'In this room', bring: 'Bring someone in', out: 'Take out', leave: 'Leave the room', whole: 'About this room', waiting: 'Waiting' },
  { find:'Tìm trong cuộc trò chuyện', rooms: 'Phòng', gone: 'Không có phòng này', direct: 'Người', others: 'Phòng bạn chưa vào', add: 'Phòng mới', write: 'Nhắn cho ai đó', make: 'Tạo phòng', name: 'Phòng này về việc gì?', thread: 'Câu trả lời', shut: 'Đóng', pinned: 'Đã ghim', people: 'người', none: 'Chưa có phòng', half: 'Chưa gửi', called: 'Tên', about: 'Dùng để làm gì', only: 'Chỉ dành cho người trong phòng', muted: 'Đã tắt báo', quiet: 'Tắt báo cho tôi', inside: 'Trong phòng này', bring: 'Mời thêm người', out: 'Đưa ra', leave: 'Rời phòng', whole: 'Về phòng này', waiting: 'Đang chờ' },
)
function RoomLine({ room, on }: { room: Room; on: boolean }) {
  const box = useBox(), t = useT(), people = usePeople(), fresh = insideOf(box, room).includes(box.me) ? unreadIn(box, room) : 0, quiet = isQuiet(room, box.me), inside = useSpots(), here = useLive().on, half = useHasDraft(draftAt(box.me, room.id)) && !on, other = people.get(room.people.find((id) => id !== box.me) ?? '')
  return <li><RoomAction room={room}><a href={to('talk', room.id)} aria-current={on ? 'page' : undefined} data-fresh={(fresh > 0 && !quiet) || undefined} data-quiet={quiet || undefined}>{room.kind === 'direct' ? <span className="ws-here" data-now={other?.presence === 'busy' || !here ? other?.presence : inside.some((one) => one.who === other?.id) ? 'here' : 'away'}><Who person={other} size={24} /></span> : room.closed ? <LockKeyhole aria-hidden="true" /> : <Hash aria-hidden="true" />}<span>{roomName(room, box.me, people)}</span>{quiet ? <BellOff aria-label={t.muted} className="ws-half" /> : null}{half ? <Pencil className="ws-half" aria-label={t.half} /> : null}{fresh && !on ? quiet ? <i aria-hidden="true" /> : <b>{fresh}</b> : null}</a></RoomAction><Talking room={room.id} /></li>
}
export function NewRoom({ onDone }: { onDone: () => void }) {
  const box = useBox(), t = useT()
  return <form className="ws-field-form" onSubmit={(event) => { event.preventDefault(); const data = new FormData(event.currentTarget), name = String(data.get('name') ?? '').trim(), closed = data.has('only'); if (!name) return; const room = box.put('room', { id: newId(), name, kind: 'room', people: closed ? [box.me] : box.all('person').map((one) => one.id), order: Date.now(), read: {}, ...(closed ? { closed } : {}) }); onDone(); go('talk', room.id) }}><input autoFocus={!byFinger()} name="name" className="ws-box" placeholder={t.name} aria-label={t.name} /><Switch className="ws-room-switch" name="only" label={t.only} /><footer><Button type="submit" size="sm">{t.make}</Button></footer></form>
}
export function RoomList({ current }: { current?: string }) {
  useAll('notice')
  const box = useBox(), t = useT(), rooms = [...useAll('room')].sort((a, z) => a.order - z.order), mine = rooms.filter((one) => one.kind === 'room' && insideOf(box, one).includes(box.me)), others = rooms.filter((one) => one.kind === 'room' && !one.closed && !mine.includes(one)), last = new Map<string, number>()
  for (const one of useAll('message')) last.set(one.room, Math.max(one.at, last.get(one.room) ?? 0))
  const direct = rooms.filter((one) => one.kind === 'direct' && one.people.includes(box.me)).sort((a, z) => (last.get(z.id) ?? z.order) - (last.get(a.id) ?? a.order)), waits = useWaiting().length, line = (room: Room) => <RoomLine key={room.id} room={room} on={room.id === current} />
  return (
    <nav className="ws-tree ws-rooms" aria-label={t.rooms}>
      <CatchButton/>
      {waits || current === 'later' ? <section><ul><li><a href={to('talk', 'later')} aria-current={current === 'later' ? 'page' : undefined}><Clock aria-hidden="true" /><span>{t.waiting}</span><small>{waits || null}</small></a></li></ul></section> : null}
      <section><h2>{t.rooms}<Pop label={t.add} trigger={<button type="button" aria-label={t.add}><Plus aria-hidden="true" /></button>}>{(close) => <NewRoom onDone={close} />}</Pop></h2><ul>{mine.map(line)}</ul></section>
      <section><h2>{t.direct}<Pop label={t.write} trigger={<button type="button" aria-label={t.write}><Plus aria-hidden="true" /></button>}>{(close) => <PickPerson label={t.write} chosen={[]} onPick={(id) => { close(); go('talk', directRoom(box, id).id) }} />}</Pop></h2><ul>{direct.map(line)}</ul></section>
      {others.length ? <section><h2>{t.others}</h2><ul>{others.map(line)}</ul></section> : null}
    </nav>
  )
}
/** Everything about a room that is not what is said in it. */
function AboutRoom({ room, onLeft }: { room: Room; onLeft: () => void }) {
  const box = useBox(), t = useT(), people = usePeople(), inside = insideOf(box, room), all = room.id === 'everyone', set = (part: Partial<Room>) => box.patch('room', room.id, part), quiet = isQuiet(room, box.me)
  return (
    <div className="ws-room-about">
      <label>{t.called}<input className="ws-box" defaultValue={room.name} onBlur={(event) => { const name = event.target.value.trim(); if (name && name !== room.name) set({ name }) }} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur() }} /></label>
      <label>{t.about}<input className="ws-box" defaultValue={room.about ?? ''} onBlur={(event) => { const about = event.target.value.trim(); if (about !== (room.about ?? '')) set({ about: about || undefined }) }} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur() }} /></label>
      <Switch className="ws-room-switch" label={t.quiet} checked={quiet} onCheckedChange={(on) => box.quietly(() => set({ hush: { ...room.hush, [box.me]: on } }))} />
      {all ? null : <Switch className="ws-room-switch" label={t.only} checked={!!room.closed} onCheckedChange={(on) => set({ closed: on || undefined })} />}
      <h3>{t.inside}{all ? null : <Pop label={t.bring} align="end" trigger={<button type="button"><UserPlus aria-hidden="true" />{t.bring}</button>}>{() => <PickPerson label={t.bring} chosen={inside} onPick={(id) => set({ people: inside.includes(id) ? inside.filter((one) => one !== id) : [...inside, id] })} />}</Pop>}</h3>
      <ul>{inside.map((id) => { const one = people.get(id); return one ? <li key={id}><Who person={one} size={28} /><span className="ws-room-who"><b>{one.name}</b><small>{one.role}</small></span>{all || id === box.me ? null : <button type="button" aria-label={`${t.out}: ${one.name}`} title={t.out} onClick={() => set({ people: inside.filter((who) => who !== id) })}><X aria-hidden="true" /></button>}</li> : null })}</ul>
      {all || !inside.includes(box.me) ? null : <button type="button" className="ws-quiet" onClick={() => { set({ people: inside.filter((who) => who !== box.me) }); onLeft() }}><LogOut aria-hidden="true" />{t.leave}</button>}
    </div>
  )
}
export default function TalkPage({ path: [id, ...rest] }: { path: string[] }) {
  const box = useBox(), t = useT(), people = usePeople(), rooms = [...useAll('room')].filter((one) => seesRoom(one, box.me)).sort((a, z) => a.order - z.order), messages = useAll('message'), room = rooms.find((one) => one.id === id) ?? rooms.find((one) => insideOf(box, one).includes(box.me)) ?? rooms[0], [drawn, setDrawn] = useState(''), thread = rest[0] === 'at' ? undefined : rest[0], at = rest[rest.indexOf('at') + 1], stand = rest.includes('at') ? at : undefined, pinned = room ? messages.filter((one) => one.room === room.id && one.pinned).sort((a, z) => z.at - a.at) : []
  const bar = useContext(BarContext), phone = usePhone(), [finding,find] = useState('')
  if (phone && !id) return <AllTalks />
  if (id && id !== 'later' && !rooms.some((one) => one.id === id)) return <NotHere title={t.gone} back={['talk']} backLabel={t.rooms} />
  if (!room) return <p className="ws-none">{t.none}</p>
  if (id === 'later') return <div className="ws-docs ws-talk" data-tree={drawn === 'later' ? 'open' : undefined}><RoomList current="later" /><button type="button" className="ws-veil" tabIndex={-1} aria-hidden="true" onClick={() => setDrawn('')} /><LaterPage menu={<button type="button" className="ws-only-phone" aria-label={t.rooms} onClick={() => setDrawn('later')}><PanelLeft aria-hidden="true" /></button>} /></div>
  if (thread === 'voice') return <div className="ws-docs"><RoomList current={room.id} /><Suspense fallback={null}><Stage key={room.id} room={room} /></Suspense></div>
  const other = people.get(room.people.find((one) => one !== box.me) ?? ''), inside = insideOf(box, room)
  const inBar = phone && !thread && bar?.low && bar.name && bar.does && bar.everywhere
  const title = <div><h1>{roomName(room, box.me, people)}</h1><p>{room.about ?? (room.kind === 'direct' ? other?.role : null)}</p></div>
  const search = <button type="button" className="ws-tool" aria-label={t.find} title={t.find} onClick={()=>find(room.id)}><Search aria-hidden="true"/></button>
  const tools = <><TalkHere room={room} />
          {pinned.length ? <Pop label={t.pinned} align="end" className="ws-pop-wide" trigger={<button type="button" className="ws-tool" aria-label={`${t.pinned} ${pinned.length}`}><Pin aria-hidden="true" />{pinned.length}</button>}>{(close) => <ul className="ws-pins">{pinned.map((one) => { const by = people.get(one.by); return <li key={one.id}><a href={hrefOf(box, { of: 'room', id: room.id, at: one.id })} onClick={close}><Who person={by} size={28} /><span><b>{by?.name}</b><time>{when(one.at)}</time><p>{namesOut(one.words, nameOf(box)).words || one.files?.map((id) => box.one('file', id)?.name).join(', ')}</p></span></a></li> })}</ul>}</Pop> : null}
          {room.kind === 'room' ? <Pop key={room.id} label={t.whole} align="end" className="ws-pop-wide" trigger={<button type="button" className="ws-room-people" aria-label={`${t.whole}, ${count(inside.length, t.people)}`}><Faces ids={inside} size={26} most={5} /><small>{count(inside.length, t.people)}</small></button>}>{(close) => <AboutRoom room={room} onLeft={() => { close(); go('talk') }} />}</Pop> : null}</>
  return (
    <div className="ws-docs ws-talk" data-tree={drawn === room.id ? 'open' : undefined} data-thread={thread ? '' : undefined}>
      <RoomList current={room.id} /><button type="button" className="ws-veil" tabIndex={-1} aria-hidden="true" onClick={() => setDrawn('')} />
      <section className="ws-talk-main" aria-label={roomName(room, box.me, people)}>
        {inBar ? <>
          {createPortal(<div className="ws-room-title">{title}</div>,bar.name!)}
          {createPortal(<div className="ws-room-actions">{tools}{search}</div>,bar.does!)}
        </> : <header><button type="button" className="ws-only-phone" aria-label={t.rooms} onClick={() => setDrawn(room.id)}><PanelLeft aria-hidden="true" /></button>{room.kind === 'direct' && other ? <a href={hrefOf(box, { of: 'person', id: other.id })}><Who person={other} size={34} /></a> : room.closed ? <LockKeyhole aria-hidden="true" /> : <Hash aria-hidden="true" />}{title}{search}{tools}</header>}
        <Talk finding={finding===room.id ? ()=>find('') : undefined} key={`${room.id} ${thread ? '' : (stand ?? '')}`} room={room} at={thread ? thread : stand} onThread={(message) => go('talk', room.id, message)} />
      </section>
      {thread ? <aside className="ws-thread" aria-label={t.thread}><header><h2>{t.thread}</h2><Settle room={room} thread={thread} /><button type="button" aria-label={t.shut} onClick={() => go('talk', room.id)}><X aria-hidden="true" /></button></header><Talk key={`${thread} ${stand ?? ''}`} room={room} under={thread} at={stand} /></aside> : null}
    </div>
  )
}
