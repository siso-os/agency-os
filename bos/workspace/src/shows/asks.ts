// origin: siso build. What of Shows waits for somebody, in the list of things to do.
import type { Box } from '../base/box.ts'
import type { Lang } from '../base/kind.ts'
import type { Rank } from '../base/need.ts'
import { to } from '../base/words.ts'
import type { Ask } from '../modules.tsx'
import { showAsksOf } from './shows.ts'

/** A call for help is about a person; a show that has not begun loses money while it stands. */
const SHOW_NEED: Partial<Record<string, Rank>> = { 'help-open': 'harm', 'late-start': 'money' }

export const showsAsks = (box: Box, lang: Lang): Ask[] => {
  const t = (en: string, viet: string) => (lang === 'vi' ? viet : en)
  return showAsksOf(box.all('show'), Date.now()).map((one): Ask => ({
    id: one.id,
    need: SHOW_NEED[one.kind],
    at: one.at,
    ...(one.until ? { until: one.until } : {}),
    title: one.kind === 'help-open'
      ? t('Host called for help', 'Người dẫn gọi hỗ trợ')
      : one.kind === 'late-start'
        ? t('Show should have begun', 'Buổi diễn đã quá giờ')
        : one.kind === 'check-late'
          ? t('Check not done before show', 'Chưa kiểm tra trước giờ phát')
          : t('Nobody on a show within 48 hours', 'Chưa có người dẫn trong 48 giờ'),
    line: [one.show.title, one.detail].filter(Boolean).join(' · '),
    href: to('shows', one.show.id),
  }))
}
