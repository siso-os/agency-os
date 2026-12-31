// origin: siso build. What of Studio waits for somebody, in the list of things to do.
import type { Box } from '../base/box.ts'
import { to, type Lang } from '../base/kind.ts'
import type { Ask } from '../modules.tsx'

export const studioAsks = (box: Box, lang: Lang): Ask[] => {
  const t = (en: string, viet: string) => (lang === 'vi' ? viet : en)
  return box.all('clip').filter((one) => !one.bin && one.state === 'check' && one.checker === box.me && one.versions.length > 0).map((one): Ask => ({
    id: one.id, at: one.at, by: one.cutter ?? one.by,
    until: one.due ? Date.parse(one.due) : undefined,
    title: one.title, unseen: true,
    line: t('A cut waits for your eyes', 'Một bản dựng chờ bạn xem'),
    href: to('studio', one.id),
  }))
}
