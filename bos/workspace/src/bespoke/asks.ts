// origin: siso build. Made to order: a wish nobody answered, one that is due and not begun, a version they have not looked at.
import type { Box } from '../base/box.ts'
import type { Lang } from '../base/kind.ts'
import { to } from '../base/words.ts'
import type { Ask } from '../modules.tsx'
import { inDays } from '../money/sums.ts'
import { dayAt, dayWords } from '../fields/values.ts'
import { keeperOf, waitsFor as stillOf } from './waits.ts'

export const bespokeAsks = (box: Box, lang: Lang): Ask[] => {
  const t = (en: string, viet: string) => (lang === 'vi' ? viet : en)
  const now = Date.now(), today = inDays(0)
  return box.all('commission').flatMap((one): Ask[] => {
    const is = stillOf(one, now, today)
    if (!is || !keeperOf(box, one, is).includes(box.me)) return []
    const last = one.tries.at(-1)
    return [{
      id: `commission ${one.id} ${is} ${last?.id ?? ''}`,
      need: is === 'wish' ? 'answer' : is === 'begin' && one.day! < today ? 'late' : 'rest',
      at: is === 'look' ? last!.at : one.steps.at(-1)?.at ?? one.at,
      ...(one.day ? { until: dayAt(one.day) } : {}),
      title: is === 'wish'
        ? `${t('Answer the wish of', 'Trả lời yêu cầu của')} ${one.who}`
        : is === 'begin'
          ? `${t('Begin', 'Bắt đầu làm')}: ${one.title}`
          : `${one.who} ${t('has not looked yet', 'chưa xem bản mới')}`,
      line: [is === 'begin' ? one.who : one.title, is === 'begin' ? (one.day! < today ? t('Late', 'Đã trễ') : dayWords(one.day!)) : ''].filter(Boolean).join(' · '),
      href: to('bespoke', one.id),
    }]
  })
}
