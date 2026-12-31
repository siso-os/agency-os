// origin: siso build. Their clock in words: beside ours, before somebody is rung, and in what we write to ask for an hour.
import { dateFormat, getLocale, intlLocale } from '@siso-blocks/ui'
import { words } from '../base/words.ts'
import { keepDraft } from '../talk/draft.ts'
import type { Box } from '../base/box.ts'
import type { Lang, Thread } from '../base/model.ts'
import { wall } from '../calendar/times.ts'
import { mayIRing, type There } from './there.ts'

export const useThere = words(
  { there: 'there', here: 'here', sleep: 'They are asleep', some: 'Some of the country sleeps', ask: 'Ask them where', which: 'Which clock is theirs?', offer: 'Ask for a good hour', night: 'It is {c} where {who} is', nightLine: 'Here it is {h}. A call would wake them.', perhaps: 'It may be night where {who} is', perhapsLine: 'Their country has several clocks: there it is between {a} and {b}. Ask before you ring.', wait: 'Not now', ring: 'Ring all the same' },
  { there: 'bên họ', here: 'bên mình', sleep: 'Họ đang ngủ', some: 'Một phần nước đó đang ngủ', ask: 'Hỏi họ ở đâu', which: 'Họ theo giờ nào?', offer: 'Hỏi giờ gọi tiện', night: 'Chỗ {who} đang là {c}', nightLine: 'Bên mình là {h}. Gọi bây giờ sẽ làm họ thức giấc.', perhaps: 'Chỗ {who} có thể đang là đêm', perhapsLine: 'Nước đó có nhiều múi giờ: bên họ đang từ {a} đến {b}. Hỏi trước khi gọi.', wait: 'Để sau', ring: 'Vẫn gọi' },
)
const format = (how: Intl.DateTimeFormatOptions, lang?: Lang) => dateFormat(intlLocale(lang ?? getLocale()), { ...how, timeZone: 'UTC' })
/** What a clock there shows: "03:12". */
export const hourOf = (shown: number) => format({ hour: '2-digit', minute: '2-digit' }).format(shown)
/** "03:12", or "04:10 to 09:10" where nobody knows which. */
export const clockSays = (one: There) => (one.ask ? `${hourOf(one.from)} – ${hourOf(one.to)}` : hourOf(one.from))
export const oursNow = (box: Pick<Box, 'one'>, now: number) => hourOf(wall(now, box.one('house', 'house')?.zone ?? ''))
/** The question for an hour stands in the line to answer them, for somebody to read before it goes. */
export function askHour(box: Box, thread: Thread, there: There, now = Date.now()) {
  const lang = box.one('house', 'house')?.lang ?? 'en', say = (shown: number, day: boolean) => { const hour = format({ hour: '2-digit', minute: '2-digit' }, lang).format(shown); return day ? `${format({ weekday: 'long' }, lang).format(shown)}${lang === 'vi' ? ' lúc' : ' at'} ${hour}` : hour }
  keepDraft(`${box.me}/customer/${thread.id}`, { words: mayIRing(box, there, lang, say, now), names: {} })
}
