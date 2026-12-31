// origin: siso build. Talk beside whatever is open: one room at a time, chosen from its head.
import { CatchButton } from './catch-button.tsx'
import { useState } from 'react'
import { ChevronDown, Hash, Maximize2, X } from 'lucide-react'
import { Who } from '../agents/face.tsx'
import { useAll, useBox, usePeople } from '../base/box.ts'
import { PickList, Pop } from '../base/pop.tsx'
import { to, words } from '../base/words.ts'
import { Talk } from './room.tsx'
import { roomName, seesRoom, unreadIn } from './rooms.ts'

const useT = words({ pick: 'Choose a room', shut: 'Close', whole: 'Open the whole page', none: 'No rooms yet' }, { pick: 'Chọn phòng', shut: 'Đóng', whole: 'Mở cả trang', none: 'Chưa có phòng' })
export function Beside({ onClose }: { onClose: () => void }) {
  useAll('notice')
  const box = useBox(), t = useT(), people = usePeople(), rooms = [...useAll('room')].filter((one) => seesRoom(one, box.me)).sort((a, z) => a.order - z.order), [at, setAt] = useState<string | null>(null), room = rooms.find((one) => one.id === at) ?? rooms[0]
  if (!room) return <p className="ws-none">{t.none}</p>
  return <>
    <header><Pop label={t.pick} trigger={<button type="button" className="ws-pick-room">{room.kind === 'room' ? <Hash aria-hidden="true" /> : null}<b>{roomName(room, box.me, people)}</b><ChevronDown aria-hidden="true" /></button>}>{(close) => <PickList label={t.pick} chosen={[room.id]} onPick={(id) => { setAt(id); close() }} items={rooms.map((one) => { const other = people.get(one.people.find((id) => id !== box.me) ?? ''), fresh = unreadIn(box, one); return { id: one.id, label: roomName(one, box.me, people), line: fresh ? String(fresh) : undefined, mark: one.kind === 'direct' ? <Who person={other} size={22} /> : <Hash aria-hidden="true" /> } })} />}</Pop><a href={to('talk', room.id)} aria-label={t.whole}><Maximize2 aria-hidden="true" /></a><button type="button" aria-label={t.shut} onClick={onClose}><X aria-hidden="true" /></button></header>
    <CatchButton/>
    <Talk key={room.id} room={room} onThread={(message) => { location.hash = to('talk', room.id, message) }} />
  </>
}
