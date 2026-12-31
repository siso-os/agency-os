// origin: siso build. What of safety waits for somebody: a call nobody answered yet, and a case that is still open the day after. Fetched only where there is one.
import type { Box } from '../base/box.ts'
import { called } from '../base/called.ts'
import type { Lang } from '../base/model.ts'
import { to } from '../base/words.ts'
import type { Ask } from '../modules.tsx'
import { signSays, stateOf } from './acts.ts'

const DAY = 86_400_000
export function asksOf(box: Box, lang: Lang, now = Date.now()): Ask[] {
  const t = (en: string, vi: string) => (lang === 'vi' ? vi : en)
  return box.all('incident').flatMap((one): Ask[] => {
    if (one.closed || one.who === box.me || !one.called.includes(box.me)) return []
    const name = called(box.one('person', one.who)), { is } = stateOf(one), href = to('care', 'case', one.id), mine = one.steps.some((each) => each.by === box.me)
    if (one.drill) return is === 'calling' ? [{ id: one.id, at: one.at, by: one.who, title: t(`Drill: ${name} tries the help button`, `Diễn tập: ${name} thử nút gọi giúp`), line: t('Nothing has happened', 'Không có gì xảy ra'), href }] : []
    if (one.how === 'button' && is === 'calling') return [{ id: one.id, need: 'harm', at: one.at, until: now + DAY, by: one.who, title: t(`${name} needs help now`, `${name} cần giúp ngay`), line: t('Nobody has seen it yet', 'Chưa ai thấy'), href }]
    if (one.how === 'signs' && !mine) return [{ id: one.id, need: 'harm', at: one.at, until: now + DAY, title: t(`Something is not right in a talk with ${name}`, `Có điều không ổn trong cuộc trò chuyện của ${name}`), line: (one.signs ?? []).map((each) => signSays(each, lang)).join(', '), href }]
    return one.at < now - DAY && mine ? [{ id: one.id, at: one.at, title: t(`Still open: ${name}`, `Chưa đóng: ${name}`), line: t('Close it with a sentence', 'Đóng lại bằng một câu'), href }] : []
  })
}
