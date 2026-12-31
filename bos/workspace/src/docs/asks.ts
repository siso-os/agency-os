// origin: siso build. Docs asks waiting for the current user.
import type { Box } from '../base/box.ts'
import { factName } from '../base/facts.ts'
import type { Lang } from '../base/kind.ts'
import { to } from '../base/words.ts'
import type { Ask } from '../modules.tsx'
import { stillRight, waiting } from './keeper.ts'
import { hasRead, readers, shown as standing } from './pages.ts'

export function docsAsks(box: Box, lang: Lang): Ask[] {
  const t = (en: string, vi: string) => (lang === 'vi' ? vi : en)
  const person = box.one('person', box.me)
  return [
    ...waiting(box, box.me).map(({ doc, wrong }): Ask => ({
      id: `look ${doc.id}`,
      at: doc.look?.at ?? doc.at,
      title: doc.title,
      line: wrong[0] ? `${factName(box, wrong[0].fact).filter(Boolean).join(' ')}: ${wrong[0].fact.was} → ${wrong[0].now ?? t('gone', 'đã xoá')}` : t('Time to look at it again', 'Đến lúc xem lại'),
      unseen: true,
      href: to('docs', doc.id),
      ...(wrong.length ? {} : { yes: { label: t('Still right', 'Vẫn đúng'), run: () => stillRight(box, doc) } }),
    })),
    ...(person && readers([person]).length
      ? standing(box.all('doc'))
        .filter((one) => one.must && readers([person], one).length && !hasRead(one, box.me))
        .map((one): Ask => ({ id: one.id, at: one.must!, title: one.title, line: t('Read it, then say so at the end', 'Đọc xong rồi bấm ở cuối trang'), href: to('docs', one.id) }))
      : []),
  ]
}
