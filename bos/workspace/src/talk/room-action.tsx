// origin: siso build. A person's own notification switch, shared by the two chat lists.
import type { ReactNode } from 'react'
import { BellOff, BellRing } from 'lucide-react'
import { SwipeRow, useUndo } from '@siso-blocks/bos'
import { useBox, usePeople } from '../base/box.ts'
import type { Room } from '../base/model.ts'
import { words } from '../base/words.ts'
import { insideOf, isQuiet, roomName } from './rooms.ts'

const useT = words(
  { mute: 'Mute', unmute: 'Unmute', muted: '{name} muted', unmuted: '{name} unmuted' },
  { mute: 'Tắt báo', unmute: 'Bật báo', muted: 'Đã tắt báo {name}', unmuted: 'Đã bật báo {name}' },
)

export function RoomAction({ room, children }: { room: Room; children: ReactNode }) {
  const undo = useUndo(), box = useBox(), people = usePeople(), t = useT(), quiet = isQuiet(room, box.me)
  if (!insideOf(box, room).includes(box.me) || box.still) return children
  const label = roomName(room, box.me, people), action = quiet ? t.unmute : t.mute, me = box.me
  const set = (value: boolean) => {
    const latest = box.one('room', room.id)
    if (latest && box.me === me) box.quietly(() => box.patch('room', room.id, { hush: { ...latest.hush, [me]: value } }))
  }
  return <SwipeRow commitOnPull label={label} action={action}
    icon={quiet ? <BellRing aria-hidden="true" /> : <BellOff aria-hidden="true" />}
    onAction={() => { set(!quiet); undo({ done: (quiet ? t.unmuted : t.muted).replace('{name}', () => label), back: () => set(quiet) }) }}>
    {children}
  </SwipeRow>
}
