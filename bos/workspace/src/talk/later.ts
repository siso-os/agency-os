// origin: siso build. What waits to be said, and what somebody wants to see again: kept for its writer alone until its moment. The page
// says it (rules/watch.ts), or your server does (server/server.ts), so it goes out with the laptop shut.
import type { Box } from '../base/box.ts'
import { newId, type Later, type Message, type Person, type Room } from '../base/model.ts'
import { hoursOf, offOn } from '../calendar/free.ts'
import { DAY, dayIn, zoneOf } from '../calendar/times.ts'
import { leashOf } from '../hands/may.ts'
import { insideOf, sayIn } from './rooms.ts'

/** The first moment somebody works again: their next shift when they are on the rota, else the hours of the house on the clock where they
 *  are. Now, when they are at work; nothing when it is over a month away. */
export function worksFrom(box: Pick<Box, 'one' | 'all'>, one: Person, now = Date.now()): number | undefined {
  const zone = zoneOf(box), shift = box.all('duty').flatMap(({ told }) => (told?.who === one.id && told.end > now && !offOn(box, one, dayIn(told.start, zone)) ? [told.start] : [])).sort((a, z) => a - z)[0]
  const from = shift ?? hoursOf(box, one, now - DAY, now + 40 * DAY).find((each) => each.until > now)?.from
  return from === undefined ? undefined : Math.max(from, now)
}
/** When it goes. For somebody who is away it follows their days off: back sooner, it goes sooner. */
export function dueOf(box: Pick<Box, 'one' | 'all'>, one: Later, now = Date.now()): number { const who = one.back ? box.one('person', one.back) : undefined; return who ? (worksFrom(box, who, now) ?? one.due) : one.due }

/** Kept until then. `back`: until that person works again. */
export const sayLater = (box: Box, room: Room, due: number, words: string, { under, files, back, replyTo }: Pick<Later, 'replyTo' | 'under' | 'files' | 'back'> = {}) =>
  box.put('later', { id: newId(), by: box.me, at: Date.now(), due, room: room.id, words, ...(replyTo ? {replyTo} : {}), ...(under ? { under } : {}), ...(files?.length ? { files } : {}), ...(back ? { back } : {}) })
/** One message is brought back once: another moment takes the place of the first. */
export function remind(box: Box, message: Message, due: number, back?: string) {
  const had = box.all('later').find((one) => one.of === message.id && one.by === box.me)
  return box.put('later', { id: had?.id ?? newId(), by: box.me, at: Date.now(), due, room: message.room, words: message.words.slice(0, 140), of: message.id, ...(message.under ? { under: message.under } : {}), ...(back ? { back } : {}) })
}
/** Its moment is here: it is said as if it were written now, or stands in the bell. Whoever may no longer speak there is told so. */
export function goOut(box: Box, one: Later): void {
  const room = box.one('room', one.room), by = box.one('person', one.by), at = Date.now()
  box.together(() => {
    box.drop('later', one.id)
    if (!room || !by || by.left || by.off || (by.agent && leashOf(by, 'talk') === 'never')) return
    const under = one.under && box.one('message', one.under) ? one.under : undefined, inside = insideOf(box, room).includes(one.by)
    if (one.of) { if (box.one('message', one.of)) box.put('notice', { id: one.id, to: one.by, by: one.by, at, words: one.words, on: { of: 'room', id: room.id, at: one.of } }) }
    else if (inside && !(one.under && !under)) sayIn(box, room, one.words, under, one.files, { by: one.by, ...(one.replyTo ? {replyTo:one.replyTo} : {}) })
    else box.put('notice', { id: one.id, to: one.by, by: one.by, at, words: `${box.one('house', 'house')?.lang === 'vi' ? 'Chưa gửi được' : 'Could not be sent'}: ${one.words.slice(0, 80)}`, on: { of: 'room', id: room.id } })
  })
}
/** Everything whose moment has come. `who`: only theirs, in a page that speaks for nobody else. */
export function sayDue(box: Box, who?: string, now = Date.now()): number { const due = box.all('later').filter((one) => (!who || one.by === who) && dueOf(box, one, now) <= now); for (const one of due) box.quietly(() => goOut(box, one)); return due.length }
