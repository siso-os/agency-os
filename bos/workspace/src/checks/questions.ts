// The order here is the order of attention. Limits and deadlines come from the list, never from a benchmark.
import type { Box } from '../base/box.ts'
import { to, type Lang } from '../base/kind.ts'
import { dayOf, fallsOn, isLate, isOff, live, open, today } from './rounds.ts'

const questions = {
  reading: {
    source: 'truth/facts-or-guesses',
    en: ['Which reading needs a note?', 'Record what you did'],
    vi: ['Chỉ số nào cần ghi chú?', 'Ghi cách xử lý'],
  },
  missing: {
    source: 'truth/facts-or-guesses',
    en: ['Which reading is missing?', 'Enter the reading'],
    vi: ['Còn thiếu chỉ số nào?', 'Nhập chỉ số'],
  },
  late: {
    source: 'foundations/waking-people',
    en: ['What’s past its deadline?', 'Review the checklist'],
    vi: ['Việc nào đã quá hạn?', 'Xem lại danh sách'],
  },
  shared: {
    source: 'minds/handing-over',
    en: ['Who will take this on?', 'Choose a lead'],
    vi: ['Ai sẽ phụ trách?', 'Chọn người phụ trách'],
  },
  empty: {
    source: 'purpose/people-using-it',
    en: ['What should this list cover?', 'Add the first step'],
    vi: ['Danh sách này cần kiểm tra gì?', 'Thêm bước đầu tiên'],
  },
  start: {
    source: 'purpose/people-using-it',
    en: ['What needs checking today?', 'Set up a checklist'],
    vi: ['Hôm nay cần kiểm tra gì?', 'Lập danh sách'],
  },
} as const

type Id = keyof typeof questions
export interface CheckQuestion {
  id: Id
  title: string
  evidence: string
  next: string
  href: string
  source: string
}

/** One example per question, earliest deadline first. Use the caller's visible lists and the steps saved when a round began. */
export function checkQuestions(box: Box, lang: Lang, now = Date.now()): CheckQuestion[] {
  const day = today(now), lists = live(box), t = (en: string, vi: string) => lang === 'vi' ? vi : en
  const unknown = t('Not enough data', 'Chưa đủ dữ liệu')
  const answer = (id: Id, evidence: string, href: string): CheckQuestion => {
    const { source, [lang]: [title, next] } = questions[id]
    return { id, title, evidence, next, href, source }
  }
  const due = lists.filter(list => fallsOn(list, day)).flatMap(list => dayOf(box, list, day).map(round => ({
    list, round, href: to('checks', list.id, round.id.slice(list.id.length + 1)),
    name: [list.name || t('Unnamed checklist', 'Chưa đặt tên'), box.one('person', round.who)?.name].filter(Boolean).join(' · '),
  })))
  if (!due.length) {
    if (!lists.length) return [answer('start', unknown, to('checks', 'new'))]
    return []
  }
  let reading: CheckQuestion | undefined, missing: CheckQuestion | undefined
  let late: CheckQuestion | undefined, shared: CheckQuestion | undefined, empty: CheckQuestion | undefined
  for (const { list, round, name, href } of due) {
    if (round.done) continue
    for (const step of round.steps) {
      if (step.ask !== 'number' || (step.least === undefined && step.most === undefined)) continue
      const entry = round.answers[step.id], value = entry?.value
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        if (!step.free) missing ??= answer('missing', [name, step.words, unknown].join(' · '), href)
      } else if (isOff(step, value) && !entry?.note?.trim()) {
        const limit = step.most !== undefined && value > step.most ? '≤ ' + step.most : '≥ ' + step.least
        const unit = step.unit ? ' ' + step.unit : ''
        reading ??= answer('reading', [name, step.words, value + unit, t('expected', 'yêu cầu') + ' ' + limit + unit].join(' · '), href)
      }
    }
    if (!round.steps.length) {
      empty ??= answer('empty', [name, unknown].join(' · '), to('checks', list.id))
      continue
    }
    if (isLate(list, round, now)) {
      const count = open(round).length
      const left = count ? t(count === 1 ? '1 step left' : count + ' steps left', 'còn ' + count + ' bước') : t('awaiting sign-off', 'chờ xác nhận')
      late ??= answer('late', [name, t('due by ', 'hạn ') + list.time, left].join(' · '), href)
    }
    if (!list.each && !list.who.length && !Object.keys(round.answers).length) {
      shared ??= answer('shared', name + t(' · No one named, no steps recorded', ' · Chưa phân công, chưa ghi nhận bước nào'), to('checks', list.id))
    }
  }
  return [reading ?? missing, late, shared, empty].filter((item): item is CheckQuestion => !!item).slice(0, 3)
}
