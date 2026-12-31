// origin: siso build. What of the coach waits for somebody: a second look they were asked for, looks for this week, a week that is up, something new to read.
import type { Box } from '../base/box.ts'
import { called } from '../base/called.ts'
import type { Lang } from '../base/model.ts'
import { to } from '../base/words.ts'
import type { Ask } from '../modules.tsx'
import { isDue, lineOfFocus } from './focus.ts'
import { focusOf, mayLook } from './may.ts'
import { picksFor } from './pick.ts'
import { allStanding, keyIn } from './score.ts'

export function asksOf(box: Box, lang: Lang, now = Date.now()): Ask[] {
  const t = (en: string, vi: string) => (lang === 'vi' ? vi : en), nameOf = (id: string) => called(box.one('person', id)) || '…', picks = box.all('rubric').some((one) => !one.off) ? picksFor(box, box.me, now) : [], asked = picks.filter((one) => one.why === 'asked' || one.why === 'again'), rest = picks.filter((one) => !asked.includes(one)), first = rest[0], focus = focusOf(box, box.me), line = focus && lineOfFocus(box, focus), fresh = allStanding(box, box.me).filter((one) => !one.seen)
  return [
    ...asked.map((one): Ask => ({ id: `coach-${one.key}`, at: one.at, title: one.why === 'asked' ? t(`Look at one of ${nameOf(one.who)}’s too`, `Cùng xem một việc của ${nameOf(one.who)}`) : t(`${nameOf(one.who)} asks for a second look`, `${nameOf(one.who)} xin xem lại`), href: to('coach', one.key) })),
    ...(first ? [{ id: 'coach-pile', need: 'rest' as const, at: first.at, title: rest.length === 1 ? t('One piece of work to look at', 'Có một việc cần xem') : t(`${rest.length} pieces of work to look at`, `Có ${rest.length} việc cần xem`), line: t('About half a minute each', 'Mỗi cái chừng nửa phút'), href: to('coach') }] : []),
    ...box.all('focus').filter((one) => isDue(box, one, now) && mayLook(box, box.me, one.who)).map((one): Ask => ({ id: `coach-${one.id}`, at: one.at, title: t(`${nameOf(one.who)}’s week is up`, `Đã hết một tuần của ${nameOf(one.who)}`), ...(lineOfFocus(box, one) ? { line: lineOfFocus(box, one)!.words } : {}), href: to('coach', 'who', one.who) })),
    ...fresh.map((one): Ask => ({ id: `coach-${one.id}`, need: 'rest', at: one.done!, by: one.judge, title: t(`${nameOf(one.judge)} looked at your work`, `${nameOf(one.judge)} đã xem việc của bạn`), ...(line ? { line: line.words } : {}), href: to('coach', keyIn(one)) })),
  ]
}
