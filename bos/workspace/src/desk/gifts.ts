// origin: siso build. A desk delivery travels as a readable direct message. No second inbox or separate copy of its text.
import type { Message, Room } from '../base/model.ts'
const prefix = { note: ['Desk note · ', 'Lời nhắn trên bàn · '], takeaway: ['Coffee for your desk', 'Cà phê trên bàn của bạn'] }
export type Gift = keyof typeof prefix
export const giftText = (kind: Gift, lang: string, text: string) => prefix[kind][Number(lang === 'vi')] + text.trim()
export function deliveries(rooms: readonly Room[], messages: readonly Message[], owner: string, viewer: string) {
  const direct = new Map(rooms.filter(r => r.kind === 'direct' && r.people.length === 2 && r.people.includes(viewer) && r.people.includes(owner)).map(r => [r.id, r]))
  return messages.flatMap(message => {
    const room = direct.get(message.room)
    if (!room || message.by === owner || !room.people.includes(message.by)) return []
    const note = prefix.note.find(p => message.words.startsWith(p))
    const kind: Gift = note ? 'note' : 'takeaway'
    if (!note && !prefix.takeaway.includes(message.words)) return []
    return [{ kind, message, text: message.words.slice(note?.length ?? 0) }]
  }).sort((a, b) => b.message.at - a.message.at)
}
