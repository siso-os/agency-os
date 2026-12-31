// origin: siso build. What a customer still has to hear from us: that their visit is near, that we run late, that a time came free. It goes
// by itself only while they are writing with us on WhatsApp; else it stands on a list, ready to be sent from somebody's own phone.
import type { Box } from '../base/box.ts'
import type { Thread, ToldOf, Visit } from '../base/model.ts'
import { HOUR } from '../calendar/times.ts'
import { answer, calledBy, isFree } from '../inbox/threads.ts'
import { isLive, standing } from '../outside/asks.ts'
import { offerOf } from './free.ts'
import { clockIn } from '../outside/say.ts'

export interface Due { visit: Visit; what: ToldOf; /** Which one of them it is: the hour, the delay, the free time. */ of: number; thread: Thread; words: string; way: 'talk' | 'hand' | 'stop' }
/** On the chat of a website nobody is rung: whoever booked there is reached by the number or the address they left. */
const wayTo = (thread: Thread, now: number): Due['way'] => (thread.stop ? 'stop' : thread.wire === 'whatsapp' && isFree(thread, now) ? 'talk' : 'hand')
/** Anybody can type a name while they book, and a number that is not theirs: no address, number or advertisement travels in it under our name. */
export const nameFor = (typed: string) => { const name = calledBy(typed.replace(/\s+/g, ' ')); return name.length > 40 || /[/:@\\<>]|\d{3}|\p{L}{2,}\.\p{L}{2,}/u.test(typed) ? '' : name }
/** `link` makes the address of their page out of its key. Without one the words stand alone. */
export function toTell(box: Box, now = Date.now(), link?: (key: string) => string): Due[] {
  const house = box.one('house', 'house')!, vi = house.lang === 'vi', out: Due[] = []
  for (const kept of box.all('visit')) {
    const visit = standing(box, kept), offer = offerOf(box, visit), thread = box.one('thread', visit.thread)
    if (!offer || !thread) continue
    const page = link ? ` ${link(visit.key)}` : '', name = nameFor(visit.name), hello = vi ? `Chào ${name || 'bạn'}, ${house.name} đây.` : `Hello${name ? ` ${name}` : ''}, this is ${house.name}.`
    const add = (what: ToldOf, of: number, words: string) => { if (visit.told?.[what] !== of) out.push({ visit, what, of, thread, words: `${hello} ${words}${page}`, way: wayTo(thread, now) }) }
    if (visit.state === 'waits') { if (visit.held && visit.held.until > now) add('held', visit.held.at, vi ? `Có giờ trống: ${offer.name}, ${clockIn(box, visit.held.at)}. Giữ cho bạn đến ${clockIn(box, visit.held.until).split(' ').at(-1)}.` : `A time came free: ${offer.name}, ${clockIn(box, visit.held.at)}. It is yours until ${clockIn(box, visit.held.until).split(' ').at(-1)}.`); continue }
    if (!isLive(visit) || visit.state !== 'yes' || visit.end <= now) continue
    if (visit.late?.by === 'us' && visit.start > now - 2 * HOUR) add('late', visit.late.at, vi ? `Chúng tôi trễ khoảng ${visit.late.minutes} phút. Xin lỗi bạn.` : `We are running about ${visit.late.minutes} minutes late. Sorry.`)
    // Whoever booked after the word would have gone knows it still.
    const from = visit.start - (offer.remind ?? 0) * HOUR
    if (offer.remind && now >= from && now < visit.start && visit.at < from) add('remind', visit.start, vi ? `Hẹn gặp bạn: ${offer.name}, ${clockIn(box, visit.start)}. Không đến được? Bạn đổi hoặc huỷ tại đây:` : `See you soon: ${offer.name}, ${clockIn(box, visit.start)}. Can’t make it? Move it or call it off here:`)
  }
  return out.sort((a, z) => (a.visit.held?.until ?? a.visit.start) - (z.visit.held?.until ?? z.visit.start))
}
/** Said, by a press or from somebody's own phone. */
export const wasTold = (box: Box, { visit, what, of }: Pick<Due, 'visit' | 'what' | 'of'>) => { const now = box.one('visit', visit.id); if (now) box.patch('visit', now.id, { told: { ...now.told, [what]: of } }) }
export function sendIt(box: Box, one: Due, by: string) { box.together(() => { answer(box, box.one('thread', one.thread.id)!, { id: `${one.what}.${one.visit.id}.${one.of}`, words: one.words }, by); wasTold(box, one) }) }
/** What may go by itself, goes. */
export function tellDue(box: Box, now = Date.now(), link?: (key: string) => string): number { const all = toTell(box, now, link).filter((one) => one.way === 'talk'); for (const one of all) sendIt(box, one, one.visit.who ?? box.one('offer', one.visit.offer)!.by); return all.length }
