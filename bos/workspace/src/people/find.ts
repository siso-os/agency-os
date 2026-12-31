// origin: siso build. Open the same conversation as Write on a profile. Never send a message.
import { MessageCircle } from 'lucide-react'
import type { Box } from '../base/box.ts'
import type { Person } from '../base/model.ts'
import { to } from '../base/words.ts'
import { copyLink } from '../find-link.ts'
import type { FindAction } from '../modules.tsx'
import { pageOn } from '../roles/api.ts'
import { directRoom } from '../talk/api.ts'

export function personActions(box: Box, person: Person, lang: 'en' | 'vi', chatOpen = true): FindAction[] {
  const vi = lang === 'vi', who = box.me, id = person.id
  const visible = () => box.me === who && !!box.one('person', who) && !box.one('person', who)?.left && box.one('person', id)?.name === person.name && pageOn(box, 'people')
  const chat = () => chatOpen && visible() && id !== who && !box.still && !box.one('person', id)?.left && !person.agent && pageOn(box, 'talk')
  if (!visible()) return []
  const copy = copyLink(to('people', id), vi, visible)
  if (!chat()) return [copy]
  return [{ id: 'message', icon: MessageCircle, label: vi ? 'Nhắn tin' : 'Message', primary: true, run: async () => {
    if (!chat()) throw Error(vi ? 'Không thể mở cuộc trò chuyện này' : 'Chat is no longer available')
    const before = box.saving, room = directRoom(box, id), saved = await box.settled()
    if (before !== saved && saved.state === 'refused') throw Error(saved.why)
    if (!chat() || !box.one('room', room.id)) throw Error(vi ? 'Không thể mở cuộc trò chuyện này' : 'Chat is no longer available')
    return { words: vi ? `Đã mở trò chuyện với ${person.name}` : `Chat with ${person.name} opened`, open: to('talk', room.id) }
  } }, copy]
}
