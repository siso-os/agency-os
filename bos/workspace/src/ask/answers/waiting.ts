// origin: siso build. "Which customers haven't heard back?": the conversations where the last word is theirs, whoever has waited longest first.
import { fold } from '../../base/fold.ts'
import { count, to } from '../../base/words.ts'
import { heapOf, tooLong, turnsOf } from '../from.ts'
import { longSays } from '../days.ts'
import { firstOf, pick, type Answers, type Asked, type RowsPart } from '../answer.ts'

const waitingIn = ({ box, now, about }: Asked) => box.all('thread').filter((one) => heapOf(one, now) === 'open' && (!about?.customer || (about.customer.row ? one.row === about.customer.row : fold(one.who.name) === fold(about.name)))).sort((a, z) => (a.since ?? a.at) - (z.since ?? z.at))
export const waiting: Answers = {
  id: 'waiting', who: ['customer'], place: 'inbox', kinds: ['thread', 'turn'], whole: { kinds: ['thread'], own: ['Your own customers', 'Khách của riêng bạn'] }, at: ['inbox', 'talk', 'customers'],
  is: (plain, vi) => /\b(heard back|hear back|waiting (for|on) (an? )?(answer|reply|us|response)|unanswered|not (been )?(answered|replied)|need(s)? an? (answer|reply)|who('s| is| are)? waiting|(any|new) (new )?(messages|chats|emails)|(call|ring|get|write) (\w+ )?back( to)?|(have|has)( not|n't).*\b(answered|replied))\b/.test(plain) || (vi && /\b((chua|dang cho|cho)\b.*\b(tra loi|phan hoi|rep)|khach nao dang cho|tin nhan moi|can (goi|tra loi) lai)\b/.test(plain)),
  offer: (asked) => { const n = waitingIn(asked).length; return n ? { words: pick(asked.lang, 'Who is waiting for an answer?', 'Khách nào đang chờ trả lời?'), line: pick(asked.lang, count(n, 'customer|customers', asked.lang), `${n} khách`) } : undefined },
  answer: (asked) => {
    const { box, lang, now, me } = asked, w = <T,>(en: T, vi: T) => pick(lang, en, vi), all = waitingIn(asked), house = box.one('house', 'house'), long = all.filter((one) => tooLong(one, house, now)), mine = all.filter((one) => one.whose === me.id).length, turns = box.all('turn')
    const read = [{ what: w('conversation|conversations', 'cuộc trò chuyện'), n: box.all('thread').length }], from = [{ id: 'inbox', title: w('Inbox', 'Hộp thư'), href: to('inbox') }]
    if (!all.length) return { say: w('Everybody has had an answer.', 'Mọi khách đều đã được trả lời.'), read, from }
    const waits = (one: (typeof all)[number]) => longSays(now - (one.since ?? one.at), lang)
    const rows: RowsPart = { is: 'rows', ...firstOf(lang, all, 5, (one) => { const words = turnsOf(turns, one.id).findLast((each) => each.way === 'in')?.words; return [{ id: one.id, title: one.who.name, ...(words ? { line: words } : {}), value: waits(one), ...(long.includes(one) ? { tone: 'soon' as const } : {}), face: { name: one.who.name, is: 'contact' as const, ...(one.who.photo ? { photo: one.who.photo } : {}) }, href: to('inbox', one.id) }] }, { href: to('inbox'), vi: 'khách' }) }
    return { say: [w(`**${count(all.length, 'customer|customers', lang)}** ${all.length === 1 ? 'waits' : 'wait'} for an answer, ${all[0]!.who.name} the longest: ${waits(all[0]!)}.`, `**${all.length} khách** đang chờ trả lời, lâu nhất là ${all[0]!.who.name}: ${waits(all[0]!)}.`), long.length ? w(`${long.length === all.length ? 'All of them have' : `${long.length} ${long.length === 1 ? 'has' : 'have'}`} waited longer than you promise.`, `${long.length} khách đã chờ lâu hơn mức bạn đặt ra.`) : '', mine && mine < all.length ? w(`${mine} ${mine === 1 ? 'is' : 'are'} yours.`, `${mine} khách là của bạn.`) : ''].filter(Boolean).join(' '), parts: [rows], read, from }
  },
}
