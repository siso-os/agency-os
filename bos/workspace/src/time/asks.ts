// origin: siso build. What waits for an answer in Time.
import type { Box } from '../base/box.ts'
import type { Lang } from '../base/kind.ts'
import { go, to } from '../base/words.ts'
import { minor } from '../money/sums.ts'
import type { Ask } from '../modules.tsx'
import { waitsWith } from '../base/line.ts'
import { dayAt, dayKey } from '../fields/values.ts'
import { lasts, standing as daysOf } from './allow.ts'
import { holidaySet } from './holidays.ts'
import { answerLeave, daysOn, hm, span } from './hours.ts'
import type { Leave } from './kinds.ts'

/** How long it is, and what they have left without it. */
const leaveFacts = (box: Box, one: Leave, t: (en: string, vi: string) => string): [string, string][] => {
  const left = daysOf(box, one.who, dayKey(Date.now()), one.id).left
  const house = box.one('house', 'house'), fromY = Number(one.from.slice(0, 4)), untilY = Number(one.until.slice(0, 4))
  const holidays = holidaySet(house?.off?.country, Array.from({ length: Math.max(1, untilY - fromY + 1) }, (_, n) => fromY + n))
  const long = lasts(one, house?.work?.days, undefined, holidays)
  return [[t('Days', 'Số ngày'), long ? String(long) : t('0, we are closed then', '0, hôm đó mình nghỉ')], [t('They have left', 'Còn lại'), `${left}${long > left ? t(', so this is more', ', nên đơn này vượt quá') : ''}`]]
}

export function timeAsks(box: Box, lang: Lang): Ask[] {
  const t = (en: string, vi: string) => (lang === 'vi' ? vi : en)
  return [
    ...box.all('leave').filter((one) => one.state === 'asked' && waitsWith(box, box.me, one.who, 'off')).map((one): Ask => ({
      id: one.id, at: one.at, by: one.who, title: t('Days off', 'Xin nghỉ'),
      line: [span(dayAt(one.from), dayAt(one.until)), one.half ? (one.half === 'am' ? t('morning', 'buổi sáng') : t('afternoon', 'buổi chiều')) : '', one.note].filter(Boolean).join(' · '),
      ...(one.kind === 'holiday' ? { facts: leaveFacts(box, one, t) } : {}),
      href: to('time', 'off'),
      yes: { label: t('Yes', 'Duyệt'), run: () => answerLeave(box, one, true, t('said yes to your days off', 'đã duyệt đơn nghỉ của bạn')) },
      no: { label: t('No', 'Không'), run: () => answerLeave(box, one, false, t('said no to your days off', 'chưa duyệt đơn nghỉ của bạn')) },
      refuse: (why) => answerLeave(box, one, false, t('said no to your days off', 'chưa duyệt đơn nghỉ của bạn'), why),
    })),
    ...box.all('week').filter((one) => one.state === 'sent' && waitsWith(box, box.me, one.who, 'week')).map((one): Ask => ({
      id: one.id, at: one.at, by: one.who, worth: one.pay && !one.pay.wants ? Math.abs(one.pay.sum) : Infinity,
      title: t('A week of work', 'Một tuần làm việc'),
      line: `${span(dayAt(one.monday), daysOn(dayAt(one.monday), 6))} · ${hm(one.minutes)}`,
      ...(one.pay && !one.pay.wants ? { facts: [[t('Worth', 'Tổng tiền'), minor(one.pay.sum, box.one('house', 'house')!.currency)] as [string, string]] } : {}),
      href: to('time', 'week', ...one.id.split(' ')),
      yes: { label: t('Yes', 'Duyệt'), run: () => import('../pay/week-acts.ts').then((acts) => { if (acts.sayYes(box, one.id, t('agreed your week', 'đã duyệt tuần của bạn'))) go('time', 'week', ...one.id.split(' ')) }) },
      refuse: (why) => import('../pay/week-acts.ts').then((acts) => { acts.sendBack(box, one.id, why ?? '', t('sent your week back', 'đã trả lại tuần của bạn')) }),
    })),
  ]
}
