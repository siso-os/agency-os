// origin: siso build. What people do here: give a room to a client, set a rule, turn it on and off, and let it speak. The rules are asked first; the server asks them again.
import type { Box } from '../base/box.ts'
import { newId } from '../base/model.ts'
import { heldRoom, heldRule, ranBy } from './kept.ts'
import type { RoomOf, RoomRule, RoomWhen } from './kinds.ts'
import { RoomAutomationError, type RoomAutomationErrorCode, type RoomStatus } from './model.ts'

const asked = (run: () => void): RoomAutomationErrorCode | undefined => { try { run(); return undefined } catch (error) { if (error instanceof RoomAutomationError) return error.code; throw error } }
/** The rooms somebody stands in that no client has yet. */
export const freeRooms = (box: Box) => box.all('room').filter((one) => one.kind === 'room' && !box.one('clientroom', one.id))
export const giveRoom = (box: Box, client: string, room: { id: string; name: string }, now = Date.now()) => asked(() => { box.put('clientroom', heldRoom(box.all('clientroom'), null, { id: room.id, client, name: room.name, status: 'active', changed: now, by: box.me, at: now }, box.me)) })
/** A room only for whoever is asked in, and that client's from its first minute. */
export const makeRoom = (box: Box, client: string, name: string) => { let wrong: RoomAutomationErrorCode | undefined; box.together(() => { const room = box.put('room', { id: newId(), name, kind: 'room', people: [box.me], order: Math.max(0, ...box.all('room').map((one) => one.order)) + 1, closed: true, read: {} }); wrong = giveRoom(box, client, room) }); return wrong }
export const setRoom = (box: Box, one: RoomOf, status: RoomStatus) => asked(() => { box.put('clientroom', heldRoom(box.all('clientroom'), one, { ...one, status, changed: Math.max(Date.now(), one.changed) }, box.me)) })
export const setRule = (box: Box, said: Pick<RoomRule, 'client' | 'room' | 'name' | 'when' | 'words' | 'most'>, was?: RoomRule, now = Date.now()) => asked(() => { box.put('roomrule', heldRule(box.all('clientroom'), { on: true, by: box.me, at: now, ...was, ...said, name: said.name.replace(/\s+/g, ' ').trim(), id: was?.id ?? newId(), changed: Math.max(now, was?.changed ?? 0) })) })
export const turn = (box: Box, one: RoomRule, on: boolean) => { const changed = Math.max(Date.now(), one.changed); return on ? asked(() => { box.put('roomrule', heldRule(box.all('clientroom'), { ...one, on, changed })) }) : (box.put('roomrule', { ...one, on, changed }), undefined) }

/** The words it would say now, and nothing is said. */
export function wouldSay(box: Box, rule: RoomRule, event = 'try', now = Date.now()): { words: string } | { wrong: RoomAutomationErrorCode } {
  try { return { words: ranBy(box, { id: 'try', rule: rule.id, client: rule.client, room: rule.room, event, message: 'try', by: box.me, at: now }, true).words } } catch (error) { if (error instanceof RoomAutomationError) return { wrong: error.code }; throw error }
}
/** It speaks: the message in the room and the line that says which rule did it, both or neither. */
export const run = (box: Box, rule: RoomRule, event = newId(), now = Date.now(), by = box.me) => asked(() => {
  const message = newId(), done = ranBy(box, { id: newId(), rule: rule.id, client: rule.client, room: rule.room, event, message, by, at: now })
  box.together(() => { box.put('message', { id: message, room: done.room, by, at: now, words: done.words, marks: {} }); box.put('roomrun', done) })
})
/** Something happened for a client: every rule of theirs that waits for it speaks, each in its own room. One that may not speak now is passed by; what happened stands all the same. */
export function tellRooms(box: Box, when: Exclude<RoomWhen, 'by.hand'>, client: string, event: string, as: (rule: RoomRule) => string | undefined = () => box.me): number {
  // A page with a server behind it says nothing itself: the server does (`spoken.ts`), and it would be said twice.
  if (box.source.line) return 0
  return box.all('roomrule').filter((one) => one.on && one.when === when && one.client === client).filter((one) => { const by = as(one); return !!by && run(box, one, event, Date.now(), by) === undefined }).length
}
