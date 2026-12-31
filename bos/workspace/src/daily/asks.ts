// origin: siso build. What of Day report waits for somebody, in the list of things to do.
import type { Box } from '../base/box.ts'
import type { Lang } from '../base/kind.ts'
import { to } from '../base/words.ts'
import type { Ask } from '../modules.tsx'
import { dayWords } from '../fields/values.ts'
import { owedBy } from './asked.ts'

export const dailyAsks = (box: Box, lang: Lang): Ask[] => {
  const t = (en: string, viet: string) => (lang === 'vi' ? viet : en)
  return owedBy(box, box.me, Date.now()).map((one): Ask => ({
    id: `daily ${one.day}`,
    need: one.late ? 'late' : 'rest',
    at: one.shuts,
    ...(one.late ? {} : { until: one.shuts }),
    title: t('How was your day?', 'Ngày của bạn thế nào?'),
    line: `${dayWords(one.day)}${one.late ? t(', it was never sent', ', chưa gửi') : ''}`,
    href: to('daily', one.day),
  }))
}
