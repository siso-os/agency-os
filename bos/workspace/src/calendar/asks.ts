// origin: siso build. Calendar asks waiting for the current user.
import type { Box } from '../base/box.ts'
import type { Lang } from '../base/kind.ts'
import { to } from '../base/words.ts'
import type { Ask } from '../modules.tsx'
import { come, invitation, unsaid } from './change.ts'
import { sayWhen, upFirst } from './say.ts'
import { timesOf, zoneOf } from './times.ts'

export function calendarAsks(box: Box, lang: Lang): Ask[] {
  const t = (en: string, vi: string) => (lang === 'vi' ? vi : en)
  const now = Date.now()
  return box.all('day').filter((one) => !(one.kind && one.private) && one.people.includes(box.me) && one.by !== box.me && unsaid(one, box.me)).flatMap((one): Ask[] => {
    const next = timesOf([one], now, now + 60 * 86_400_000, zoneOf(box))[0]
    const host = box.one('person', one.by)?.name || t('Someone', 'Có người')
    return next ? [{ id: one.id, at: one.start, by: one.by, title: `${host} ${invitation(one.title, lang)}`, line: `${upFirst(sayWhen(next))}${one.place ? ` · ${one.place}` : ''}`, href: to('calendar', next.id), yes: { label: t('Coming', 'Có đến'), run: () => come(box, one.id, 'yes') }, no: { label: t('No', 'Không'), run: () => come(box, one.id, 'no') } }] : []
  })
}
