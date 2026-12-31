// origin: siso build. What a room is called and what is new in it, plus writing into it.
import type { Box } from '../base/box.ts'
import { newId, type Message, type Room } from '../base/model.ts'
import { folded, leftNote } from './note.ts'
import { hears } from './room-read.ts'
import { carriedIn, stands } from './stands.ts'

export { directRoom, hears, insideOf, isQuiet, outsideOf, roomName, seesRoom, unreadIn } from './room-read.ts'

/** Something said. An address in it is carried along as a card; whoever is named is told, and in a thread whoever has written there.
 *  `more` is what it carries besides, or the question it asks. */
export function sayIn(box: Box, room: Room, words: string, under?: string, files?: string[], more: Partial<Message> = {}): Message {
  const met = carriedIn(words), carries = more.carries ?? (met && box.one(met.of, met.id.split('~')[0]) ? met : undefined), at = Date.now(), by = more.by ?? box.me
  return box.together(() => {
    const message = box.put('message', { id: newId(), room: room.id, by: box.me, at, words, marks: {}, ...(under ? { under } : {}), ...(files?.length ? { files } : {}), ...more, ...(carries ? { carries, as: stands(box, carries)?.key } : {}) })
    const told = new Set([...words.matchAll(/@\[person:([^\]]+)\]/g)].map((one) => one[1]!))
    if (folded(message) && room.kind === 'direct') for (const id of room.people) told.add(id)
    if (under) for (const one of box.all('message')) if (one.id === under || one.under === under) told.add(one.by)
    for (const id of told) if (id !== by && box.one('person', id) && hears(box, room, id)) box.put('notice', { id: newId(), to: id, by, at, words: folded(message) ? leftNote(box.one('house', 'house')?.lang) : words.slice(0, 80), on: { of: 'room', id: room.id, at: message.id } })
    return message
  })
}
