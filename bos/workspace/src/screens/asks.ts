// origin: siso build. What Screens puts on Home and phone badges. Loaded lazily via `asks-late.ts`.
import type { Box } from '../base/box.ts'
import type { Lang } from '../base/kind.ts'
import { to } from '../base/words.ts'
import type { Ask } from '../modules.tsx'
import { hears as hearsOf } from '../snags/snags.ts'

export function screensAsks(box: Box, lang: Lang): Ask[] {
  const t = (en: string, viet: string) => (lang === 'vi' ? viet : en)
  return hearsOf(box)
    ? box.all('screen').filter((one) => one.draft && one.by !== box.me).map((one): Ask => ({
      id: one.id,
      at: one.at,
      by: one.by,
      title: one.name,
      unseen: true,
      line: t('A new screen. Only the owners see it yet.', 'Màn hình mới. Hiện chỉ chủ nhìn thấy.'),
      href: to('screens', one.id),
      yes: { label: t('Open it', 'Mở cho mọi người'), run: () => box.patch('screen', one.id, { draft: undefined }) },
    }))
    : []
}
